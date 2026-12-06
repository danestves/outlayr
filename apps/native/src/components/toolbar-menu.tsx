import { Stack } from "expo-router";

import type { ToolbarAction } from "./toolbar-action";

/** A header menu's items, from the same actions a detail pane renders as content. */
export function stackMenuActions(actions: readonly ToolbarAction[]) {
    return actions.map((action) => (
        <Stack.Toolbar.MenuAction
            destructive={action.destructive}
            icon={action.icon}
            key={action.id}
            onPress={action.onPress}
        >
            {action.label}
        </Stack.Toolbar.MenuAction>
    ));
}
