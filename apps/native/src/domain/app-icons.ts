import type { TranslationKey } from "@/i18n/catalog";

export type AppIconSection = "mark" | "ori" | "objects";

export interface AppIconChoice {
    detail: TranslationKey;
    label: TranslationKey;
    /** `null` for the primary: iOS reports it as null, and Debug and Release ship different primaries. */
    name: string | null;
    section: AppIconSection;
    slug: string;
}

export const APP_ICONS = [
    {
        detail: "appIcon.default.detail",
        label: "appIcon.default.label",
        name: null,
        section: "mark",
        slug: "default",
    },
    {
        detail: "appIcon.ink.detail",
        label: "appIcon.ink.label",
        name: "OutlayrInk",
        section: "mark",
        slug: "ink",
    },
    {
        detail: "appIcon.hairline.detail",
        label: "appIcon.hairline.label",
        name: "OutlayrHairline",
        section: "mark",
        slug: "hairline",
    },
    {
        detail: "appIcon.mono.detail",
        label: "appIcon.mono.label",
        name: "OutlayrMono",
        section: "mark",
        slug: "mono",
    },
    {
        detail: "appIcon.emboss.detail",
        label: "appIcon.emboss.label",
        name: "OutlayrEmboss",
        section: "mark",
        slug: "emboss",
    },
    {
        detail: "appIcon.ori.detail",
        label: "appIcon.ori.label",
        name: "OutlayrOri",
        section: "ori",
        slug: "ori",
    },
    {
        detail: "appIcon.oriPeek.detail",
        label: "appIcon.oriPeek.label",
        name: "OutlayrOriPeek",
        section: "ori",
        slug: "ori-peek",
    },
    {
        detail: "appIcon.oriShades.detail",
        label: "appIcon.oriShades.label",
        name: "OutlayrOriShades",
        section: "ori",
        slug: "ori-shades",
    },
    {
        detail: "appIcon.oriAstronaut.detail",
        label: "appIcon.oriAstronaut.label",
        name: "OutlayrOriAstronaut",
        section: "ori",
        slug: "ori-astronaut",
    },
    {
        detail: "appIcon.oriCoin.detail",
        label: "appIcon.oriCoin.label",
        name: "OutlayrOriCoin",
        section: "ori",
        slug: "ori-coin",
    },
    {
        detail: "appIcon.oriMacaw.detail",
        label: "appIcon.oriMacaw.label",
        name: "OutlayrOriMacaw",
        section: "ori",
        slug: "ori-macaw",
    },
    {
        detail: "appIcon.oriNap.detail",
        label: "appIcon.oriNap.label",
        name: "OutlayrOriNap",
        section: "ori",
        slug: "ori-nap",
    },
    {
        detail: "appIcon.oriHoliday.detail",
        label: "appIcon.oriHoliday.label",
        name: "OutlayrOriHoliday",
        section: "ori",
        slug: "ori-holiday",
    },
    {
        detail: "appIcon.arepa.detail",
        label: "appIcon.arepa.label",
        name: "OutlayrArepa",
        section: "objects",
        slug: "arepa",
    },
    {
        detail: "appIcon.coffee.detail",
        label: "appIcon.coffee.label",
        name: "OutlayrCoffee",
        section: "objects",
        slug: "coffee",
    },
    {
        detail: "appIcon.piggy.detail",
        label: "appIcon.piggy.label",
        name: "OutlayrPiggy",
        section: "objects",
        slug: "piggy",
    },
    {
        detail: "appIcon.sushi.detail",
        label: "appIcon.sushi.label",
        name: "OutlayrSushi",
        section: "objects",
        slug: "sushi",
    },
    {
        detail: "appIcon.planet.detail",
        label: "appIcon.planet.label",
        name: "OutlayrPlanet",
        section: "objects",
        slug: "planet",
    },
    {
        detail: "appIcon.receipt.detail",
        label: "appIcon.receipt.label",
        name: "OutlayrReceipt",
        section: "objects",
        slug: "receipt",
    },
    {
        detail: "appIcon.balloon.detail",
        label: "appIcon.balloon.label",
        name: "OutlayrBalloon",
        section: "objects",
        slug: "balloon",
    },
] as const satisfies readonly AppIconChoice[];

/** Literal, so `app/settings/app-icon.tsx` fails to compile when a slug lacks a preview. */
export type AppIconSlug = (typeof APP_ICONS)[number]["slug"];

export function appIconChoice(active: string | null): AppIconChoice {
    return APP_ICONS.find((icon) => icon.name === active) ?? APP_ICONS[0];
}

export function appIconLabel(active: string | null): TranslationKey {
    return appIconChoice(active).label;
}

/** Pinned against `app.config.ts` by `app-icons.test.ts`, so it cannot drift from the build's `extra`. */
export const RELEASE_PRIMARY_ICON = "Outlayr";

/**
 * A Debug build's primary is the blueprint icon and iOS reports `null` for either, so the Default row reads
 * `extra.primaryAppIcon` (null on builds made before it was carried).
 */
export function defaultRowDetail(primary: string | null): TranslationKey {
    return primary === RELEASE_PRIMARY_ICON ? "appIcon.default.detail" : "appIcon.default.detailDev";
}

export interface AppIconState {
    active: string | null;
    /** Boxed so a request for the primary (name `null`) is not read as no request. */
    pending: { name: string | null } | null;
}

export type AppIconEvent =
    | { kind: "tap"; name: string | null }
    | { kind: "resolved"; name: string | null }
    | { kind: "rejected"; reported: string | null };

/** Returns `state` itself when nothing changes, so a caller can spot a dropped tap by identity. */
export function appIconTransition(state: AppIconState, event: AppIconEvent): AppIconState {
    switch (event.kind) {
        case "tap": {
            // Overlapping setAlternateIconName calls are a documented rejection source, and the last to settle wins.
            return state.pending === null ? { active: event.name, pending: { name: event.name } } : state;
        }
        case "resolved": {
            // A landing for anything but the outstanding request is stale and would resurrect an abandoned icon.
            return state.pending !== null && state.pending.name === event.name
                ? { active: event.name, pending: null }
                : state;
        }
        case "rejected": {
            return { active: event.reported, pending: null };
        }
        default: {
            const unhandled: never = event;
            throw new Error(`Unhandled app icon event: ${JSON.stringify(unhandled)}`);
        }
    }
}
