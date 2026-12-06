import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";

import { AccountTile } from "@/components/account-tile";
import { MonoLabel } from "@/components/mono-label";
import { Text } from "@/components/text";
import { useDatabase } from "@/contexts/local-data-context";
import type { Account } from "@/data/accounts-core";
import { useGlobalCurrency, useMeta } from "@/data/app-meta";
import { pickerOrder } from "@/domain/account-order";
import type { MoveBlock } from "@/domain/entry-move";
import { useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";
import { useTranslation } from "@/i18n/context";
import type { TranslateFn } from "@/i18n/context";

import { StageOptionRow } from "./stage-options";
import type { StageOptionItem } from "./stage-options";

// See `step-category.tsx` for why the step scrolls rather than grows.
const MAX_LIST_HEIGHT = 176;

const TILE = 22;

// No account id can collide: they are uuids.
const NONE_OPTION = "__none__";
const NO_PEOPLE: readonly Account[] = [];
const NO_PROFILES: readonly OtherProfileAccounts[] = [];

function blockedReasonOf(block: MoveBlock, t: TranslateFn): string | null {
    if (block === "installments") {
        return t("transaction.move.blockedInstallments");
    }
    if (block === "repeat") {
        return t("transaction.move.blockedRepeat");
    }
    return null;
}

function optionFor(account: Account, currency: string): StageOptionItem<string> {
    const foreign = account.currency !== currency;
    return {
        accessibilityLabel: foreign ? `${account.name}, ${account.currency}` : undefined,
        id: account.id,
        label: account.name,
        leading: <AccountTile account={account} radius={6} size={TILE} />,
        trailing: foreign ? <Text className="text-label text-tint font-mono">{account.currency}</Text> : undefined,
    };
}

export interface OtherProfileAccounts {
    accounts: readonly Account[];
    currency: string;
    name: string;
    profileId: string | undefined;
    shared: boolean;
}

interface StepAccountProps {
    accounts: readonly Account[];
    after?: ReactNode;
    allowNone?: boolean;
    moveBlock?: MoveBlock;
    onOtherSelect?: (profile: OtherProfileAccounts, account: Account) => void;
    onSelect: (account: Account | null) => void;
    otherProfiles?: readonly OtherProfileAccounts[];
    people?: readonly Account[];
    selectedId: string | null;
}

// No create prop on purpose: with no bank to pick, the host points the stage's footer at its account editor.
export function StepAccount({
    accounts,
    after,
    allowNone = true,
    moveBlock = null,
    onOtherSelect,
    onSelect,
    otherProfiles = NO_PROFILES,
    people = NO_PEOPLE,
    selectedId,
}: StepAccountProps) {
    const t = useTranslation();
    const largeText = useAccessibilityTextSize();
    const db = useDatabase();
    const ledgerCurrency = useGlobalCurrency(db);
    const byHand = useMeta(db, "accountsByHand");

    const shownProfiles =
        moveBlock === "hidden" ? NO_PROFILES : otherProfiles.filter((profile) => profile.accounts.length > 0);

    if (accounts.length === 0 && people.length === 0 && shownProfiles.length === 0) {
        return (
            <>
                <Text className="text-muted text-subtitle" testID="stage-account-empty">
                    {t("transaction.account.empty")}
                </Text>
                {after}
            </>
        );
    }

    const options = pickerOrder(accounts, byHand).map((account) => optionFor(account, ledgerCurrency));
    if (allowNone) {
        options.unshift({ id: NONE_OPTION, label: t("transaction.account.none") });
    }

    const pick = (id: string) => {
        onSelect([...accounts, ...people].find((account) => account.id === id) ?? null);
    };

    const blockedLine = blockedReasonOf(moveBlock, t);
    const blocked = blockedLine !== null;

    return (
        <ScrollView
            keyboardShouldPersistTaps="handled"
            // Android's edit form is a native sheet that claims every vertical drag unless the list opts in.
            nestedScrollEnabled
            scrollEnabled={!largeText}
            showsVerticalScrollIndicator={false}
            style={largeText ? undefined : { maxHeight: MAX_LIST_HEIGHT }}
            testID="stage-accounts"
        >
            {options.length > 0 ? (
                <StageOptionRow onSelect={pick} options={options} selectedId={selectedId ?? NONE_OPTION} />
            ) : null}
            {people.length > 0 ? (
                <View className="gap-2 pt-4">
                    <MonoLabel>{t("debts.people")}</MonoLabel>
                    <StageOptionRow
                        onSelect={pick}
                        options={people.map((account) => optionFor(account, ledgerCurrency))}
                        selectedId={selectedId}
                    />
                </View>
            ) : null}
            {shownProfiles.map((profile, index) => (
                <View
                    className={blocked ? "gap-2 pt-4 opacity-40" : "gap-2 pt-4"}
                    key={profile.profileId ?? "personal"}
                >
                    <MonoLabel>{profile.name}</MonoLabel>
                    {blockedLine !== null && index === 0 ? (
                        <Text className="text-muted text-label">{blockedLine}</Text>
                    ) : null}
                    <StageOptionRow
                        disabled={blocked}
                        onSelect={(id) => {
                            const account = profile.accounts.find((candidate) => candidate.id === id);
                            if (account !== undefined) {
                                onOtherSelect?.(profile, account);
                            }
                        }}
                        options={profile.accounts.map((account) => optionFor(account, profile.currency))}
                        selectedId={selectedId}
                    />
                </View>
            ))}
            {after}
        </ScrollView>
    );
}
