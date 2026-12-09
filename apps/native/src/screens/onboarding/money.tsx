import type { BottomSheetModal } from "@expo/ui/community/bottom-sheet";
import Wallet01Icon from "@hugeicons-pro/core-stroke-rounded/Wallet01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { isPerson } from "@outlayr/money/account-kind";
import { currencyDisplayFor } from "@outlayr/money/currency";
import * as Cause from "effect/Cause";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { useCSSVariable } from "uniwind";

import { CategoryIconTile } from "@/components/category-icon-tile";
import { CurrencyPickerSheet } from "@/components/currency-picker-sheet";
import { FirstRun } from "@/components/first-run";
import { FirstRunCheck } from "@/components/first-run-check";
import { riseEntering } from "@/components/first-run-motion";
import { MonoLabel } from "@/components/mono-label";
import { Text } from "@/components/text";
import { useDatabase } from "@/contexts/local-data-context";
import { useAccounts } from "@/data/accounts";
import { useGlobalCurrency, useMeta } from "@/data/app-meta";
import { accountPicksFor, CASH_PICK, splitByFreeLimits } from "@/domain/onboarding-accounts";
import type { AccountPick } from "@/domain/onboarding-accounts";
import { FREE_ACCOUNTS, FREE_CURRENCIES } from "@/domain/pro-limits";
import { useLongWait } from "@/hooks/use-long-wait";
import { useMerchantMark } from "@/hooks/use-merchant-mark";
import { useProConfirmed } from "@/hooks/use-pro-locked";
import { useRegionCode } from "@/hooks/use-region-code";
import { useTranslation } from "@/i18n/context";
import { useHaptics } from "@/lib/use-haptics";
import { SILENT } from "@/state/atom-command";
import { saveOnboardingMoneyCommand } from "@/state/onboarding-commands";
import { useAtomAction } from "@/state/use-atom-action";

import { LiveReceipt } from "./live-receipt";
import { STEP_PROGRESS } from "./progress";
import { receiptMoneyValue } from "./receipt-parts";

const TILE = 28;

const accountKey = (name: string, currency: string) => `${name}\u0000${currency}`;

function PickMark({ domain, muted }: { domain: string | null; muted: string }) {
    const uri = useMerchantMark(null, domain);
    if (domain === null || uri === null) {
        return (
            <View className="items-center justify-center" style={{ height: TILE, width: TILE }}>
                <HugeiconsIcon color={muted} icon={Wallet01Icon} size={20} />
            </View>
        );
    }
    return <CategoryIconTile color={muted} icon={null} imageUri={uri} radius={7} size={TILE} type="solid" />;
}

function PickRow({
    checked,
    disabled,
    onToggle,
    pick,
}: {
    checked: boolean;
    disabled: boolean;
    onToggle: () => void;
    pick: AccountPick;
}) {
    // SAFETY: declared in global.css for both schemes, so it always resolves.
    const [muted] = useCSSVariable(["--color-fr-muted"]) as [string];
    return (
        <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked, disabled }}
            className="border-fr-rule flex-row items-center gap-3.5 border-b py-2.5 active:opacity-60"
            disabled={disabled}
            onPress={onToggle}
        >
            <PickMark domain={pick.domain} muted={muted} />
            <Text className="text-body text-fr-ink flex-1" numberOfLines={1}>
                {pick.label}
            </Text>
            <FirstRunCheck checked={checked} variant="checkbox" />
        </Pressable>
    );
}

