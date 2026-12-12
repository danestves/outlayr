import { useRouter } from "expo-router";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DebtSections } from "@/screens/accounts/debt-sections";
import { InstallmentSection } from "@/screens/accounts/installment-list";
import { useAccountList } from "@/screens/accounts/use-account-list";
import { useGoalFlow } from "@/screens/balances/goal-flow";
import { SavingsGoalsSection } from "@/screens/budgets/components/savings-goals-section";

/** The Balances Accounts sections, on a plain list a focused destination can stand on. */
export function GoalsScreen() {
    const insets = useSafeAreaInsets();
    const { currency, goals } = useAccountList();
    const router = useRouter();
    const openGoal = (id: string) => router.push({ pathname: "/goals/[id]", params: { id } });
    const goalFlow = useGoalFlow();

    return (
        <>
            <View className="bg-m3-surface flex-1">
                <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
                    <View className="px-4">
                        <SavingsGoalsSection
                            currency={currency}
                            goals={goals}
                            onAdd={goalFlow.start}
                            onPress={openGoal}
                        />
                    </View>
                </ScrollView>
            </View>
            {goalFlow.sheets}
        </>
    );
}

export function DebtsScreen() {
    const insets = useSafeAreaInsets();
    const { currency, debts } = useAccountList();

    return (
        <View className="bg-m3-surface flex-1">
            <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
                <DebtSections currency={currency} debts={debts} />
            </ScrollView>
        </View>
    );
}

export function InstallmentsScreen() {
    const insets = useSafeAreaInsets();
    const { debts } = useAccountList();

    return (
        <View className="bg-m3-surface flex-1">
            <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
                <InstallmentSection debts={debts} showWhenEmpty />
            </ScrollView>
        </View>
    );
}
