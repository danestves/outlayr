import { PULL_PAGE_MAX } from "@outlayr/backend/confect/sync";
import { ConvexError } from "convex/values";
import { expect, it } from "vite-plus/test";

import { pullPages, pullProfiles } from "./ledger-server";

it("does not retry a null page, which means signed out rather than a page too large", async () => {
    const limits: (number | undefined)[] = [];
    const pulling = pullPages((_cursor, limit) => {
        limits.push(limit);
        return Promise.resolve(null);
    });

    await expect(pulling).rejects.toBeInstanceOf(ConvexError);
    expect(limits).toStrictEqual([PULL_PAGE_MAX]);
});

it("keeps a null registry apart from an empty one that would read as every profile gone", async () => {
    await expect(pullProfiles(() => Promise.resolve(null), false)).resolves.toBeNull();
});

it("still answers an empty page when the registry query fails and no profile was requested", async () => {
    await expect(pullProfiles(() => Promise.reject(new Error("busy")), false)).resolves.toStrictEqual({
        cursor: 0,
        hasMore: false,
        rows: [],
    });
});
