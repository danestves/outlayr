import type { ImportApp } from "@outlayr/importer/import-app";

// Brand names, so every language reads them the way the apps spell them.
export const IMPORT_APP_NAMES = {
    moneyManager: "Money Manager",
    rial: "Rial",
    tuCaja: "Tu Caja",
    bluecoins: "Bluecoins",
    moneyPro: "Money Pro",
} as const satisfies Record<ImportApp, string>;

/** Whether the export carries a balance per account; Rial and Tu Caja export movements only. */
export const IMPORT_APP_EXPORTS_BALANCES = {
    moneyManager: true,
    rial: false,
    tuCaja: false,
    bluecoins: true,
    moneyPro: false,
} as const satisfies Record<ImportApp, boolean>;
