import { Stack } from "expo-router";

import { ProfileChip } from "./profile-chip";

const renderChip = () => <ProfileChip />;

export function ProfileTitle({ inPane = false }: { inPane?: boolean }) {
    return <Stack.Screen options={inPane ? { title: "" } : { headerTitle: renderChip }} />;
}
