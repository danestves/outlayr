import { isPad } from "@/lib/is-pad";

/**
 * react-native-screens detent fractions are of the sheet's MAXIMUM height (the screen less the large-sheet top
 * inset), not of the screen: 0.5 for "half" lands ~40pt short of SwiftUI's `.medium`.
 */
export const CATEGORY_DETENT = 0.65;
export const SUBCATEGORY_DETENT = 0.55;
export const ACCOUNT_DETENT = 0.72;
export const INSTALLMENT_PAY_DETENT = 0.62;
export const SUBSCRIPTION_SUGGESTIONS_DETENT = 0.62;
export const JOIN_DETENT = 0.62;
export const BANK_SEARCH_DETENT = 0.62;
export const ASSISTANT_DETENT = 0.72;

/** Mirrors Swift `IdentityHero.pickerHeight`. */
const PICKER_HEIGHT = 430;
export const LARGE_SHEET_TOP_INSET = 38;
/** iPhone Duo has no status bar above its sheets, which still stop 8pt short of the window's top. */
const MIN_SHEET_TOP = 8;
/** An iPad sheet is a centered card this tall (`patches/react-native-screens`), clear of the home indicator. */
const PAD_SHEET_HEIGHT = 720;

export interface SheetInsets {
    bottom: number;
    top: number;
}

/** Swift pins the picker to a height; react-native-screens only takes fractions, so this varies per screen size. */
export function identityPickerDetent(windowHeight: number, insets: SheetInsets): number {
    return heightDetent(PICKER_HEIGHT, windowHeight, insets);
}

/**
 * UIKit scales a fraction over the sheet's height between the status bar and the home indicator, then adds the
 * indicator's inset back. Fits an iPhone 17 Pro (0.5 gave 423pt on 874pt) and both iPhone Duo displays.
 */
export function heightDetent(height: number, windowHeight: number, insets: SheetInsets): number {
    const sheetHeight = Math.max(1, windowHeight - Math.max(insets.top, MIN_SHEET_TOP) - insets.bottom);
    if (isPad) {
        return Math.min(1, height / Math.min(PAD_SHEET_HEIGHT, sheetHeight));
    }
    return Math.min(1, Math.max(0, (height - insets.bottom) / sheetHeight));
}

/**
 * UIKit applies a sheet's selected detent only once, so growing the parent to `.large` for the 430pt picker
 * (as Swift's `NewCategoryAlert.openPicker` does) means re-declaring which detents exist at all.
 */
export const LARGE_ONLY = [1];
