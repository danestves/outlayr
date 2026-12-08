import { QueryClient } from "@tanstack/react-query";
import { expect, it } from "vite-plus/test";

import { guardProfiles, joinedProfilesQuery, sessionRows } from "./account-state";
import { profilesQuery } from "./profile-registry";
import { pulled } from "./test-convex";

it("keeps other sessions' tokens out of the query cache, which the server sends to the page", () => {
    const listed = [{ id: "s1", token: "secret", updatedAt: "2026-11-10T12:00:00.000Z", userAgent: "Firefox" }];

    expect(sessionRows(listed)).toStrictEqual([
        { id: "s1", updatedAt: Date.UTC(2026, 10, 10, 12), userAgent: "Firefox" },
    ]);
});

it("keeps a seeded joined list when the live watch answers null before any observer mounts", () => {
    const client = new QueryClient();
    guardProfiles(client);
    const seeded = [{ profileId: "joined-1" }];
    client.setQueryData(joinedProfilesQuery.queryKey, seeded);

    client.setQueryData(joinedProfilesQuery.queryKey, (previous) => (previous === undefined ? undefined : null));
    expect(client.getQueryData(joinedProfilesQuery.queryKey)).toBe(seeded);

    client.setQueryData(joinedProfilesQuery.queryKey, []);
    expect(client.getQueryData(joinedProfilesQuery.queryKey)).toStrictEqual([]);
});

it("keeps the known profiles when the live watch answers null, and clears them on an empty page", () => {
    const client = new QueryClient();
    guardProfiles(client);
    const known = { cursor: 1, hasMore: false, rows: [pulled("profiles", "work", 1)] };
    const empty = { cursor: 1, hasMore: false, rows: [] };
    client.setQueryData(profilesQuery.queryKey, known);

    client.setQueryData(profilesQuery.queryKey, null);
    expect(client.getQueryData(profilesQuery.queryKey)).toBe(known);

    client.setQueryData(profilesQuery.queryKey, empty);
    expect(client.getQueryData(profilesQuery.queryKey)).toBe(empty);
});
