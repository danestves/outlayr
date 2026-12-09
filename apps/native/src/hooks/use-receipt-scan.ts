import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Option from "effect/Option";
import {
    CameraType,
    launchCameraAsync,
    launchImageLibraryAsync,
    requestCameraPermissionsAsync,
    UIImagePickerPreferredAssetRepresentationMode,
} from "expo-image-picker";
import type { ImagePickerResult } from "expo-image-picker";
import { useRef, useState } from "react";

import { countCaptureFill } from "@/data/autolog-cap-core";
import { localIsoDate } from "@/domain/voice-entry";
import type { CapturePool } from "@/hooks/use-capture-pool";
import { trackCapturesWall } from "@/hooks/use-usage-limits";
import { duringHandoff } from "@/lib/app-handoff";
import { receiptScanTransport } from "@/lib/cloud-ai";
import type { ReceiptDraft, ReceiptScanFn, ScanOutcome, ScanRefusal, ScanRequest } from "@/lib/cloud-ai";
import type { CloudError } from "@/lib/cloud-error";
import { useLatest, useOnMount } from "@/lib/lifecycle";
import { launchPick, pendingPick } from "@/lib/pending-pick";
import type { PickOwner } from "@/lib/pending-pick";
import { RECEIPT_SCAN_TIMEOUT, timedCaptureCommand } from "@/state/capture-commands";
import { entryMedia, fromCommand, voidFlowCommand } from "@/state/entry-commands";
import { useAtomCommand } from "@/state/use-atom-command";

export type ScanFailure =
    | "denied"
    | "noCamera"
    | "unreadable"
    | "unclear"
    | "offline"
    | "timeout"
    | "notConfigured"
    | "unauthenticated"
    | "rateLimited"
    | "notEntitled"
    | "provider";

type ScanSource = "camera" | "library";

export interface ScanPhoto {
    height: number;
    uri: string;
    width: number;
}

type ScanPhase<Context, Draft> =
    | { kind: "idle" }
    | { kind: "picking"; source: ScanSource }
    // Held until consent, so no bytes leave the device first.
    | { kind: "asking"; more: readonly ScanPhoto[]; photo: ScanPhoto }
    | { kind: "scanning"; more: readonly ScanPhoto[]; photo: ScanPhoto }
    | {
          context: Context;
          draft: Draft;
          image: ArrayBuffer;
          kind: "review";
          more: readonly ScanPhoto[];
          photo: ScanPhoto;
      }
    | { kind: "failed"; more: readonly ScanPhoto[]; photo: ScanPhoto | null; reason: ScanFailure };

type ScanSend<Draft> = (
    image: ArrayBuffer,
    today: string,
    more: readonly ArrayBuffer[]
) => Effect.Effect<ScanOutcome<Draft>, CloudError>;

interface UseImageScanArgs<Context, Draft> {
    /** Hold a picked photo until `allow()`, so nothing reaches the AI before consent. */
    askFirst?: boolean;
    context: Context;
    initialPhotos?: readonly ScanPhoto[];
    onReview?: (draft: Draft) => void;
    owner: PickOwner;
    pool?: CapturePool;
    selectionLimit?: number;
    send: ScanSend<Draft>;
}

interface UseReceiptScanArgs<Context> {
    askFirst?: boolean;
    context: Context;
    pool?: CapturePool;
    request: Omit<ScanRequest, "image" | "today">;
    transport?: ReceiptScanFn;
}

export interface UseImageScanResult<Context, Draft> {
    allow: () => void;
    chooseFromLibrary: () => void;
    phase: ScanPhase<Context, Draft>;
    reset: () => void;
    retry: () => void;
    scan: (photo: ScanPhoto, more?: readonly ScanPhoto[]) => void;
    takePhoto: () => void;
}

const FAILURE_FOR = {
    invalid: "provider",
    invalidResponse: "provider",
    notConfigured: "notConfigured",
    notEntitled: "notEntitled",
    providerError: "provider",
    rateLimited: "rateLimited",
    unauthenticated: "unauthenticated",
    unclear: "unclear",
} as const satisfies Record<ScanRefusal, ScanFailure>;

export function photosFrom(result: ImagePickerResult): ScanPhoto[] {
    return result.canceled ? [] : result.assets.map(({ height, uri, width }) => ({ height, uri, width }));
}

export function photoFrom(result: ImagePickerResult): ScanPhoto | null {
    return photosFrom(result)[0] ?? null;
}

export const libraryPick = (owner: PickOwner, selectionLimit = 1) =>
    launchPick(
        owner,
        Effect.tryPromise(() =>
            launchImageLibraryAsync({
                allowsEditing: false,
                allowsMultipleSelection: selectionLimit > 1,
                mediaTypes: ["images"],
                preferredAssetRepresentationMode: UIImagePickerPreferredAssetRepresentationMode.Compatible,
                quality: 0.9,
                selectionLimit,
            })
        )
    );

