import { describe, expect, it } from "vite-plus/test";

import { joinedProfileLost, keepKnownJoined, profileAccess } from "./profile-access";

const JOINED = [{ profileId: "joined-1" }];
const OTHER = { profileId: "other-1" };

describe("profileAccess", () => {
    it("names the viewer's own profile", () => {
        expect(profileAccess("own-1", true, [])).toBe("own");
    });

    it("names a profile the viewer joined", () => {
        expect(profileAccess("joined-1", false, JOINED)).toBe("joined");
    });

    it("refuses an id that is neither own nor joined", () => {
        expect(profileAccess("other-1", false, JOINED)).toBe("unknown");
    });

    it("has no profile when the cookie names nothing", () => {
        expect(profileAccess(null, false, JOINED)).toBe("none");
    });
});

describe("joinedProfileLost", () => {
    it("cannot call a profile lost while the joined list is unknown", () => {
        expect(joinedProfileLost(null, "joined-1")).toBe(false);
        expect(joinedProfileLost(undefined, "joined-1")).toBe(false);
    });

    it("calls a profile lost when a real joined list does not name it", () => {
        expect(joinedProfileLost([], "joined-1")).toBe(true);
        expect(joinedProfileLost([OTHER], "joined-1")).toBe(true);
    });

    it("keeps a profile a real joined list still names", () => {
        expect(joinedProfileLost(JOINED, "joined-1")).toBe(false);
    });
});

describe("keepKnownJoined", () => {
    it("keeps the last known joined list when the server answers null", () => {
        expect(keepKnownJoined(JOINED, null)).toBe(JOINED);
        expect(keepKnownJoined([], null)).toStrictEqual([]);
    });

    it("takes a real answer, including an empty list", () => {
        expect(keepKnownJoined(JOINED, [OTHER])).toStrictEqual([OTHER]);
        expect(keepKnownJoined(JOINED, [])).toStrictEqual([]);
    });
});
