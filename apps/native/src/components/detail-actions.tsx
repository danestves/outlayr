import { Host } from "@expo/ui";
import { Button, HStack, Menu } from "@expo/ui/swift-ui";
import {
    accessibilityLabel,
    buttonStyle,
    frame,
    menuIndicator,
    menuStyle,
    padding,
    tint,
} from "@expo/ui/swift-ui/modifiers";

import { hitArea, outline } from "@/lib/swift-ui-geometry";
import { useInDetailPane } from "@/navigation/list-detail";
import { useColors } from "@/theme/use-colors";

import type { ToolbarAction, ToolbarButtonAction } from "./toolbar-action";

/** 44pt, the smallest hit target iOS asks for. */
const HIT = 44;
const GAP = 4;

export interface DetailActionsProps {
    actions: readonly ToolbarButtonAction[];
    menu?: { actions: readonly ToolbarAction[]; label: string };
}

/** A header's actions as a compact icon row: a screen rendered in a detail pane cannot own the header's toolbar. */
export function DetailActions({ actions, menu }: DetailActionsProps) {
    const inDetailPane = useInDetailPane();
    const { tint: tintColor } = useColors();
    if (!inDetailPane) {
        return null;
    }
    // An empty label with a system image draws the icon alone; the accessibility label carries the words.
    const iconButton = (action: ToolbarButtonAction) => (
        <Button
            key={action.id}
            label=""
            modifiers={[
                buttonStyle("plain"),
                frame({ minHeight: HIT, minWidth: HIT }),
                hitArea(outline.rectangle()),
                tint(tintColor),
                accessibilityLabel(action.label),
            ]}
            onPress={action.onPress}
            role={action.destructive ? "destructive" : "default"}
            systemImage={action.icon}
        />
    );
    return (
        <Host matchContents={{ vertical: true }}>
            <HStack modifiers={[padding({ vertical: 2 })]} spacing={GAP}>
                {actions.map(iconButton)}
                {menu === undefined || menu.actions.length === 0 ? null : (
                    <Menu
                        label=""
                        modifiers={[
                            buttonStyle("plain"),
                            frame({ minHeight: HIT, minWidth: HIT }),
                            hitArea(outline.rectangle()),
                            menuIndicator("hidden"),
                            menuStyle("button"),
                            tint(tintColor),
                            accessibilityLabel(menu.label),
                        ]}
                        systemImage="ellipsis"
                    >
                        {menu.actions.map((action) => (
                            <Button
                                key={action.id}
                                label={action.label}
                                onPress={action.onPress}
                                role={action.destructive ? "destructive" : "default"}
                                systemImage={action.icon}
                            />
                        ))}
                    </Menu>
                )}
            </HStack>
        </Host>
    );
}
