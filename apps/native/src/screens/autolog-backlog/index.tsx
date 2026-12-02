import Tick02Icon from "@hugeicons-pro/core-stroke-rounded/Tick02Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { useIsFocused, useRouter } from "expo-router";
import { Button } from "panelui-native/components/button";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AmountsHiddenContext, RowAmount } from "@/components/amount-text";
import { COMPACT_ROW_TYPE, CompactRowsContext } from "@/components/compact-rows";
import { EditorCta } from "@/components/editor-cta";
import { MonoLabel } from "@/components/mono-label";
import { Text } from "@/components/text";
import { cn } from "@/components/tw";
import { useDisplaySettings, useSetting } from "@/contexts/display-settings-context";
import { useDatabase } from "@/contexts/local-data-context";
import { useGlobalCurrency } from "@/data/app-meta";
import { useAutologUsage } from "@/data/autolog-cap";
import { readNotification } from "@/data/pending-write-decision";
import { useNow } from "@/data/use-now";
import { useValuation } from "@/data/use-valuation";
import {
    defaultHeldSelection,
    heldCaptureCurrency,
    heldCapturesValueIn,
    splitHeldCaptures,
} from "@/domain/autolog-backlog";
import { formatChargeDate } from "@/domain/dates";
import { formatAmount, maskedAmount } from "@/domain/money";
import { useLongWait } from "@/hooks/use-long-wait";
import { useLanguage, useTranslation } from "@/i18n/context";
import { firstLocale } from "@/i18n/device-language";
import { useWhen } from "@/lib/lifecycle";
import { notifyFailure } from "@/lib/notify";
import type { PendingWrite } from "@/lib/queue-file";
import { settleHeldCapturesCommand } from "@/state/autolog-commands";
import { useAtomCommand } from "@/state/use-atom-command";
import { useColors } from "@/theme/use-colors";

