import type { AccountBalance } from "@outlayr/money/account-balance";
import { Stack, useRouter } from "expo-router";
import { Button } from "panelui-native/components/button";
import type { ReactNode } from "react";
import { Alert, Share, View } from "react-native";

import { HeroNumber } from "@/components/amount-text";
import { MonoLabel } from "@/components/mono-label";
import { toolbarIcon } from "@/components/toolbar-icons";
import type { Account } from "@/data/accounts-core";
import type { PayoffLine } from "@/data/payoff-plans";
import { useDeferredDelete } from "@/data/use-deferred-delete";
import type { Database } from "@/db/client";
import { debtChoices, debtStanding } from "@/domain/debt-choices";
import type { DebtStanding } from "@/domain/debt-choices";
import { debtReminderMessage } from "@/domain/debt-reminder";
import type { TranslationKey } from "@/i18n/catalog";
import { useLanguage, useTranslation } from "@/i18n/context";
import { notifyFailure } from "@/lib/notify";
import { updateAccountCommand } from "@/state/accounts-commands";
import { SILENT } from "@/state/atom-command";
import { useAtomAction } from "@/state/use-atom-action";

import { personDeleteNotice } from "./debts-wording";
import { useInterestRateAction } from "./interest-rate-action";
import { payoffMenuActions } from "./payoff-menu-actions";
import type { PayoffPlanControls } from "./use-payoff-plan";

const STANDING_LABEL = {
    owesYou: "debts.person.owesYou",
    settled: "debts.person.settled",
    youOwe: "debts.person.youOwe",
} as const satisfies Record<DebtStanding, TranslationKey>;

interface PersonHeroProps {
    account: Account;
    /** Negative when you owe them. */
    balance: number;
    plan: ReactNode;
    showCents: boolean;
    terms: ReactNode;
}

export function PersonHero({ account, balance, plan, showCents, terms }: PersonHeroProps) {
    const router = useRouter();
    const t = useTranslation();
    const standing = debtStanding(balance, account.currency);

    return (
        <View className="items-center gap-1 pt-6 pb-4">
            <MonoLabel>{t(STANDING_LABEL[standing])}</MonoLabel>
            <HeroNumber amount={Math.abs(balance)} code={account.currency} showCents={showCents} sign="" />
            {terms}
            {plan}
            <View className="w-full flex-row gap-3 pt-5">
                {debtChoices(standing).map((choice, index) => (
                    <View className="flex-1" key={choice.verb}>
                        <Button
                            className="rounded-full"
                            fullWidth
                            onPress={() =>
                                router.push({
                                    params: { personId: account.id, verb: choice.verb },
                                    pathname: "/debts/new",
                                })
                            }
                            size="md"
                            variant={index === 0 ? "primary" : "secondary"}
                        >
                            {t(choice.labelKey)}
                        </Button>
                    </View>
                ))}
            </View>
        </View>
    );
}

/** Writes the name alone: the account editor only knows assets and liabilities. */
export function PersonToolbar({
    account,
    balance,
    db,
    payoff,
    plan,
}: {
    account: Account;
    balance: AccountBalance;
    db: Database;
    payoff: PayoffLine | null;
    plan: PayoffPlanControls;
}) {
    const t = useTranslation();
    const { language } = useLanguage();
    const { requestDelete } = useDeferredDelete("account");
    const interest = useInterestRateAction(account, db);
    const updateAccount = useAtomAction(
        updateAccountCommand,
        { onFailure: () => notifyFailure({ title: t("accounts.error.saveFailed") }) },
        SILENT
    );

    const owesYou = balance.exact && debtStanding(balance.total, account.currency) === "owesYou";
    const share = () => {
        void Share.share({
            message: debtReminderMessage({
                amount: balance.total,
                currency: account.currency,
                dueDate: payoff !== null && payoff.endedOn === null ? payoff.targetDate : null,
                language,
                name: account.name,
                now: new Date(),
            }),
        });
    };

    const rename = () =>
        Alert.prompt(
            t("debts.person.rename"),
            undefined,
            [
                { style: "cancel", text: t("common.cancel") },
                {
                    onPress: (next?: string) => {
                        const name = next?.trim() ?? "";
                        if (name !== "" && name !== account.name) {
                            updateAccount({ db, id: account.id, patch: { name } });
                        }
                    },
                    text: t("common.save"),
                },
            ],
            "plain-text",
            account.name
        );

    return (
        <>
            <Stack.Toolbar placement="right">
                {owesYou ? (
                    <Stack.Toolbar.Button
                        accessibilityLabel={t("debts.send.action", { name: account.name })}
                        onPress={share}
                    >
                        <Stack.Toolbar.Icon {...toolbarIcon("share")} />
                    </Stack.Toolbar.Button>
                ) : null}
                <Stack.Toolbar.Menu accessibilityLabel={t("debts.a11y.more")}>
                    <Stack.Toolbar.Icon {...toolbarIcon("more")} />
                    <Stack.Toolbar.MenuAction icon="pencil" onPress={rename}>
                        {t("debts.person.rename")}
                    </Stack.Toolbar.MenuAction>
                    {payoffMenuActions(plan, t("debts.plan.payBackBy"), t)}
                    {interest.action}
                    <Stack.Toolbar.MenuAction
                        destructive
                        icon="trash"
                        onPress={() => requestDelete(account.id, personDeleteNotice(t, account.name))}
                    >
                        {t("common.delete")}
                    </Stack.Toolbar.MenuAction>
                </Stack.Toolbar.Menu>
            </Stack.Toolbar>
            {interest.dialog}
        </>
    );
}
