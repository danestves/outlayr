import { expect, it } from "vite-plus/test";

import { carriesLabel, labelledFigure } from "./labelled-amount";

it("strips a currency symbol around the figure", () => {
    expect(labelledFigure("Cg. 500.00")).toBe("500.00");
    expect(labelledFigure("$25,993.52")).toBe("25,993.52");
    expect(labelledFigure("500,00 Cg.")).toBe("500,00");
});

it("ignores a paste with no figure", () => {
    expect(labelledFigure("Cg.")).toBeNull();
});

it("leaves a plain number unlabelled so the field inserts it at the caret", () => {
    expect(carriesLabel("9")).toBe(false);
    expect(carriesLabel("1,234.50")).toBe(false);
    expect(carriesLabel("$1,234.50")).toBe(true);
});

it("refuses text holding more than one number", () => {
    expect(labelledFigure("Invoice 42: Cg. 500.00")).toBeNull();
});

it("refuses two amounts on separate lines", () => {
    expect(labelledFigure("Cg. 500.00\n600.00")).toBeNull();
});

it("refuses a label between two numbers", () => {
    expect(labelledFigure("42Cg500")).toBeNull();
});

it("keeps a grouped figure and a bare decimal after a label", () => {
    expect(labelledFigure("Cg. 1 250,50")).toBe("1 250,50");
    expect(labelledFigure("Bs. .50")).toBe(".50");
});

it("keeps apostrophe grouping inside a figure", () => {
    expect(labelledFigure("1'250.50")).toBe("1'250.50");
    expect(labelledFigure("Bs. 1'250,50")).toBe("1'250,50");
});

it("refuses a stray mark a space keeps apart from the figure", () => {
    expect(labelledFigure("CHF ' 1'250.50")).toBeNull();
    expect(labelledFigure("CHF 1'250.50 '")).toBeNull();
    expect(labelledFigure("CHF . 50")).toBeNull();
    expect(labelledFigure("CHF' 1'250.50")).toBeNull();
});

it("refuses a sign or bracket it would otherwise drop from the amount", () => {
    expect(labelledFigure("CHF -1'250.50")).toBeNull();
    expect(labelledFigure("CHF (1'250.50)")).toBeNull();
    expect(labelledFigure("CHF \u2013 1'250.50")).toBeNull();
    expect(labelledFigure("CHF \uFF08 1'250.50\uFF09")).toBeNull();
    expect(labelledFigure("CHF \u2019 1'250.50")).toBeNull();
    expect(labelledFigure("Fr. 1'250.50")).toBe("1'250.50");
});

it("sends an apostrophe-grouped paste through the paste reader", () => {
    expect(carriesLabel("1'250.50")).toBe(true);
});

it("refuses a grouping mark hanging off either end of the figure", () => {
    expect(labelledFigure("CHF '1'250.50")).toBeNull();
    expect(labelledFigure("CHF 1'250.50'")).toBeNull();
    expect(labelledFigure("CHF ,1'250.50")).toBeNull();
    expect(labelledFigure("CHF 1'250.50.")).toBeNull();
});
