import { Stack } from "expo-router";
import { StyleSheet } from "react-native";

import { TitleMenuView } from "../../../../modules/title-menu";
import { useProfileMenu } from "./use-profile-menu";

const styles = StyleSheet.create({
    // Zero size: the view only installs the title menu, the system draws the title.
    menu: { height: 0, left: 0, position: "absolute", top: 0, width: 0 },
});

export function ProfileTitle({ inPane = false }: { inPane?: boolean }) {
    const { actions, name, onAction } = useProfileMenu();

    // The pane's own chip carries the name and menu, so the title must not draw a second one.
    if (inPane) {
        return <Stack.Screen options={{ title: "" }} />;
    }

    return (
        <>
            <Stack.Screen options={{ title: name }} />
            <TitleMenuView
                actions={actions}
                onPressAction={(event) => onAction(event.nativeEvent.event)}
                pointerEvents="none"
                style={styles.menu}
            />
        </>
    );
}
