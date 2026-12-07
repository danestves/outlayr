import { createContext, use } from "react";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { useColors } from "@/theme/use-colors";

import { ScreenPane } from "./screen-frame";

const LIST_WIDTH = 340;

export interface ListSelection {
    selectedId: string | null;
    select: (id: string) => void;
}

const ListSelectionContext = createContext<ListSelection | null>(null);
const DetailPaneContext = createContext(false);

/** Set while a list shows its detail beside it: a row selects instead of pushing, and marks itself when selected. */
export function useListSelection(): ListSelection | null {
    return use(ListSelectionContext);
}

/** A pushed screen rendered in a detail pane: the screen beside it owns the header, so it declares none. */
export function useInDetailPane(): boolean {
    return use(DetailPaneContext);
}

/** Header chrome a pushed screen declares (title, back button, toolbar), dropped inside a detail pane. */
export function ScreenChrome({ children }: { children: ReactNode }) {
    return use(DetailPaneContext) ? null : children;
}

/** A list with the selected row's detail beside it, for a wide screen. */
export function ListDetail({
    detail,
    list,
    selection,
}: {
    detail: ReactNode;
    list: ReactNode;
    selection: ListSelection;
}) {
    const { separator } = useColors();
    return (
        // The header blurs only the first scroll view down the first-subview chain; the detail scrolls under its title.
        <View className="bg-background flex-1 flex-row-reverse">
            <ScreenPane style={styles.detail}>
                <DetailPaneContext value>{detail}</DetailPaneContext>
            </ScreenPane>
            <View style={[styles.separator, { backgroundColor: separator }]} />
            <ScreenPane style={styles.list} width={LIST_WIDTH}>
                <ListSelectionContext value={selection}>{list}</ListSelectionContext>
            </ScreenPane>
        </View>
    );
}

const styles = StyleSheet.create({
    detail: { flex: 1 },
    list: { width: LIST_WIDTH },
    separator: { width: StyleSheet.hairlineWidth },
});
