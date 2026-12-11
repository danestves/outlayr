import { convexQuery } from "@convex-dev/react-query";
import LinkSquare02Icon from "@hugeicons/core-free-icons/LinkSquare02Icon";
import Unlink01Icon from "@hugeicons/core-free-icons/Unlink01Icon";
import Upload04Icon from "@hugeicons/core-free-icons/Upload04Icon";
import type { IconSvgElement } from "@hugeicons/react";
import { api } from "@outlayr/backend/convex/_generated/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMatch, useNavigate } from "@tanstack/react-router";
import { ConvexError } from "convex/values";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { Button } from "panelui-web/button";
import { Dialog } from "panelui-web/dialog";
import { useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Glyph } from "@/components/dashboard/accounts/glyph";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogContent } from "@/components/ui/dialog-content";
import { FormError } from "@/components/ui/form-error";
import { LoadError, StaleLine, useKeptFailure } from "@/components/ui/load-error";
import { RadioGroup } from "@/components/ui/radio";
import { authClient } from "@/lib/auth-client";
import { convexClient } from "@/lib/convex";
import { csvFromArchive, csvFromNotionTables, isZip } from "@/lib/import-archive";
import { viewTransition } from "@/lib/motion";

import { handOff } from "./hand-off";
import { FilePicker } from "./parts";

const SOURCES_KEY = ["notion", "sources"] as const;
const SOURCES_FRESH_MS = 60_000;
export const NOTION_RETURN = "/import?kind=notion";

type NotionTrouble = "rateLimited" | "revoked" | "unavailable";

interface NotionFailure {
    action: "disconnect" | "import" | "upload";
    message: string;
}

const decodeRefusal = Schema.decodeUnknownOption(Schema.Struct({ code: Schema.String }));

export function useNotionAllowed() {
    const profileId = useMatch({
        from: "/_account/_app",
        select: (match) => match.loaderData?.profileId ?? null,
        shouldThrow: false,
    });
    return profileId === null;
}

function troubleOf(error: Error): NotionTrouble {
    const refusal = error instanceof ConvexError ? Option.getOrNull(decodeRefusal(error.data)) : null;
    const code = refusal?.code ?? null;
    if (code === "NOTION_RATE_LIMITED") {
        return "rateLimited";
    }
    return code === "NOTION_REVOKED" || code === "NOTION_NOT_CONNECTED" ? "revoked" : "unavailable";
}

export function useNotion() {
    const allowed = useNotionAllowed();
    const { data: connected } = useQuery(convexQuery(api.notion.connected, {}));
    const sources = useQuery({
        enabled: allowed && connected === true,
        queryFn: () => convexClient().action(api.notion.sources, {}),
        queryKey: SOURCES_KEY,
        retry: false,
        staleTime: SOURCES_FRESH_MS,
    });
    return { connected: connected === true, sources };
}

const connect = () => authClient.linkSocial({ callbackURL: NOTION_RETURN, provider: "notion" });

/** A `try` in a component makes the compiler bail, so a job's failure comes back as a value instead. */
async function attempt<Value>(
    job: () => Promise<Value>
): Promise<{ ok: true; value: Value } | { error: unknown; ok: false }> {
    try {
        return { ok: true, value: await job() };
    } catch (error) {
        return { error, ok: false };
    }
}

const csvOfZip = (bytes: Uint8Array) => {
    try {
        return isZip(bytes) ? csvFromArchive(bytes) : null;
    } catch {
        return null;
    }
};

/** Hands the ledger CSV to the file flow, named the way history will show it. */
function useStartFile() {
    const navigate = useNavigate();
    return (csv: string, name: string) => {
        handOff(new File([csv], `${name}.csv`, { type: "text/csv" }), "notion");
        void navigate({ search: { kind: "csv" }, to: "/import/file", viewTransition: viewTransition("push-left") });
    };
}

export function useExportUpload(onError: (message: string) => void) {
    const { notion } = useIntlayer("dashboard-import");
    const start = useStartFile();
    const allowed = useNotionAllowed();
    return async (file: File) => {
        if (!allowed) {
            onError(notion.error.zip.value);
            return;
        }
        const bytes = new Uint8Array(await file.arrayBuffer());
        const csv = csvOfZip(bytes);
        if (csv === null) {
            onError(notion.error.zip.value);
            return;
        }
        start(csv, file.name.replace(/\.zip$/i, ""));
    };
}

