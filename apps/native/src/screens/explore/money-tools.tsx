import { Host } from "@expo/ui";
import { List } from "@expo/ui/swift-ui";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";

import { groupedList } from "@/components/native/styles";
import { DebtSections } from "@/screens/accounts/debt-sections";
import { GoalsSection } from "@/screens/accounts/goals-section";
import { InstallmentSection } from "@/screens/accounts/installment-list";
import { useAccountList } from "@/screens/accounts/use-account-list";
import { useGoalFlow } from "@/screens/balances/goal-flow";
import { useColors } from "@/theme/use-colors";

/** The Balances Accounts sections, on a plain list a focused destination can stand on. */
function ToolList({ children }: { children: ReactNode }) {
    const colors = useColors();

    return (
        <Host style={{ flex: 1 }} useViewportSizeMeasurement>
            {/* oxlint-disable-next-line outlayr/swiftui-list-grounds -- every Section below is shared and applies groupedRows itself */}
            <List modifiers={groupedList(colors)}>{children}</List>
        </Host>
    );
}

export function GoalsScreen() {
    const { currency, goals } = useAccountList();
    const router = useRouter();
    const openGoal = (id: string) => router.push({ pathname: "/goals/[id]", params: { id } });
    const goalFlow = useGoalFlow();

    return (
        <>
            <ToolList>
                <GoalsSection currency={currency} goals={goals} onAdd={goalFlow.start} onOpen={openGoal} />
            </ToolList>
            {goalFlow.sheets}
        </>
    );
}

export function DebtsScreen() {
    const { currency, debts } = useAccountList();

    return (
        <ToolList>
            <DebtSections currency={currency} debts={debts} />
        </ToolList>
    );
}

export function InstallmentsScreen() {
    const { debts } = useAccountList();

    return (
        <ToolList>
            <InstallmentSection debts={debts} showWhenEmpty />
        </ToolList>
    );
}
