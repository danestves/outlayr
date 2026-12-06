import { Stack, useRouter } from "expo-router";

import { DetailActions } from "@/components/detail-actions";
import type { ToolbarAction, ToolbarButtonAction } from "@/components/toolbar-action";
import { toolbarIcon } from "@/components/toolbar-icons";
import { stackMenuActions } from "@/components/toolbar-menu";
import type { Account } from "@/data/accounts-core";
import type { Database } from "@/db/client";
import { useTranslation } from "@/i18n/context";
import { ScreenChrome } from "@/navigation/list-detail";
import { useInterestRateAction } from "@/screens/debts/interest-rate-action";
import { payoffMenuItems } from "@/screens/debts/payoff-menu-actions";
import type { PayoffPlanControls } from "@/screens/debts/use-payoff-plan";
import { useScreenshotImport } from "@/screens/installments/use-screenshot-import";

export function LiabilityToolbar({ account, db, plan }: { account: Account; db: Database; plan: PayoffPlanControls }) {
    const router = useRouter();
    const t = useTranslation();
    const importScreenshot = useScreenshotImport(account.id);
    const interest = useInterestRateAction(account, db);
    const actions: ToolbarAction[] = [
        {
            icon: "cart.badge.plus",
            id: "installments",
            label: t("accounts.add.installments"),
            onPress: () => router.push({ params: { accountId: account.id }, pathname: "/installments/new" }),
        },
        { icon: "text.viewfinder", id: "scan", label: t("installments.scan.import"), onPress: importScreenshot },
        {
            icon: "pencil",
            id: "edit",
            label: t("common.edit"),
            onPress: () => router.push({ params: { accountId: account.id }, pathname: "/accounts/[accountId]/edit" }),
        },
        ...payoffMenuItems(plan, t("debts.plan.payOffBy"), t),
        interest.item,
    ];
    const addEntry: ToolbarButtonAction = {
        icon: "plus",
        id: "add",
        label: t("accounts.a11y.addEntry"),
        onPress: () => router.push({ params: { accountId: account.id }, pathname: "/transactions/create" }),
    };
    return (
        <>
            <ScreenChrome>
                <Stack.Toolbar placement="right">
                    <Stack.Toolbar.Menu accessibilityLabel={t("debts.a11y.more")}>
                        <Stack.Toolbar.Icon {...toolbarIcon("more")} />
                        {stackMenuActions(actions)}
                    </Stack.Toolbar.Menu>
                    <Stack.Toolbar.Button accessibilityLabel={addEntry.label} onPress={addEntry.onPress}>
                        <Stack.Toolbar.Icon {...toolbarIcon("add")} />
                    </Stack.Toolbar.Button>
                </Stack.Toolbar>
            </ScreenChrome>
            <DetailActions actions={[addEntry]} menu={{ actions, label: t("debts.a11y.more") }} />
            {interest.dialog}
        </>
    );
}
