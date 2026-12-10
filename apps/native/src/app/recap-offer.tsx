import { useLocalSearchParams } from "expo-router";

import { RecapOffer } from "@/screens/recap-offer";

export default function RecapOfferScreen() {
    const { month } = useLocalSearchParams<{ month?: string }>();
    return <RecapOffer month={month} />;
}
