import { accountMovementBalance } from "@outlayr/money/money-manager/analysis";
import { writtenSnapshot } from "@outlayr/money/money-manager/plan";
import type { MmAccount } from "@outlayr/money/money-manager/types";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { SettingsScreen } from "@/components/settings/settings-screen";
import { Text, TextInput } from "@/components/text";
import { cn } from "@/components/tw";
import { minorUnitsFor } from "@/domain/money";
import { balanceAccounts } from "@/domain/money-manager/stated-balance";
import { decimalPadEntry, numpadToNumber } from "@/domain/numpad";
import { useTranslation } from "@/i18n/context";
import { moneyManagerSession, useMoneyManagerSession } from "@/lib/money-manager-session";
import type { MoneyManagerDraft } from "@/lib/money-manager-session";
import { useColors } from "@/theme/use-colors";

import { money } from "./labels";

export function MoneyManagerCurrentBalances() {
    const { draft } = useMoneyManagerSession();
    if (draft === null) {
        return <SettingsScreen>{null}</SettingsScreen>;
    }
    return <CurrentBalances draft={draft} />;
}

function commitBalance(account: MmAccount, magnitude: string, isNegative: boolean): void {
    if (magnitude === "") {
        moneyManagerSession.setStatedBalance(account.uid, null);
        return;
    }
    const amount = numpadToNumber(magnitude);
    moneyManagerSession.setStatedBalance(account.uid, isNegative ? -amount : amount);
}

function CurrentBalances({ draft }: { draft: MoneyManagerDraft }) {
    const t = useTranslation();
    const colors = useColors();
    const accounts = balanceAccounts(draft);
    const [typed, setTyped] = useState<Record<string, string>>(() =>
        Object.fromEntries(
            accounts.flatMap((account) =>
                account.storedBalance == null ? [] : [[account.uid, String(Math.abs(account.storedBalance))]]
            )
        )
    );
    const [negative, setNegative] = useState<Record<string, boolean>>(() =>
        Object.fromEntries(
            accounts
                .filter((account) => account.storedBalance != null && account.storedBalance < 0)
                .map((account) => [account.uid, true])
        )
    );

    const typeBalance = (account: MmAccount, text: string) => {
        // A pasted amount can carry both thousands and decimal separators; only the last one is decimal.
        const separators = text.split(/[.,]/).length - 1;
        const entry = separators > 1 ? text.replaceAll(/[.,](?=.*[.,])/g, "") : text;
        const next = decimalPadEntry(entry, minorUnitsFor(account.currency), "explicitSeparator");
        const negativePasted = /^[-−]/.test(text.trim());
        setTyped((current) => ({ ...current, [account.uid]: next }));
        if (negativePasted) {
            setNegative((current) => ({ ...current, [account.uid]: true }));
        }
        commitBalance(account, next, negativePasted || negative[account.uid] === true);
    };

    const toggleSign = (account: MmAccount) => {
        const next = !(negative[account.uid] === true);
        setNegative((current) => ({ ...current, [account.uid]: next }));
        // An empty field states nothing, so flipping the sign alone must not invent a zero balance.
        const text = typed[account.uid] ?? "";
        if (text !== "") {
            commitBalance(account, text, next);
        }
    };

    // The opening balance nets only what the import writes, so a cutoff's dropped entries stay out of the preview.
    const written = writtenSnapshot(draft.snapshot, draft.analysis, draft.choices, draft.ledger);

    return (
        <SettingsScreen footer={t("mmImport.currentBalances.footer")} keyboardShouldPersistTaps="handled">
            <View className="pt-3">
                {accounts.map((account) => {
                    const sum = accountMovementBalance(written, account);
                    const stated = account.storedBalance;
                    const isNegative = negative[account.uid] === true;
                    return (
                        <View className="border-border border-b" key={account.uid}>
                            <View className="min-h-15 flex-row items-center gap-3 py-2.5">
                                <Text className="text-body font-sans-medium text-foreground flex-1" numberOfLines={1}>
                                    {account.title}
                                </Text>
                                <Pressable
                                    accessibilityLabel={t("accounts.a11y.balanceSign")}
                                    accessibilityRole="button"
                                    className="w-6 items-center active:opacity-70"
                                    hitSlop={12}
                                    onPress={() => toggleSign(account)}
                                >
                                    <Text className={cn("text-body", isNegative ? "text-tint" : "text-muted")}>
                                        {isNegative ? "−" : "+"}
                                    </Text>
                                </Pressable>
                                <TextInput
                                    accessibilityLabel={account.title}
                                    className="text-body text-foreground text-right tabular-nums"
                                    keyboardType="decimal-pad"
                                    onChangeText={(text) => typeBalance(account, text)}
                                    placeholder={money(sum, account.currency)}
                                    placeholderTextColor={colors.muted}
                                    selectionColor={colors.tint}
                                    style={{ minWidth: 120, padding: 0 }}
                                    testID={`mm-current-balance-${account.uid}`}
                                    value={typed[account.uid] ?? ""}
                                />
                            </View>
                            {stated === null ? null : (
                                <Text className="text-muted text-subtitle pb-2.5 text-right">
                                    {t("mmImport.balances.opensAt", {
                                        opening: money(stated - sum, account.currency),
                                    })}
                                </Text>
                            )}
                        </View>
                    );
                })}
            </View>
        </SettingsScreen>
    );
}
