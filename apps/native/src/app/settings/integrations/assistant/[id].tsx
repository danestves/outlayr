import { useLocalSearchParams } from "expo-router";

import { AssistantSheet } from "@/screens/settings/assistant-sheet";

export default function AssistantRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();

    return <AssistantSheet id={id} />;
}
