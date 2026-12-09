import { expect, it } from "vite-plus/test";

import { canonicalRedirect } from "./canonical";

const ask = (path: string, init?: RequestInit) => canonicalRedirect(new Request(`https://tryoutlayr.com${path}`, init));

it.each([
    ["/Pricing/", "/pricing"],
    ["/en/pricing", "/pricing"],
    ["/en", "/"],
    ["/de/guides/budget-planner", "/guides/budget-planner"],
    ["/pt/blog/aguinaldo", "/es/blog/aguinaldo"],
    ["/policy", "/privacy"],
    ["/ES/guides/expense-tracker-venezuela/?utm_source=x", "/es/countries/venezuela?utm_source=x"],
    ["//example.com/A", "/example.com/a"],
    ["/en//example.com", "/example.com"],
    ["/app/settings", "https://app.tryoutlayr.com/settings"],
    ["/index.html", "/"],
    ["/index", "/"],
    ["/es/index.html", "/es"],
    ["/es.html", "/es"],
    ["/en/pricing.html", "/pricing"],
])("moves %s to %s in one hop", (from, to) => {
    const response = ask(from);
    expect(response?.status).toBe(301);
    expect(response?.headers.get("location")).toBe(to);
});

it.each(["/", "/es", "/pricing", "/es/blog/rss.xml", "/de/fragments/light/type", "/de/help"])(
    "leaves %s where it is",
    (path) => {
        expect(ask(path)).toBeNull();
    }
);

it("moves www and plain http to the secure apex, canonical path included", () => {
    const www = ask("/en/pricing", { headers: { host: "www.tryoutlayr.com" } });
    expect(www?.headers.get("location")).toBe("https://tryoutlayr.com/pricing");
    const http = ask("/", { headers: { "cf-visitor": '{"scheme":"http"}', host: "tryoutlayr.com" } });
    expect(http?.headers.get("location")).toBe("https://tryoutlayr.com/");
});

it("keeps the method of a moved POST", () => {
    expect(ask("/en/mcp", { method: "POST" })?.status).toBe(308);
});
