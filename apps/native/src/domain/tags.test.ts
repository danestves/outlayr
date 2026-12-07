import { describe, expect, it } from "vite-plus/test";

import { findTagByName, normalizeTagName, tagLinkDiff } from "./tags";

describe("normalizing a tag name", () => {
    it("collapses inner whitespace so one tag cannot become two", () => {
        expect(normalizeTagName("work   trip")).toBe("work trip");
    });
});

describe("comparing two names", () => {
    it("finds an existing tag rather than making a near-duplicate", () => {
        const tags = [{ id: "1", name: "Work" }];
        expect(findTagByName(tags, " work ")?.id).toBe("1");
    });
});

describe("diffing a row's tags", () => {
    it("attaches only what is new", () => {
        expect(tagLinkDiff(["a"], ["a", "b"])).toStrictEqual({
            attach: ["b"],
            detach: [],
        });
    });

    it("detaches only what is gone", () => {
        expect(tagLinkDiff(["a", "b"], ["a"])).toStrictEqual({
            attach: [],
            detach: ["b"],
        });
    });
});