function ConnectBody({ onClose }: { onClose: () => void }) {
    const { cancel, notion } = useIntlayer("dashboard-import");
    const [way, setWay] = useState<"connect" | "upload">("connect");
    const [failed, setFailed] = useState<string | null>(null);
    const upload = useExportUpload(setFailed);
    return (
        <>
            <Dialog.Header>
                <Dialog.Title>{notion.title}</Dialog.Title>
                <Dialog.Description className="text-app-label! leading-5">{notion.text}</Dialog.Description>
            </Dialog.Header>
            <Dialog.Body>
                <RadioGroup
                    aria-label={notion.title.value}
                    className="gap-2"
                    onValueChange={(next) => setWay(next === "upload" ? "upload" : "connect")}
                    value={way}
                >
                    <RadioGroup.Card value="connect">
                        <RadioGroup.CardBody>
                            <RadioGroup.CardTitle>{notion.connect}</RadioGroup.CardTitle>
                            <RadioGroup.CardDescription>{notion.connectHint}</RadioGroup.CardDescription>
                        </RadioGroup.CardBody>
                    </RadioGroup.Card>
                    <RadioGroup.Card value="upload">
                        <RadioGroup.CardBody>
                            <RadioGroup.CardTitle>{notion.uploadExport}</RadioGroup.CardTitle>
                            <RadioGroup.CardDescription>{notion.uploadExportHint}</RadioGroup.CardDescription>
                        </RadioGroup.CardBody>
                    </RadioGroup.Card>
                </RadioGroup>
                {failed ? <FormError className="pt-3">{failed}</FormError> : null}
            </Dialog.Body>
            <Dialog.Footer className="flex gap-3 *:flex-1">
                <Button onClick={onClose} variant="secondary">
                    {cancel}
                </Button>
                <FilePicker accept=".zip,application/zip" onFile={(file) => upload(file)}>
                    {(open) => (
                        <Button
                            onClick={async () => {
                                setFailed(null);
                                if (way === "upload") {
                                    open();
                                    return;
                                }
                                const { error } = await connect();
                                if (error) {
                                    setFailed(notion.connectFailed.value);
                                }
                            }}
                        >
                            {way === "upload" ? notion.continueUpload : notion.connectNotion}
                        </Button>
                    )}
                </FilePicker>
            </Dialog.Footer>
        </>
    );
}

function MoreRow({
    children,
    icon,
    onClick,
    tone = "",
}: {
    children: ReactNode;
    icon: IconSvgElement;
    onClick: () => void;
    tone?: string;
}) {
    return (
        <button
            className={`hover:bg-app-fill/60 text-app-label flex h-11 w-full items-center gap-2.5 border-t text-start font-medium ${tone}`}
            onClick={onClick}
            type="button"
        >
            <Glyph className={tone || "text-muted-foreground"} icon={icon} size={16} />
            {children}
        </button>
    );
}