export function AutologBacklog() {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const { language } = useLanguage();
    const insets = useSafeAreaInsets();
    const nowMs = useNow();
    const { access, queued } = useAutologUsage(db);
    // Older holds stored the raw push, so the sheet reads every hold the way the drain will.
    const waiting = queued.map(displayedCapture);
    const { displayCurrency: currency, rates } = useValuation(db);
    const ledgerCurrency = useGlobalCurrency(db);
    const deviceCurrency = firstLocale()?.currencyCode ?? null;
    const { showCents } = useDisplaySettings().state;
    const amountsHidden = useSetting("hideAmounts");
    const settle = useAtomCommand(settleHeldCapturesCommand);
    const [selected, setSelected] = useState<ReadonlySet<string>>(() => defaultHeldSelection(waiting, nowMs));
    const [closing, setClosing] = useState(false);
    const slow = useLongWait(closing);
    const focused = useIsFocused();

    useWhen((waiting.length === 0 || access !== "open") && focused, () => {
        router.back();
    });

    const { older, recent } = splitHeldCaptures(waiting, nowMs);
    const chosen = waiting.filter((write) => selected.has(write.id));
    const total = heldCapturesValueIn(chosen, currency, rates, deviceCurrency, ledgerCurrency);

    const toggle = (id: string) => {
        if (closing) {
            return;
        }
        setSelected((current) => {
            const next = new Set(current);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    };

    const submit = async () => {
        if (closing) {
            return;
        }
        setClosing(true);
        const result = await settle({
            add: selected,
            db,
            shown: new Set(waiting.map((write) => write.id)),
        });
        setClosing(false);
        if (!AsyncResult.isSuccess(result)) {
            notifyFailure({ title: t("log.autolog.failed") });
        }
    };

    let amount: string | null = null;
    if (total !== null) {
        if (amountsHidden) {
            amount = maskedAmount(currency);
        } else {
            const shown = formatAmount(total, currency, showCents, language);
            amount = total < 0 ? `-${shown}` : shown;
        }
    }
    let primaryLabel: string;
    if (chosen.length === 0) {
        primaryLabel = t("log.autolog.skipAll");
    } else if (amount === null) {
        primaryLabel = t("log.autolog.addCount", { count: chosen.length });
    } else {
        primaryLabel = t("log.autolog.add", { count: chosen.length, amount });
    }

    const section = (title: string, writes: readonly PendingWrite[]) =>
        writes.length === 0 ? null : (
            <View className="pt-5">
                <View className="gap-1.5 pb-1">
                    <MonoLabel accessibilityRole="header" numberOfLines={1}>
                        {title}
                    </MonoLabel>
                    {/* A 1.3 stroke with round caps, like the Log's own section rules. */}
                    <View className="bg-border" style={{ borderRadius: 0.65, height: 1.3 }} />
                </View>
                {writes.map((write, index) => (
                    <View key={write.id}>
                        {index > 0 ? <View className="bg-border ml-9 h-px" /> : null}
                        <HeldCaptureRow
                            code={heldCaptureCurrency(write, deviceCurrency, ledgerCurrency)}
                            checked={selected.has(write.id)}
                            nowMs={nowMs}
                            onToggle={() => toggle(write.id)}
                            write={write}
                        />
                    </View>
                ))}
            </View>
        );

    return (
        <AmountsHiddenContext value={amountsHidden}>
            <View className="bg-background flex-1">
                <ScrollView
                    className="flex-1"
                    contentContainerStyle={{ paddingBottom: 24, paddingHorizontal: 20 }}
                    contentInsetAdjustmentBehavior="automatic"
                >
                    {section(t("log.autolog.last30"), recent)}
                    {section(t("log.autolog.older"), older)}
                </ScrollView>
                <View className="gap-2 px-5 pt-2" style={{ paddingBottom: insets.bottom + 8 }}>
                    <EditorCta
                        busy={closing}
                        canSave
                        label={slow ? t("log.autolog.adding") : primaryLabel}
                        onPress={submit}
                    />
                    <Button
                        className="rounded-full"
                        disabled={closing}
                        fullWidth
                        onPress={() => router.back()}
                        size="md"
                        variant="secondary"
                    >
                        {t("log.autolog.notNow")}
                    </Button>
                </View>
            </View>
        </AmountsHiddenContext>
    );
}

function displayedCapture(write: PendingWrite): PendingWrite {
    return readNotification(write, undefined) ?? write;
}

interface HeldCaptureRowProps {
    checked: boolean;
    code: string;
    nowMs: number;
    onToggle: () => void;
    write: PendingWrite;
}

function HeldCaptureRow({ checked, code, nowMs, onToggle, write }: HeldCaptureRowProps) {
    const t = useTranslation();
    const { language } = useLanguage();
    const colors = useColors();
    const { showCents } = useDisplaySettings().state;
    const card = write.card?.trim();
    const date = formatChargeDate(new Date(write.date), new Date(nowMs), language);
    const note = write.note.trim() || t("settings.integrations.unnamedPush");

    return (
        <CompactRowsContext value>
            <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                className="flex-row items-center gap-3 py-1.5 active:opacity-60"
                onPress={onToggle}
            >
                <View
                    className={cn(
                        "size-6 items-center justify-center rounded-full border",
                        checked ? "bg-tint border-tint" : "border-border"
                    )}
                >
                    {checked ? (
                        <HugeiconsIcon color={colors.accentForeground} icon={Tick02Icon} size={14} strokeWidth={2.6} />
                    ) : null}
                </View>
                <View className="flex-1 gap-0.5">
                    <Text className={cn(COMPACT_ROW_TYPE.title, "text-foreground shrink")} numberOfLines={1}>
                        {note}
                    </Text>
                    <Text className={cn(COMPACT_ROW_TYPE.subtitle, "text-muted")} numberOfLines={1}>
                        {card ? `${card} · ${date}` : date}
                    </Text>
                </View>
                <RowAmount
                    amount={write.amount}
                    code={code}
                    income={write.income}
                    isFuture={false}
                    showCents={showCents}
                />
            </Pressable>
        </CompactRowsContext>
    );
}