export function OnboardingMoney() {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const haptics = useHaptics();
    const reduced = useReducedMotion();
    const region = useRegionCode();
    const stored = useGlobalCurrency(db);
    const waitingBefore = useMeta(db, "onboardingWaitingAccounts");
    const { edit } = useLocalSearchParams<{ edit?: string }>();
    const editing = edit === "1";
    const sheet = useRef<BottomSheetModal>(null);
    const [code, setCode] = useState(stored);
    // Free limits until Pro is confirmed: a stalled store lookup must not let a Free user past both caps.
    const locked = !useProConfirmed();
    // People share the free account cap but never claim a currency, so only they stay out of `heldKeys`.
    const accounts = useAccounts(db);
    const held = accounts.filter((account) => !isPerson(account));
    const heldKeys = new Set(held.map((account) => accountKey(account.name, account.currency)));
    const isHeld = (pick: AccountPick) => heldKeys.has(accountKey(pick.label, pick.currency));
    const picks = accountPicksFor(region, code, t("onboarding.accounts.cash"));
    const [picked, setPicked] = useState<ReadonlySet<string>>(
        // Cash is only the first visit's default: an edit from the plan must not bring back a Cash they skipped.
        () => new Set([...(editing ? [] : [CASH_PICK]), ...waitingBefore.map((pick) => pick.id)])
    );
    const [hop, setHop] = useState(0);
    const [saving, setSaving] = useState(false);
    const onScreen = useRef(true);
    const [failed, setFailed] = useState(false);
    const slow = useLongWait(saving);

    useFocusEffect(() => {
        onScreen.current = true;
        setSaving(false);
        setFailed(false);
        return () => {
            onScreen.current = false;
        };
    });

    const fresh = picks.filter((pick) => picked.has(pick.id) && !isHeld(pick));
    const { now, waiting } = splitByFreeLimits(fresh, accounts, locked);
    const display = currencyDisplayFor(code);
    const liveMoney = receiptMoneyValue(
        [...held.map((account) => account.name), ...fresh.map((pick) => pick.label)],
        code
    );

    const saveMoney = useAtomAction(
        saveOnboardingMoneyCommand,
        {
            onFailure: (cause) => {
                console.error("Saving the onboarding money failed", Cause.squash(cause));
                haptics("error");
                setFailed(true);
            },
            onSettled: () => setSaving(false),
            onSuccess: () => {
                if (!onScreen.current) {
                    return;
                }
                if (editing) {
                    router.back();
                    return;
                }
                router.push("/onboarding/first-entry");
            },
        },
        SILENT
    );

    const toggle = (id: string) => {
        setPicked((before) => {
            const after = new Set(before);
            if (!after.delete(id)) {
                after.add(id);
            }
            return after;
        });
        setHop((count) => count + 1);
    };

    const save = (later: boolean) => {
        if (saving) {
            return;
        }
        setSaving(true);
        setFailed(false);
        saveMoney(later ? { code, db, now: [], waiting: [] } : { code, db, now, waiting });
    };

    return (
        <FirstRun
            action={{
                disabled: saving,
                label: slow ? t("onboarding.accounts.creating") : t("common.continue"),
                onPress: () => save(false),
            }}
            error={failed ? t("onboarding.accounts.failed") : null}
            aside={<LiveReceipt live={{ value: liveMoney }} ori={{ hop, pose: "point" }} through="money" />}
            footnote={
                waiting.length > 0
                    ? t("onboarding.accounts.overFree", {
                          accounts: FREE_ACCOUNTS,
                          count: waiting.length,
                          currencies: FREE_CURRENCIES,
                      })
                    : undefined
            }
            layout="beside"
            ori={{ hop, pose: "point" }}
            progress={STEP_PROGRESS.money}
            staggered
            skip={{ label: t("onboarding.accounts.skip"), onPress: () => save(true) }}
            title={t("onboarding.accounts.title")}
        >
            <View className="flex-1">
                <Animated.View entering={riseEntering(2, reduced)}>
                    <Pressable
                        accessibilityHint={t("onboarding.currency.openHint")}
                        accessibilityRole="button"
                        className="border-fr-rule mb-1 flex-row items-center justify-between border-y py-3.5 active:opacity-60"
                        onPress={() => sheet.current?.present()}
                    >
                        <Text className="text-body text-fr-ink">
                            {t("onboarding.money.totals", { currency: display.name })}
                        </Text>
                        <MonoLabel className="text-fr-muted">{t("onboarding.currency.change")}</MonoLabel>
                    </Pressable>
                </Animated.View>
                <ScrollView alwaysBounceVertical={false} className="flex-1">
                    {picks.map((pick, index) => (
                        <Animated.View entering={riseEntering(3 + index, reduced)} key={pick.id}>
                            <PickRow
                                checked={isHeld(pick) || picked.has(pick.id)}
                                disabled={isHeld(pick) || saving}
                                onToggle={() => toggle(pick.id)}
                                pick={pick}
                            />
                        </Animated.View>
                    ))}
                </ScrollView>
                <CurrencyPickerSheet
                    onSelect={(next) => {
                        setCode(next);
                        sheet.current?.dismiss();
                    }}
                    ref={sheet}
                    selected={code}
                />
            </View>
        </FirstRun>
    );
}
