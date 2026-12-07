/** The SF Symbols a header action may draw. A detail pane renders them in its content instead of the header. */
export type ToolbarActionIcon =
    | "calendar"
    | "calendar.badge.minus"
    | "calendar.badge.plus"
    | "cart.badge.plus"
    | "pencil"
    | "percent"
    | "plus"
    | "square.and.arrow.up"
    | "text.viewfinder"
    | "trash";

export interface ToolbarAction {
    destructive?: boolean;
    /** A menu item without one draws no icon, matching what the narrow header menu shows. */
    icon?: ToolbarActionIcon;
    /** Unique within one toolbar. */
    id: string;
    label: string;
    onPress: () => void;
}

/** A row button draws only its icon, so it needs one. */
export interface ToolbarButtonAction extends ToolbarAction {
    icon: ToolbarActionIcon;
}
