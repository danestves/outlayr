import { describe, expect, it } from "vite-plus/test";

import type { ParsedImportFile } from "@/data/transfer-core";

import { canAdvance, INITIAL_IMPORT_FLOW_STATE, importFlowReducer } from "./import-flow";
import type { ImportFlowEvent, ImportFlowState } from "./import-flow";
import type { ResolvedMapping } from "./import-mapping";
import type { ImportSourceId } from "./import-sources";

const PARSED: ParsedImportFile = {
    header: ["date", "description", "amount"],
    rows: [["2026-07-28", "Bakery", "12.50"]],
    width: 3,
};

const DRAFT = {
    amount: 2,
    category: null,
    currency: null,
    date: 0,
    exchangeRate: null,
    exchangeRateType: null,
    note: 1,
    type: null,
};

const RESOLVED: ResolvedMapping = {
    labelSource: "descriptionColumn",
    mapping: {
        amount: 2,
        category: 1,
        currency: null,
        date: 0,
        exchangeRate: null,
        exchangeRateType: null,
        note: 1,
        type: null,
    },
};

function dispatch(state: ImportFlowState, event: ImportFlowEvent): ImportFlowState {
    return importFlowReducer(state, event);
}

function withSource(): ImportFlowState {
    return dispatch(INITIAL_IMPORT_FLOW_STATE, {
        sourceId: "csv",
        type: "sourceSelected",
    });
}

function withFile(): ImportFlowState {
    return dispatch(withSource(), {
        draft: DRAFT,
        file: { chars: 120, name: "bank.csv" },
        gaps: [],
        parsed: PARSED,
        resolved: RESOLVED,
        type: "fileParsed",
    });
}

function withResolution(): ImportFlowState {
    return dispatch(withFile(), {
        fromModel: new Set(["bakery"]),
        links: new Map([["bakery", "cat-food"]]),
        outcome: "applied",
        reason: null,
        type: "resolutionSettled",
    });
}

describe("importFlowReducer — legal transitions", () => {
    it("keeps row selections through every category choice, since they follow source rows", () => {
        const selected = dispatch(withResolution(), { row: 3, type: "rowToggled" });
        const leftOut = dispatch(selected, {
            override: { kind: "skip" },
            plannedId: "planned:Mercado",
            type: "categoryOverridden",
        });
        const restored = dispatch(leftOut, {
            override: null,
            plannedId: "planned:Mercado",
            type: "categoryOverridden",
        });
        expect(restored.excluded).toStrictEqual(new Set([3]));
        expect(restored.categoryOverrides.has("planned:Mercado")).toBe(false);
    });
});

describe("importFlowReducer — illegal transitions are no-ops", () => {
    it("selecting the same source again changes nothing", () => {
        const state = withSource();
        expect(dispatch(state, { sourceId: "csv", type: "sourceSelected" })).toBe(state);
    });
});

describe("importFlowReducer — invalidation cascade", () => {
    it("selecting a different source clears everything downstream", () => {
        const populated = dispatch(dispatch(withResolution(), { row: 0, type: "rowToggled" }), {
            type: "commitStarted",
        });
        const otherId = "ofx" as unknown as ImportSourceId;
        const reset = dispatch(populated, {
            sourceId: otherId,
            type: "sourceSelected",
        });
        expect(reset).toStrictEqual({
            ...INITIAL_IMPORT_FLOW_STATE,
            sourceId: otherId,
        });
    });

    it("clears the prior resolution, exclusions and commit state on a new file", () => {
        const populated = dispatch(dispatch(withResolution(), { row: 0, type: "rowToggled" }), {
            type: "commitStarted",
        });
        const reparsed = dispatch(populated, {
            draft: DRAFT,
            file: { chars: 50, name: "other.csv" },
            gaps: [],
            parsed: PARSED,
            resolved: RESOLVED,
            type: "fileParsed",
        });
        expect(reparsed.resolution).toBeNull();
        expect(reparsed.excluded.size).toBe(0);
        expect(reparsed.commit).toStrictEqual({ phase: "idle" });
    });

    it("clears exclusions and commit state, but keeps the mapping, when a resolution re-settles", () => {
        const excludedAndWriting = dispatch(dispatch(withResolution(), { row: 0, type: "rowToggled" }), {
            type: "commitStarted",
        });
        const resettled = dispatch(excludedAndWriting, {
            fromModel: new Set(),
            links: new Map(),
            outcome: "unavailable",
            reason: "timeout",
            type: "resolutionSettled",
        });
        expect(resettled.excluded.size).toBe(0);
        expect(resettled.commit).toStrictEqual({ phase: "idle" });
        expect(resettled.resolved).toBe(RESOLVED);
    });

    it("preserves the excluded set when a commit fails", () => {
        const excluded = dispatch(withResolution(), {
            row: 2,
            type: "rowToggled",
        });
        const writing = dispatch(excluded, { type: "commitStarted" });
        const failed = dispatch(writing, {
            detail: "write error",
            type: "commitFailed",
        });
        expect(failed.excluded).toBe(excluded.excluded);
    });
});

describe("duplicatesFlagged", () => {
    it("flags the given rows and excludes them by default", () => {
        const state = withResolution();
        const flagged = dispatch(state, {
            rows: new Set([0, 2]),
            type: "duplicatesFlagged",
        });
        expect(flagged.duplicates).toStrictEqual(new Set([0, 2]));
        expect(flagged.excluded).toStrictEqual(new Set([0, 2]));
    });

    it("keeps a re-checked duplicate and releases a row that stops matching when the flags change", () => {
        const flagged = dispatch(withResolution(), { rows: new Set([0, 2]), type: "duplicatesFlagged" });
        const rechecked = dispatch(flagged, { row: 0, type: "rowToggled" });
        const reflagged = dispatch(rechecked, { rows: new Set([0, 5]), type: "duplicatesFlagged" });
        expect(reflagged.excluded).toStrictEqual(new Set([5]));
    });
});

describe("canAdvance", () => {
    it("cannot advance past review before a commit succeeds", () => {
        expect(canAdvance(INITIAL_IMPORT_FLOW_STATE, "review")).toBe(false);
        expect(canAdvance(withResolution(), "review")).toBe(false);
    });
});
