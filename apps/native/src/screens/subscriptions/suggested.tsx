import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import Animated, { FadeOut, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EditorCta } from "@/components/editor-cta";
import { ChoiceRow } from "@/components/list/list-row";
import { SubscriptionSuggestionTile } from "@/components/subscription-suggestion-tile";
import { useDisplaySettings } from "@/contexts/display-settings-context";
import { useDatabase } from "@/contexts/local-data-context";
import { useSubscriptionSuggestions } from "@/data/subscription-suggestions";
import type { SubscriptionSuggestion } from "@/data/subscription-suggestions";
import { useNow } from "@/data/use-now";
import { useValuation } from "@/data/use-valuation";
import { formatSentenceDate } from "@/domain/dates";
import { formatAmount } from "@/domain/money";
import { suggestionCadence } from "@/domain/subscription-suggestion";
import { useLeaveWhenGone } from "@/hooks/use-leave-when-gone";
import { useLanguage, useTranslation } from "@/i18n/context";
import type { TranslateFn } from "@/i18n/context";
import type { Language } from "@/i18n/languages";
import { notifyFailure } from "@/lib/notify";
import { trackSubscriptionsCommand } from "@/state/subscription-commands";
import { useAtomAction } from "@/state/use-atom-action";

function suggestionDetail(
    t: TranslateFn,
    { detection }: SubscriptionSuggestion,
    currency: string,
    showCents: boolean,
    language: Language
): string {
    const cadence = suggestionCadence(t, detection);
    const code = detection.currency ?? currency;
    if (detection.previousAmount !== null) {
        const amount = formatAmount(detection.previousAmount, code, showCents, language);
        return `${cadence} · ${t("subscriptions.upFrom", { amount })}`;
    }
    return `${cadence} · ${t("subscriptions.next", { date: formatSentenceDate(detection.nextDate, language) })}`;
}

export function SuggestedSubscriptions() {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const { language } = useLanguage();
    const { showCents } = useDisplaySettings().state;
    const insets = useSafeAreaInsets();
    const nowMs = useNow();
    const { displayCurrency } = useValuation(db);
    const suggestions = useSubscriptionSuggestions(db, nowMs);
    // Unchecked keys, not checked ones, so a suggestion that syncs in while the sheet is open starts selected.
    const [skipped, setSkipped] = useState<ReadonlySet<string>>(() => new Set());
    const [tracking, setTracking] = useState(false);
    const [done, setDone] = useState(false);

    const failed = () => notifyFailure({ body: t("subscriptions.failedBody"), title: t("subscriptions.failedTitle") });
    const track = useAtomAction(trackSubscriptionsCommand, {
        onFailure: failed,
        onSettled: () => setTracking(false),
        // A charge a sync changed mid-write stays listed, so the sheet stays open for a retry.
        onSuccess: (untracked) => {
            if (untracked > 0) {
                failed();
                return;
            }
            setDone(true);
        },
    });

    useLeaveWhenGone(done || (!tracking && suggestions.length === 0), () => router.back());

    const chosen = suggestions.filter(({ detection }) => !skipped.has(detection.key));

    const toggle = (key: string) => {
        setSkipped((current) => {
            const next = new Set(current);
            if (next.has(key)) {
                next.delete(key);
            } else {
                next.add(key);
            }
            return next;
        });
    };

    return (
        <View className="bg-background flex-1" collapsable={false}>
            {/* react-native-screens resizes a ScrollView on a formSheet's first-child chain to the whole sheet. */}
            <View collapsable={false} />
            <View className="flex-1">
                <ScrollView
                    contentContainerStyle={{ paddingBottom: 24, paddingHorizontal: 20 }}
                    contentInsetAdjustmentBehavior="automatic"
                >
                    <View className="border-border border-t">
                        {suggestions.map((suggestion) => {
                            const { detection } = suggestion;
                            const code = detection.currency ?? displayCurrency;
                            return (
                                <Animated.View
                                    exiting={FadeOut.duration(160)}
                                    key={detection.key}
                                    layout={LinearTransition}
                                >
                                    <ChoiceRow
                                        detail={suggestionDetail(t, suggestion, displayCurrency, showCents, language)}
                                        label={detection.merchant}
                                        leading={<SubscriptionSuggestionTile row={suggestion.row} />}
                                        onPress={() => toggle(detection.key)}
                                        selected={!skipped.has(detection.key)}
                                        value={formatAmount(detection.amount, code, showCents, language)}
                                    />
                                </Animated.View>
                            );
                        })}
                    </View>
                </ScrollView>
            </View>

            <View className="px-5" style={{ paddingBottom: insets.bottom + 8 }}>
                <EditorCta
                    busy={tracking}
                    canSave={chosen.length > 0}
                    label={t("subscriptions.sheet.track", { count: chosen.length })}
                    onPress={() => {
                        setTracking(true);
                        track({ db, detections: chosen.map(({ detection }) => detection) });
                    }}
                />
            </View>
        </View>
    );
}
