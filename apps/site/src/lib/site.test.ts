import { readdirSync } from "node:fs";
import { join } from "node:path";

import { POLICY_NOTICES } from "@outlayr/backend/confect/legal";
import { describe, expect, it } from "vite-plus/test";

import { hasKey } from "./has-key";
import { LEGAL_DAYS, legalRevised } from "./site";

const LOCALES = ["en", "de", "es", "fr", "pt"] as const;
const DAY_MS = 86_400_000;

function documents(locale: string): string[] {
    return readdirSync(join(import.meta.dirname, "../../content/legal", locale))
        .map((file) => file.replace(/\.mdx$/u, ""))
        .toSorted();
}

describe("legal effective dates", () => {
    it("publishes every date in every locale", () => {
        const slugs = Object.keys(LEGAL_DAYS).toSorted();

        for (const locale of LOCALES) {
            expect(documents(locale)).toEqual(slugs);
        }
    });

    it("keeps every notice at or before its document's effective day", () => {
        for (const notice of POLICY_NOTICES) {
            expect(notice.effectiveAtMs).toBeLessThanOrEqual(LEGAL_DAYS[notice.document].getTime());
        }
    });

    it("gives every legal page a lastmod, even before its new version takes effect", () => {
        for (const document of Object.keys(LEGAL_DAYS).filter((key) => hasKey(LEGAL_DAYS, key))) {
            expect(legalRevised(document)).not.toBeNull();
        }
    });

    it("dates every notice at UTC midnight", () => {
        for (const notice of POLICY_NOTICES) {
            expect(notice.effectiveAtMs % DAY_MS).toBe(0);
        }
    });
});
