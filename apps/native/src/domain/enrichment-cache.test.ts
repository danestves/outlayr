import { beforeEach, describe, expect, it } from "vite-plus/test";

import { clearEnrichmentCache, getCachedEnrichment, setCachedEnrichment } from "./enrichment-cache";
import type { RemoteEnrichmentResult } from "./enrichment-cache";

beforeEach(() => {
    clearEnrichmentCache();
});

describe("currency scope", () => {
    it("keeps a name's answers apart per currency and leaves the bare partition alone", () => {
        const eur: RemoteEnrichmentResult = {
            categoryName: "Groceries",
            domain: "carrefour.fr",
            emoji: null,
            grounding: false,
            isNewCategory: false,
            merchantName: null,
            parentCategoryName: null,
            tags: [],
        };
        setCachedEnrichment("carrefour", eur, "EUR");

        expect(getCachedEnrichment("carrefour", "EUR")).toStrictEqual({ hit: true, value: eur });
        expect(getCachedEnrichment("carrefour", "VES")).toStrictEqual({ hit: false });
        expect(getCachedEnrichment("carrefour")).toStrictEqual({ hit: false });
    });
});
