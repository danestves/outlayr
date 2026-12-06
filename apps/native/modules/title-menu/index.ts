import type { MenuAction } from "@expo/ui/community/menu";
import { requireNativeView } from "expo";
import { createElement } from "react";
import type { ComponentType } from "react";
import type { NativeSyntheticEvent, ViewProps } from "react-native";

export interface TitleMenuProps extends ViewProps {
    actions: MenuAction[];
    onPressAction: (event: NativeSyntheticEvent<{ event: string }>) => void;
}

let Native: ComponentType<TitleMenuProps> | null = null;
try {
    Native = requireNativeView<TitleMenuProps>("TitleMenu", "TitleMenuView");
} catch {
    Native = null;
}

/** Zero-size host for the native title menu; a missing pod leaves the title plain. */
export function TitleMenuView(props: TitleMenuProps) {
    if (!Native) {
        return null;
    }
    return createElement(Native, props);
}
