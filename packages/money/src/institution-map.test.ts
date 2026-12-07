import { describe, expect, it } from "vite-plus/test";

import {
    INSTALLMENT_REGIONS,
    installmentAppsIn,
    installmentRegion,
    searchInstallmentApps,
    isInstallmentAppAccount,
} from "./institution-map";

describe("searchInstallmentApps", () => {
    it("finds an app from any country, quoted where the person lives when it is sold there", () => {
        const found = (query: string, region: string) =>
            searchInstallmentApps(query, installmentRegion(region)).map((app) => [
                app.label,
                app.currency,
                app.regions[0],
            ]);
        expect(found("cash", "US")).toStrictEqual([["Cashea", "USD", "VE"]]);
        expect(found("klar", "DE")).toStrictEqual([["Klarna", "EUR", "DE"]]);
        expect(found("klar", "VE")).toStrictEqual([["Klarna", "USD", "US"]]);
        expect(found("Kueski", "AR")).toStrictEqual([["Kueski Pay", "MXN", "MX"]]);
        expect(found("  ", "VE")).toStrictEqual([]);
    });
});

describe("isInstallmentAppAccount", () => {
    it("knows every account the picker makes for an installment app, by the label it names it with", () => {
        const unknown = INSTALLMENT_REGIONS.flatMap(installmentAppsIn)
            .filter((app) => !isInstallmentAppAccount({ kind: "liability", name: app.label }))
            .map((app) => app.label);
        expect(unknown).toStrictEqual([]);
    });

    it("knows an app by a longer name, and only as a liability", () => {
        expect(isInstallmentAppAccount({ kind: "liability", name: "Cashea USD" })).toBeTruthy();
        expect(isInstallmentAppAccount({ kind: "asset", name: "Klarna" })).toBeFalsy();
        expect(isInstallmentAppAccount({ kind: "liability", name: "Chase Sapphire" })).toBeFalsy();
    });
});
