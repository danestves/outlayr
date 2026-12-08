import type { ReactNode, Ref } from "react";
import { ScrollView } from "react-native";
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollViewInstance } from "react-native";

import { Text } from "@/components/text";
import { useReadableGutter } from "@/navigation/screen-frame";

interface SettingsScreenProps {
    children: ReactNode;
    footer?: string;
    keyboardShouldPersistTaps?: "always" | "handled" | "never";
    onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
    scrollRef?: Ref<ScrollViewInstance>;
}

export function SettingsScreen({
    children,
    footer,
    keyboardShouldPersistTaps,
    onScroll,
    scrollRef,
}: SettingsScreenProps) {
    const paddingHorizontal = useReadableGutter(20);
    return (
        <ScrollView
            className="bg-background flex-1"
            contentContainerClassName="pb-safe-offset-10"
            contentContainerStyle={{ paddingHorizontal }}
            contentInsetAdjustmentBehavior="automatic"
            keyboardShouldPersistTaps={keyboardShouldPersistTaps}
            onScroll={onScroll}
            ref={scrollRef}
            scrollEventThrottle={16}
        >
            {children}
            {footer ? <Text className="text-muted text-subtitle pt-8 text-center">{footer}</Text> : null}
        </ScrollView>
    );
}
