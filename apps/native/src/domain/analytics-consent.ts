const OPT_IN_REGIONS = new Set([
    "AT",
    "AX",
    "BE",
    "BG",
    "CY",
    "CZ",
    "DE",
    "DK",
    "EE",
    "ES",
    "FI",
    "FR",
    "GB",
    "GF",
    "GP",
    "GR",
    "HR",
    "HU",
    "IE",
    "IS",
    "IT",
    "LI",
    "LT",
    "LU",
    "LV",
    "MF",
    "MQ",
    "MT",
    "NL",
    "NO",
    "PL",
    "PT",
    "RE",
    "RO",
    "SE",
    "SI",
    "SK",
    "YT",
]);

/** EEA and UK devices opt in to analytics and to free-plan sync instead of getting either by default. */
export function inOptInRegion(regionCode: string | null | undefined): boolean {
    return OPT_IN_REGIONS.has(regionCode?.toUpperCase() ?? "");
}

export function analyticsOnByDefault(regionCode: string | null | undefined): boolean {
    return !inOptInRegion(regionCode);
}
