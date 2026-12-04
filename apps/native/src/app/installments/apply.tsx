import { useLocalSearchParams } from "expo-router";

import { ApplyPayment } from "@/screens/installments/apply";

export default function ApplyPaymentRoute() {
    const { accountId } = useLocalSearchParams<{ accountId: string }>();

    return <ApplyPayment accountId={accountId} />;
}