function DatabasesBody({ notion: state, onClose }: { notion: ReturnType<typeof useNotion>; onClose: () => void }) {
    const { cancel, notion, tryAgain } = useIntlayer("dashboard-import");
    const client = useQueryClient();
    const start = useStartFile();
    const [picked, setPicked] = useState<ReadonlySet<string> | null>(null);
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState<NotionFailure | null>(null);
    const upload = useExportUpload((message) => setFailed({ action: "upload", message }));
    const { data, error, isFetching, isPending, refetch } = state.sources;
    const cached = data !== undefined;
    const sources = data?.sources ?? [];
    const ledgers = sources.filter((source) => source.ledger);
    const chosen = picked ?? new Set(ledgers.map((source) => source.id));
    const load = useKeptFailure(error, isPending);
    const trouble = load.error ? troubleOf(load.error) : null;
    const flip = (id: string) =>
        setPicked(() => {
            const next = new Set(chosen);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });

    const read = async () => {
        setBusy(true);
        setFailed(null);
        const outcome = await attempt(async () => {
            const tables = await convexClient().action(api.notion.tables, { ids: [...chosen] });
            const csv = csvFromNotionTables(tables);
            if (csv === null) {
                return "empty" as const;
            }
            start(csv, tables.map((table) => table.title).join(", "));
            return "started" as const;
        });
        if (!outcome.ok) {
            const caught = outcome.error;
            setFailed({
                action: "import",
                message: notion.error[caught instanceof Error ? troubleOf(caught) : "unavailable"].value,
            });
            setBusy(false);
            return;
        }
        if (outcome.value === "empty") {
            setFailed({ action: "import", message: notion.error.noLedger.value });
        }
        setBusy(false);
    };

    const disconnect = async () => {
        setFailed(null);
        const outcome = await attempt(async () => {
            await convexClient().action(api.notion.disconnect, {});
            await client.invalidateQueries();
            onClose();
        });
        if (!outcome.ok) {
            const caught = outcome.error;
            setFailed({
                action: "disconnect",
                message: notion.error[caught instanceof Error ? troubleOf(caught) : "unavailable"].value,
            });
        }
    };

    let importLabel: ReactNode = chosen.size === 1 ? notion.importOne : notion.importDatabases({ count: chosen.size });
    if (busy) {
        importLabel = notion.reading;
    } else if (failed?.action === "import") {
        importLabel = tryAgain;
    }
    return (
        <>
            <Dialog.Header>
                <Dialog.Title>{data?.workspaceName ?? notion.workspace}</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body className="gap-0">
                <div className="text-app-label flex h-8 items-center border-b font-medium">
                    {notion.databases}
                    {ledgers.length > 0 ? (
                        <span className="dash-figure text-muted-foreground ml-auto">
                            {notion.countOf({ picked: chosen.size, total: sources.length })}
                        </span>
                    ) : null}
                </div>
                {isPending ? <p className="text-muted-foreground text-app-label py-4">{notion.loading}</p> : null}
                {trouble && !cached ? (
                    <div className="app-rise-in py-3">
                        <LoadError
                            action={
                                trouble === "revoked" ? (
                                    <Button onClick={() => connect()} size="sm" variant="outline">
                                        {notion.connectNotion}
                                    </Button>
                                ) : undefined
                            }
                            error={load.error ?? error ?? new Error(notion.error[trouble].value)}
                            kind="dock"
                            onRetry={() => refetch()}
                            retrying={load.retrying}
                            title={notion.error[trouble]}
                        />
                    </div>
                ) : null}
                {trouble && cached ? (
                    <StaleLine
                        action={
                            trouble === "revoked" ? (
                                <Button onClick={() => connect()} size="sm" variant="outline">
                                    {notion.connectNotion}
                                </Button>
                            ) : undefined
                        }
                        at={state.sources.dataUpdatedAt}
                        error={load.error ?? error ?? new Error(notion.error[trouble].value)}
                        onRetry={() => refetch()}
                        retrying={isFetching}
                    />
                ) : null}
                {data && sources.length === 0 ? (
                    <p className="text-muted-foreground text-app-label py-4">{notion.noDatabases}</p>
                ) : null}
                <ul className="max-h-72 overflow-y-auto">
                    {sources.map((source) => (
                        <li className="border-b last:border-0" key={source.id}>
                            <label
                                className={`flex items-center gap-3 py-3 ${source.ledger ? "cursor-pointer" : "opacity-50"}`}
                                htmlFor={`notion-source-${source.id}`}
                            >
                                <Checkbox
                                    id={`notion-source-${source.id}`}
                                    checked={source.ledger && chosen.has(source.id)}
                                    disabled={!source.ledger}
                                    onCheckedChange={() => flip(source.id)}
                                />
                                <span className="min-w-0">
                                    <b className="text-app-body block truncate font-medium">{source.title}</b>
                                    <small className="text-muted-foreground text-app-label block truncate">
                                        {source.ledger ? source.columns.join(", ") : notion.noDateAmount}
                                    </small>
                                </span>
                            </label>
                        </li>
                    ))}
                </ul>
                <p className="text-app-label mt-4 flex h-8 items-center font-medium">{notion.more}</p>
                <MoreRow icon={LinkSquare02Icon} onClick={() => connect()}>
                    {notion.shareMore}
                </MoreRow>
                <FilePicker accept=".zip,application/zip" onFile={(file) => upload(file)}>
                    {(open) => (
                        <MoreRow icon={Upload04Icon} onClick={open}>
                            {notion.uploadExport}
                        </MoreRow>
                    )}
                </FilePicker>
                <MoreRow icon={Unlink01Icon} onClick={() => disconnect()} tone="text-destructive">
                    {notion.disconnect}
                </MoreRow>
                {failed ? <FormError className="pt-3">{failed.message}</FormError> : null}
            </Dialog.Body>
            <Dialog.Footer className="flex gap-3 *:flex-1">
                <Button onClick={onClose} variant="secondary">
                    {cancel}
                </Button>
                <Button aria-busy={busy} disabled={busy || chosen.size === 0} onClick={() => read()}>
                    {importLabel}
                </Button>
            </Dialog.Footer>
        </>
    );
}

export function NotionDialog({ onClose, open }: { onClose: () => void; open: boolean }) {
    const allowed = useNotionAllowed();
    const notion = useNotion();
    if (!allowed) {
        return null;
    }
    return (
        <Dialog onOpenChange={(next) => next || onClose()} open={open}>
            <DialogContent size={notion.connected ? "lg" : "md"}>
                {notion.connected ? (
                    <DatabasesBody notion={notion} onClose={onClose} />
                ) : (
                    <ConnectBody onClose={onClose} />
                )}
            </DialogContent>
        </Dialog>
    );
}
