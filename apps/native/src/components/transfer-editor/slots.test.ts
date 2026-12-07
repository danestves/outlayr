import { describe, expect, it } from "vite-plus/test";

import { sentenceSlotNames } from "@/domain/sentence-template";
import { CATALOGS } from "@/i18n/catalog";
import { SUPPORTED_LANGUAGES } from "@/i18n/languages";

import { TRANSFER_SENTENCE_KEYS, TRANSFER_SENTENCE_SLOTS } from "./transfer-sentence";

describe("transfer sentence templates", () => {
    it.each(SUPPORTED_LANGUAGES)("states every fact exactly once across the %s clauses", (language) => {
        const stated = TRANSFER_SENTENCE_KEYS.filter((key) => key !== "transfers.sentence.noFee").flatMap((key) =>
            sentenceSlotNames(CATALOGS[language][key] ?? "")
        );
        expect(stated.sort()).toStrictEqual([...TRANSFER_SENTENCE_SLOTS].sort());
    });
});