interface ScanPorts<Context, Draft> {
    adopt: (result: ImagePickerResult, take: number) => void;
    beginScan: () => AbortController;
    isCurrent: (take: number) => boolean;
    latest: () => { context: Context; onReview?: (draft: Draft) => void; send: ScanSend<Draft> };
    owner: PickOwner;
    pool: CapturePool | undefined;
    scanCommand: ReturnType<typeof timedCaptureCommand<ScanOutcome<Draft>, CloudError>>;
    selectionLimit: number;
    setPhase: (phase: ScanPhase<Context, Draft>) => void;
}

const readPhoto = Effect.fn("ReceiptScan.read")(function* readPhoto<Context, Draft>(
    ports: ScanPorts<Context, Draft>,
    photo: ScanPhoto,
    more: readonly ScanPhoto[],
    take: number
) {
    if (!ports.isCurrent(take)) {
        return;
    }
    if (ports.pool?.full) {
        ports.setPhase({ kind: "failed", more, photo, reason: "notEntitled" });
        ports.pool.openPaywall();
        return;
    }
    ports.setPhase({ kind: "scanning", more, photo });
    const prepared = yield* Effect.all(
        [photo, ...more].map((each) =>
            entryMedia.prepareReceiptImage(each.uri).pipe(
                Effect.map((ready) => ready?.bytes ?? null),
                Effect.catchCause(() => Effect.succeed(null))
            )
        )
    );
    if (!ports.isCurrent(take)) {
        return;
    }
    const ready = prepared.filter((each) => each !== null);
    const [bytes, ...moreBytes] = ready;
    if (bytes === undefined || ready.length < prepared.length) {
        ports.setPhase({ kind: "failed", more, photo, reason: "unreadable" });
        return;
    }
    const { context: sentContext, send: sent } = ports.latest();
    const controller = ports.beginScan();
    const today = yield* DateTime.nowAsDate;
    const result = yield* fromCommand(ports.scanCommand, {
        call: sent(bytes, localIsoDate(today), moreBytes),
        signal: controller.signal,
    }).pipe(Effect.exit);
    if (!ports.isCurrent(take)) {
        return;
    }
    if (Exit.isFailure(result)) {
        ports.setPhase({ kind: "failed", more, photo, reason: "offline" });
        return;
    }
    const settled = Option.getOrNull(result.value);
    if (settled === null) {
        ports.setPhase({ kind: "failed", more, photo, reason: "timeout" });
        return;
    }
    if (settled.ok) {
        if (ports.pool !== undefined) {
            yield* countCaptureFill(ports.pool.db, today.getTime()).pipe(Effect.catchCause(() => Effect.void));
        }
        ports.setPhase({ context: sentContext, draft: settled.draft, image: bytes, kind: "review", more, photo });
        ports.latest().onReview?.(settled.draft);
        return;
    }
    const reason = FAILURE_FOR[settled.reason];
    yield* trackCapturesWall(reason, ports.pool?.db);
    ports.setPhase({ kind: "failed", more, photo, reason });
});

const pickPhotoFromCamera = Effect.fn("ReceiptScan.pickFromCamera")(function* pickPhotoFromCamera<Context, Draft>(
    ports: ScanPorts<Context, Draft>,
    take: number
) {
    const permission = yield* duringHandoff(Effect.tryPromise(() => requestCameraPermissionsAsync())).pipe(Effect.exit);
    if (Exit.isFailure(permission)) {
        if (ports.isCurrent(take)) {
            ports.setPhase({ kind: "failed", more: [], photo: null, reason: "noCamera" });
        }
        return;
    }
    if (!ports.isCurrent(take)) {
        return;
    }
    if (!permission.value.granted) {
        ports.setPhase({ kind: "failed", more: [], photo: null, reason: "denied" });
        return;
    }
    const result = yield* launchPick(
        ports.owner,
        Effect.tryPromise(() =>
            launchCameraAsync({
                cameraType: CameraType.back,
                mediaTypes: ["images"],
                quality: 0.9,
            })
        )
    ).pipe(Effect.exit);
    if (Exit.isFailure(result)) {
        // On iOS the launch only rejects on a device with no camera (the simulator, or a broken lens).
        if (ports.isCurrent(take)) {
            ports.setPhase({ kind: "failed", more: [], photo: null, reason: "noCamera" });
        }
        return;
    }
    ports.adopt(result.value, take);
});

const pickPhotoFromLibrary = Effect.fn("ReceiptScan.pickFromLibrary")(function* pickPhotoFromLibrary<Context, Draft>(
    ports: ScanPorts<Context, Draft>,
    take: number
) {
    const result = yield* libraryPick(ports.owner, ports.selectionLimit).pipe(Effect.exit);
    if (Exit.isFailure(result)) {
        if (ports.isCurrent(take)) {
            ports.setPhase({ kind: "failed", more: [], photo: null, reason: "unreadable" });
        }
        return;
    }
    ports.adopt(result.value, take);
});

