import ArrowRight01Icon from "@hugeicons-pro/core-stroke-rounded/ArrowRight01Icon";
import Cancel01Icon from "@hugeicons-pro/core-stroke-rounded/Cancel01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import * as Cause from "effect/Cause";
import { useRouter } from "expo-router";
import { Alert } from "panelui-native/components/alert";
import { Pressable, View } from "react-native";

import { Text } from "@/components/text";
import { useMeta } from "@/data/app-meta";
import { useNow } from "@/data/use-now";
import type { Database } from "@/db/client";
import { dueAutologNudge } from "@/domain/autolog-cap";
import { paywallHref } from "@/domain/paywall-trigger";
import { FREE_FILLED_PER_MONTH } from "@/domain/pro-limits";
import { useTranslation } from "@/i18n/context";
import { useMirror } from "@/lib/lifecycle";
import { posthog } from "@/lib/posthog";
import { SILENT } from "@/state/atom-command";
import { saveAutologNudgeCommand } from "@/state/autolog-commands";
import { useAtomAction } from "@/state/use-atom-action";
import { useColors } from "@/theme/use-colors";

// The write lands a tick later, so a re-render in between must not report the same stage twice.
let reportedStage = "";

/** The free pool's heads-up at five and at two left; tapping opens Pro, the cross hides it until the next stage. */
export function LogAutologNudge({ db }: { db: Database }) {
    const t = useTranslation();
    const colors = useColors();
    const router = useRouter();
    const due = dueAutologNudge(
        useMeta(db, "autologUsage"),
        useMeta(db, "autologAccess"),
        useMeta(db, "autologNudge"),
        useNow()
    );
    const save = useAtomAction(
        saveAutologNudgeCommand,
        { onFailure: (cause) => console.warn("[outlayr] saving the auto-log nudge failed", Cause.squash(cause)) },
        SILENT
    );
    const unseen = due !== null && due.shown < due.stage ? due : null;

    useMirror([unseen?.month, unseen?.stage], () => {
        if (unseen === null || reportedStage === `${unseen.month}:${unseen.stage}`) {
            return undefined;
        }
        reportedStage = `${unseen.month}:${unseen.stage}`;
        posthog?.capture("autolog_nudge_shown", { stage: unseen.stage });
        save({ db, nudge: { dismissed: unseen.dismissed, month: unseen.month, shown: unseen.stage } });
        return undefined;
    });

    if (due === null) {
        return null;
    }
    const title = t("log.autolog.left", { cap: FREE_FILLED_PER_MONTH, count: due.left });
    const seePro = t("log.autolog.seePro");
    return (
        <Alert className="my-2 items-center">
            <Pressable
                accessibilityLabel={`${title}. ${seePro}`}
                accessibilityRole="button"
                className="flex-1 flex-row items-center gap-3 active:opacity-60"
                onPress={() => {
                    posthog?.capture("autolog_nudge_tapped", { stage: due.stage });
                    router.push(paywallHref("autolog"));
                }}
            >
                <Alert.Content>
                    <Alert.Title>{title}</Alert.Title>
                </Alert.Content>
                <View className="flex-row items-center gap-1">
                    <Text className="text-tint text-subtitle font-sans-semibold">{seePro}</Text>
                    <HugeiconsIcon color={colors.tint} icon={ArrowRight01Icon} size={16} strokeWidth={2.2} />
                </View>
            </Pressable>
            <Pressable
                accessibilityLabel={t("common.close")}
                accessibilityRole="button"
                className="active:opacity-60"
                hitSlop={12}
                onPress={() => {
                    posthog?.capture("autolog_nudge_dismissed", { stage: due.stage });
                    save({ db, nudge: { dismissed: due.stage, month: due.month, shown: due.stage } });
                }}
            >
                <HugeiconsIcon color={colors.muted} icon={Cancel01Icon} size={16} strokeWidth={2.2} />
            </Pressable>
        </Alert>
    );
}
