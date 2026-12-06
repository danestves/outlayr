import type { TourInsets, TourWindow } from "./callout-layout";

export type TourSlotId = "balances.add" | "log.search";

// Device-tuned estimates: a native toolbar item cannot be measured from JS.
const ITEM_SIZE = 44;
const EDGE_MARGIN = 16;
const ITEM_GAP = 8;
const BAR_HEIGHT = 44;
const ITEM_RADIUS = 22;

// iPhone Duo stacks toolbar items down a system column on the trailing edge, below the clock.
const COLUMN_ITEM_SIZE = 48;
const COLUMN_ITEM_PITCH = 60;
const COLUMN_CENTER_FROM_EDGE = 48;
// Measured on the iOS 27.1 simulator: the cover display's column starts lower than the inner display's.
const COLUMN_FIRST_CENTER_Y = { cover: 197, inner: 148 } as const;

const SLOT_PLACEMENT = {
    "balances.add": { index: 0, side: "right" },
    "log.search": { index: 0, side: "left" },
} as const;

export interface TourSlotRect {
    height: number;
    radius: number;
    width: number;
    x: number;
    y: number;
}

export function toolbarSlot(
    window: TourWindow,
    insets: TourInsets,
    side: "left" | "right",
    indexFromEdge: number
): TourSlotRect {
    const fromEdge = EDGE_MARGIN + indexFromEdge * (ITEM_SIZE + ITEM_GAP);
    return {
        height: ITEM_SIZE,
        radius: ITEM_RADIUS,
        width: ITEM_SIZE,
        x: side === "left" ? fromEdge : window.width - fromEdge - ITEM_SIZE,
        y: insets.top + (BAR_HEIGHT - ITEM_SIZE) / 2,
    };
}

function columnSlot(window: TourWindow, indexFromTop: number): TourSlotRect {
    const firstCenterY = window.height > window.width ? COLUMN_FIRST_CENTER_Y.cover : COLUMN_FIRST_CENTER_Y.inner;
    return {
        height: COLUMN_ITEM_SIZE,
        radius: COLUMN_ITEM_SIZE / 2,
        width: COLUMN_ITEM_SIZE,
        x: window.width - COLUMN_CENTER_FROM_EDGE - COLUMN_ITEM_SIZE / 2,
        y: firstCenterY + indexFromTop * COLUMN_ITEM_PITCH - COLUMN_ITEM_SIZE / 2,
    };
}

/** `itemsAbove` counts the toolbar items iPhone Duo's column stacks above the slot's own, in declaration order. */
export function slotRect(slot: TourSlotId, window: TourWindow, insets: TourInsets, itemsAbove: number): TourSlotRect {
    const placement = SLOT_PLACEMENT[slot];
    // A landscape iPhone insets both sides alike; only the Duo's column insets the trailing side alone.
    if (insets.right > 0 && insets.left === 0) {
        return columnSlot(window, itemsAbove);
    }
    return toolbarSlot(window, insets, placement.side, placement.index);
}