export function useReceiptScan<Context>({ askFirst, context, pool, request, transport }: UseReceiptScanArgs<Context>) {
    const [api] = useState(() => transport ?? receiptScanTransport());
    return useImageScan<Context, ReceiptDraft>({
        askFirst,
        context,
        owner: "receipt-scan",
        pool,
        send: (image, today) => api({ ...request, image, today }),
    });
}

export function useImageScan<Context, Draft>({
    askFirst = false,
    context,
    initialPhotos = [],
    onReview,
    owner,
    pool,
    selectionLimit = 1,
    send,
}: UseImageScanArgs<Context, Draft>): UseImageScanResult<Context, Draft> {
    const [[firstPhoto, ...firstMore]] = useState(initialPhotos);
    const [phase, setPhase] = useState<ScanPhase<Context, Draft>>(() => {
        if (firstPhoto === undefined) {
            return { kind: "idle" };
        }
        return askFirst
            ? { kind: "asking", more: firstMore, photo: firstPhoto }
            : { kind: "scanning", more: firstMore, photo: firstPhoto };
    });
    const askFirstLatest = useLatest(askFirst);
    const takeRef = useRef(0);
    const scanAbortRef = useRef<AbortController | null>(null);
    const [scanCommand] = useState(() =>
        timedCaptureCommand<ScanOutcome<Draft>, CloudError>({ operation: "scan", timeout: RECEIPT_SCAN_TIMEOUT })
    );
    const runFlow = useAtomCommand(voidFlowCommand);
    const start = (flow: Effect.Effect<void, never>) => {
        void runFlow(flow);
    };
    const latest = useLatest({ context, onReview, send });
    const supersedeTake = () => {
        takeRef.current += 1;
        scanAbortRef.current?.abort();
        scanAbortRef.current = null;
        return takeRef.current;
    };

    const adopt = (result: ImagePickerResult, take: number) => {
        if (take !== takeRef.current) {
            return;
        }
        const [photo, ...more] = photosFrom(result).slice(0, selectionLimit);
        if (photo === undefined) {
            setPhase({ kind: "idle" });
            return;
        }
        if (askFirstLatest.current) {
            setPhase({ kind: "asking", more, photo });
            return;
        }
        start(readPhoto(ports, photo, more, take));
    };

    const ports: ScanPorts<Context, Draft> = {
        adopt,
        beginScan: () => {
            const controller = new AbortController();
            scanAbortRef.current = controller;
            return controller;
        },
        isCurrent: (take) => take === takeRef.current,
        latest: () => latest.current,
        owner,
        pool,
        scanCommand,
        selectionLimit,
        setPhase,
    };
    // The pending-pick continuation outlives this render, so it adopts through the latest closure.
    const adoptLatest = useLatest(adopt);

    // Android can tear the app down under the picker: that launch never resolves, so its photo is picked up here.
    useOnMount(() => {
        const startMounted = () => {
            if (firstPhoto !== undefined && !askFirstLatest.current) {
                start(readPhoto(ports, firstPhoto, firstMore, supersedeTake()));
            }
            const take = takeRef.current;
            start(
                pendingPick(owner).pipe(
                    Effect.flatMap((result) =>
                        Effect.sync(() => {
                            if (result !== null) {
                                adoptLatest.current(result, take);
                            }
                        })
                    ),
                    Effect.catchCause(() => Effect.void)
                )
            );
        };
        let disposed = false;
        queueMicrotask(() => {
            if (!disposed) {
                startMounted();
            }
        });
        return () => {
            disposed = true;
            supersedeTake();
        };
    });

    const takePhoto = () => {
        const take = supersedeTake();
        setPhase({ kind: "picking", source: "camera" });
        start(pickPhotoFromCamera(ports, take));
    };

    const chooseFromLibrary = () => {
        const take = supersedeTake();
        setPhase({ kind: "picking", source: "library" });
        start(pickPhotoFromLibrary(ports, take));
    };

    const scan = (photo: ScanPhoto, more: readonly ScanPhoto[] = []) => {
        start(readPhoto(ports, photo, more, supersedeTake()));
    };

    const allow = () => {
        if (phase.kind !== "asking") {
            return;
        }
        scan(phase.photo, phase.more);
    };

    const retry = () => {
        if (phase.kind === "failed" && phase.photo !== null) {
            scan(phase.photo, phase.more);
        }
    };

    const reset = () => {
        supersedeTake();
        setPhase({ kind: "idle" });
    };

    return { allow, chooseFromLibrary, phase, reset, retry, scan, takePhoto };
}
