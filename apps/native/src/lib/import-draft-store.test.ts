import { describe, expect, it } from "vite-plus/test";

import type { ParsedImportFile } from "@/data/transfer-core";
import { INITIAL_IMPORT_FLOW_STATE } from "@/domain/import-flow";
import type { MappingDraft } from "@/domain/import-mapping";

import { createImportDraftStore } from "./import-draft-store";

const PARSED: ParsedImportFile = {
    header: ["date", "description", "amount"],
    rows: [["01/08/2026", "Coffee", "3,50"]],
    width: 3,
};

const DRAFT: MappingDraft = {
    amount: 2,
    category: null,
    currency: null,
    date: 0,
    exchangeRate: null,
    exchangeRateType: null,
    note: 1,
    type: null,
};

function dispatchFileParsed(store: ReturnType<typeof createImportDraftStore>) {
    store.dispatch({
        draft: DRAFT,
        file: { chars: 42, name: "bank.csv" },
        gaps: ["noAmount"],
        parsed: PARSED,
        resolved: null,
        type: "fileParsed",
    });
}

describe("commitDismissal", () => {
    it("clears the draft when the flow is not resumable (no file parsed yet)", () => {
        const store = createImportDraftStore();
        store.dispatch({ sourceId: "csv", type: "sourceSelected" });
        store.setStep("file");

        store.commitDismissal();

        expect(store.getSnapshot().flow).toStrictEqual(INITIAL_IMPORT_FLOW_STATE);
        expect(store.getSnapshot().ui.step).toBe("source");
        expect(store.getResumeStep()).toBe("source");
    });

    it("preserves the draft and marks it resumed at the current step when the flow is resumable", () => {
        const store = createImportDraftStore();
        store.dispatch({ sourceId: "csv", type: "sourceSelected" });
        dispatchFileParsed(store);
        store.setStep("resolve");

        store.commitDismissal();

        expect(store.getSnapshot().flow.sourceId).toBe("csv");
        expect(store.getSnapshot().flow.parsed).toStrictEqual(PARSED);
        expect(store.getSnapshot().ui.step).toBe("resolve");
        expect(store.getSnapshot().ui.resumed).toBe(true);
        expect(store.getResumeStep()).toBe("resolve");
    });
});
