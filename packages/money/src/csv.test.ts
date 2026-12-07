import { describe, expect, it } from "vite-plus/test";

import { parseCsv } from "./csv-read";

describe("parseCsv", () => {
    it("keeps a row whose every field is empty out of the result", () => {
        expect(parseCsv("a,b\n,\n1,2")).toStrictEqual([
            ["a", "b"],
            ["1", "2"],
        ]);
    });
});
