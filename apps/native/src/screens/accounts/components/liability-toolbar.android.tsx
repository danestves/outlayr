// Android keeps the header-only toolbar: the shared file also feeds a detail pane's action row.
import { Stack, useRouter } from "expo-router";

import { toolbarIcon } from "@/components/toolbar-icons";
import type { Account } from "@/data/accounts-core";
import type { Database } from "@/db/client";
import { useTranslation } from "@/i18n/context";
import { useInterestRateAction } from "@/screens/debts/interest-rate-action";
import { payoffMenuActions } from "@/screens/debts/payoff-menu-actions";
import type { PayoffPlanControls } from "@/screens/debts/use-payoff-plan";
import { useScreenshotImport } from "@/screens/installments/use-screenshot-import";

export function LiabilityToolbar({ account, db, plan }: { account: Account; db: Database; plan: PayoffPlanControls }) {
    const router = useRouter();
    const t = useTranslation();
    const importScreenshot = useScreenshotImport(account.id);
    const interest = useInterestRateAction(account, db);
    return (
        <>
            <Stack.Toolbar placement="right">
                <Stack.Toolbar.Menu accessibilityLabel={t("debts.a11y.more")}>
                    <Stack.Toolbar.Icon {...toolbarIcon("more")} />
                    <Stack.Toolbar.MenuAction
                        icon="cart.badge.plus"
                        onPress={() =>
                            router.push({
                                params: { accountId: account.id },
                                pathname: "/installments/new",
                            })
                        }
                    >
                        {t("accounts.add.installments")}
                    </Stack.Toolbar.MenuAction>
                    <Stack.Toolbar.MenuAction icon="text.viewfinder" onPress={importScreenshot}>
                        {t("installments.scan.import")}
                    </Stack.Toolbar.MenuAction>
                    <Stack.Toolbar.MenuAction
                        icon="pencil"
                        onPress={() =>
                            router.push({ params: { accountId: account.id }, pathname: "/accounts/[accountId]/edit" })
                        }
                    >
                        {t("common.edit")}
                    </Stack.Toolbar.MenuAction>
                    {payoffMenuActions(plan, t("debts.plan.payOffBy"), t)}
                    {interest.action}
                </Stack.Toolbar.Menu>
                <Stack.Toolbar.Button
                    accessibilityLabel={t("accounts.a11y.addEntry")}
                    onPress={() => router.push({ params: { accountId: account.id }, pathname: "/transactions/create" })}
                >
                    <Stack.Toolbar.Icon {...toolbarIcon("add")} />
                </Stack.Toolbar.Button>
            </Stack.Toolbar>
            {interest.dialog}
        </>
    );
}
