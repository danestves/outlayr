import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useRef } from "react";
import { ScrollView, View } from "react-native";

import { AiConsentGate, AiConsentPromptSheet } from "@/components/ai-consent";
import { FreeSyncSheetView } from "@/components/free-sync-sheet";
import { PolicyNoticeSheetView } from "@/components/policy-notice-sheet";
import { UpdateSheetView } from "@/components/update-sheet";
import { useDatabase } from "@/contexts/local-data-context";
import { Meta } from "@/data/app-meta-core";
import { writeAutologAccess, writeAutologWaiting } from "@/data/autolog-cap-core";
import { autologMonthKey } from "@/domain/autolog-cap";
import { FREE_FILLED_PER_MONTH } from "@/domain/pro-limits";
import { useOnMount } from "@/lib/lifecycle";
import { PRO_STATUS_STATES, ProStatusFixture } from "@/screens/dev/pro-status-fixture";
import { heldCapturesFixture, TERMS_NOTICE_FIXTURE, UPDATE_FIXTURE } from "@/screens/dev/sheets-fixtures";
import { LogSuggestPrompt } from "@/screens/log/components/log-suggest-prompt";

const SHEETS = [
    "terms",
    "update",
    "ai-consent",
    "voice-consent",
    "receipt-consent",
    "log-suggest",
    "session-ended",
    "pro",
    "held-autolog",
    "autolog-nudge",
    "autolog-paused",
    "free-sync",
] as const;
const isSheet = Schema.is(Schema.Literals(SHEETS));
const isProStatusState = Schema.is(Schema.Literals(PRO_STATUS_STATES));

export function DevSheets() {
    const { sheet, state } = useLocalSearchParams<{ sheet?: string; state?: string }>();
    const router = useRouter();
    const closing = useRef(false);
    if (!__DEV__ || !isSheet(sheet)) {
        return <Redirect href="/" />;
    }
    const proState = isProStatusState(state) ? state : "annual";
    const close = () => {
        if (closing.current) {
            return;
        }
        closing.current = true;
        if (router.canGoBack()) {
            router.back();
        } else {
            router.replace("/");
        }
    };
    return (
        <View className="bg-background flex-1">
            {sheet === "terms" ? (
                <PolicyNoticeSheetView notices={[TERMS_NOTICE_FIXTURE]} onAcknowledge={close} open />
            ) : null}
            {sheet === "update" ? (
                <UpdateSheetView onApply={close} onDismiss={close} open state="idle" update={UPDATE_FIXTURE} />
            ) : null}
            {sheet === "ai-consent" ? <AiConsentPromptSheet onAnswer={close} open /> : null}
            {sheet === "voice-consent" ? <AiConsentGate ask="voice" /> : null}
            {sheet === "receipt-consent" ? <AiConsentPromptSheet ask="receipt" onAnswer={close} open /> : null}
            {sheet === "log-suggest" ? (
                <ScrollView contentContainerClassName="pt-safe pb-safe-offset-6 px-4">
                    <LogSuggestPrompt onAnswer={close} />
                </ScrollView>
            ) : null}
            {sheet === "session-ended" ? <SessionEndedFixture /> : null}
            {sheet === "pro" ? <ProStatusFixture onLeave={close} state={proState} /> : null}
            {sheet === "held-autolog" ? <HeldAutologFixture /> : null}
            {sheet === "autolog-nudge" ? <FreeAutologFixture state="nudge" /> : null}
            {sheet === "autolog-paused" ? <FreeAutologFixture state="paused" /> : null}
            {sheet === "free-sync" ? <FreeSyncSheetView onSeen={close} onTurnOn={close} open /> : null}
        </View>
    );
}

// A server-refused session cannot be staged on a simulator, so this writes the two flags a refused pass leaves.
function SessionEndedFixture() {
    const db = useDatabase();
    const router = useRouter();
    useOnMount(() => {
        void Effect.runPromise(
            Meta.set(db, "syncEnabled", true).pipe(
                Effect.andThen(Meta.set(db, "syncSignedOut", true)),
                Effect.andThen(Effect.sync(() => router.replace("/settings/sync")))
            )
        );
    });
    return null;
}

// Captures held on Free and an open plan, the state a resubscribe leaves; it cannot be staged without a real lapse.
function HeldAutologFixture() {
    const db = useDatabase();
    const router = useRouter();
    useOnMount(() => {
        void Effect.runPromise(
            writeAutologWaiting(db, heldCapturesFixture(Date.now())).pipe(
                Effect.andThen(writeAutologAccess(db, "open")),
                Effect.andThen(Effect.sync(() => router.replace("/")))
            )
        );
    });
    return null;
}

// A free month five short of the cap, or full with captures held; staging either for real takes 30 bank alerts.
function FreeAutologFixture({ state }: { state: "nudge" | "paused" }) {
    const db = useDatabase();
    const router = useRouter();
    useOnMount(() => {
        const now = Date.now();
        const used = state === "nudge" ? FREE_FILLED_PER_MONTH - 5 : FREE_FILLED_PER_MONTH;
        const month = autologMonthKey(now);
        void Effect.runPromise(
            Meta.set(db, "autologUsage", { [month]: { held: state === "paused", used } }).pipe(
                Effect.andThen(Meta.remove(db, ["autologNudge"])),
                Effect.andThen(writeAutologWaiting(db, state === "paused" ? heldCapturesFixture(now) : [])),
                Effect.andThen(writeAutologAccess(db, "free")),
                Effect.andThen(Effect.sync(() => router.replace("/")))
            )
        );
    });
    return null;
}
