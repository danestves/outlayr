import { RegistryContext } from "@effect/atom-react/RegistryContext";
import Cancel01Icon from "@hugeicons-pro/core-stroke-rounded/Cancel01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { RECURRING_TYPE } from "@outlayr/money/recurrence";
import type { DetectedSubscription } from "@outlayr/money/subscription-detect";
import { use, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { FadeOut, LinearTransition } from "react-native-reanimated";

import { SettingsSection } from "@/components/list/list-row";
import { SubscriptionSuggestionTile } from "@/components/subscription-suggestion-tile";
import { Text } from "@/components/text";
import { cn } from "@/components/tw";
import { useDatabase } from "@/contexts/local-data-context";
import { ordinalDay } from "@/data/settings-core";
import type { SubscriptionSuggestion } from "@/data/subscription-suggestions";
import { formatSentenceDate } from "@/domain/dates";
import { formatAmount } from "@/domain/money";
import { suggestionCadence } from "@/domain/subscription-suggestion";
import { useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";
import { useLanguage, useTranslation } from "@/i18n/context";
import type { TranslateFn } from "@/i18n/context";
import type { Language } from "@/i18n/languages";
import { notifyFailure } from "@/lib/notify";
import { dismissSubscriptionCommand, trackSubscriptionsCommand } from "@/state/subscription-commands";
import { fireAtomCommand } from "@/state/use-atom-action";
import { useColors } from "@/theme/use-colors";

interface SuggestionLine {
    text: string;
    warning: boolean;
}

function suggestionLine(
    t: TranslateFn,
    detection: DetectedSubscription,
    currency: string,
    showCents: boolean,
    language: Language
): SuggestionLine {
    const cadence = suggestionCadence(t, detection);
    const count = detection.chargeCount;
    let text: string;
    if (detection.recurringType === RECURRING_TYPE.monthly) {
        if (detection.anchorDay === 31) {
            text = t("settings.suggestions.monthlyEnd", { cadence, count });
        } else {
            const day = ordinalDay(detection.anchorDay ?? detection.nextDate.getDate(), language);
            text = t("settings.suggestions.monthly", { cadence, count, day });
        }
    } else if (detection.recurringType === RECURRING_TYPE.yearly) {
        const date = formatSentenceDate(detection.nextDate, language);
        text = t("settings.suggestions.yearly", { cadence, count, date });
    } else {
        text = t("settings.suggestions.cadence", { cadence, count });
    }
    if (detection.previousAmount === null) {
        return { text, warning: false };
    }
    const amount = formatAmount(detection.previousAmount, detection.currency ?? currency, showCents, language);
    return { text: `${text} · ${t("subscriptions.upFrom", { amount })}`, warning: true };
}

interface SuggestionRowProps {
    currency: string;
    disabled: boolean;
    onDismiss: () => void;
    onTrack: () => void;
    showCents: boolean;
    suggestion: SubscriptionSuggestion;
}

function SuggestionRow({ suggestion, currency, disabled, showCents, onTrack, onDismiss }: SuggestionRowProps) {
    const t = useTranslation();
    const { language } = useLanguage();
    const colors = useColors();
    const stacked = useAccessibilityTextSize();
    const { detection } = suggestion;
    const line = suggestionLine(t, detection, currency, showCents, language);
    const amount = (
        <Text className="text-body text-foreground tabular-nums">
            {formatAmount(detection.amount, detection.currency ?? currency, showCents, language)}
        </Text>
    );

    return (
        <View className="border-border flex-row items-center gap-3 border-b py-3">
            <SubscriptionSuggestionTile row={suggestion.row} />
            <View className={cn("flex-1", !stacked && "gap-0.5")}>
                <Text className="text-body text-foreground" numberOfLines={1}>
                    {detection.merchant}
                </Text>
                {stacked ? amount : null}
                <Text
                    className={cn("text-subtitle", line.warning ? "text-warning-foreground" : "text-muted")}
                    numberOfLines={2}
                >
                    {line.text}
                </Text>
            </View>
            {stacked ? null : amount}
            <Pressable
                accessibilityLabel={t("settings.suggestions.track")}
                accessibilityRole="button"
                className={cn("active:opacity-60", disabled && "opacity-40")}
                disabled={disabled}
                hitSlop={8}
                onPress={onTrack}
            >
                <Text className="text-subtitle text-tint font-sans-semibold">{t("settings.suggestions.track")}</Text>
            </Pressable>
            <Pressable
                accessibilityLabel={t("settings.suggestions.dismiss")}
                accessibilityRole="button"
                className={cn("active:opacity-60", disabled && "opacity-40")}
                disabled={disabled}
                hitSlop={8}
                onPress={onDismiss}
            >
                <HugeiconsIcon color={colors.subtle} icon={Cancel01Icon} size={16} strokeWidth={2} />
            </Pressable>
        </View>
    );
}

export function SubscriptionSuggestions({
    suggestions,
    currency,
    showCents,
}: {
    currency: string;
    showCents: boolean;
    suggestions: readonly SubscriptionSuggestion[];
}) {
    const db = useDatabase();
    const t = useTranslation();
    const registry = use(RegistryContext);
    const [pending, setPending] = useState<ReadonlySet<string>>(() => new Set());

    if (suggestions.length === 0) {
        return null;
    }

    const failure = () => notifyFailure({ body: t("subscriptions.failedBody"), title: t("subscriptions.failedTitle") });
    const settle = (key: string) =>
        setPending((current) => {
            const next = new Set(current);
            next.delete(key);
            return next;
        });
    const begin = (key: string) => setPending((current) => new Set(current).add(key));

    return (
        <SettingsSection title={t("settings.suggestions.title")}>
            {suggestions.map((suggestion) => {
                const { key } = suggestion.detection;
                return (
                    <Animated.View exiting={FadeOut.duration(160)} key={key} layout={LinearTransition}>
                        <SuggestionRow
                            currency={currency}
                            disabled={pending.has(key)}
                            onDismiss={() => {
                                begin(key);
                                fireAtomCommand(
                                    registry,
                                    dismissSubscriptionCommand,
                                    { db, key },
                                    { onFailure: failure, onSettled: () => settle(key) }
                                );
                            }}
                            onTrack={() => {
                                begin(key);
                                fireAtomCommand(
                                    registry,
                                    trackSubscriptionsCommand,
                                    { db, detections: [suggestion.detection] },
                                    {
                                        onFailure: failure,
                                        onSettled: () => settle(key),
                                        onSuccess: (untracked) => {
                                            if (untracked > 0) {
                                                failure();
                                            }
                                        },
                                    }
                                );
                            }}
                            showCents={showCents}
                            suggestion={suggestion}
                        />
                    </Animated.View>
                );
            })}
        </SettingsSection>
    );
}
