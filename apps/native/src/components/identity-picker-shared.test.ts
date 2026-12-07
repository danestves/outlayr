import { describe, expect, it } from "vite-plus/test";

import { initialIdentityTab, TRANSACTION_TABS } from "./identity-picker-shared";
import type { IdentitySelection } from "./identity-picker-shared";

const EMPTY: IdentitySelection = { color: null, emoji: null, icon: null, photoColor: null, photoUri: null };
const PHOTO: IdentitySelection = {
    color: "#123456",
    emoji: null,
    icon: null,
    photoColor: "#abcdef",
    photoUri: "file:///a.jpg",
};

describe("initialIdentityTab", () => {
    it("opens on the tab holding the current pick", () => {
        expect(initialIdentityTab({ ...EMPTY, emoji: "🍕" }, TRANSACTION_TABS)).toBe("emoji");
        expect(initialIdentityTab(PHOTO, TRANSACTION_TABS)).toBe("photo");
    });
});
