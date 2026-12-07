import { describe, expect, it } from "vite-plus/test";

import {
    addFriend,
    EMPTY_PEOPLE_SPLIT,
    loadedPeopleSplit,
    peopleSplitShares,
    removeFriend,
    toggleFriend,
    typedFriend,
    typedMine,
} from "./people-split";
import type { PeopleSplitDraft } from "./people-split";

const sharesOf = (draft: PeopleSplitDraft, total: number) => peopleSplitShares(draft, total, 2);

describe("people split draft", () => {
    it("splits an open draft evenly and keeps the remainder on my part", () => {
        const draft = addFriend(addFriend(EMPTY_PEOPLE_SPLIT, "ana"), "luis");
        expect(sharesOf(draft, 100)).toStrictEqual({
            friends: [
                { amount: 33.33, personId: "ana" },
                { amount: 33.33, personId: "luis" },
            ],
            mine: 33.34,
        });
    });

    it("keeps a typed figure and splits only what is left", () => {
        const draft = typedFriend(addFriend(addFriend(EMPTY_PEOPLE_SPLIT, "ana"), "luis"), "ana", 20);
        expect(sharesOf(draft, 60)).toStrictEqual({
            friends: [
                { amount: 20, personId: "ana" },
                { amount: 20, personId: "luis" },
            ],
            mine: 20,
        });
    });

    it("releases my part when typing my figure fixed the last open one", () => {
        const typedFriends = typedFriend(
            typedFriend(addFriend(addFriend(EMPTY_PEOPLE_SPLIT, "ana"), "luis"), "ana", 20),
            "luis",
            20
        );
        const typedAll = typedMine(typedFriends, 20);
        expect(typedAll.mine).toBe(20);
        expect(typedAll.friends.map((friend) => friend.amount)).toStrictEqual([20, null]);
        expect(sharesOf(typedAll, 60).friends).toStrictEqual([
            { amount: 20, personId: "ana" },
            { amount: 20, personId: "luis" },
        ]);
    });

    it("keeps the open friend open when my figure still leaves room", () => {
        const both = typedFriend(addFriend(addFriend(EMPTY_PEOPLE_SPLIT, "ana"), "luis"), "ana", 20);
        const typed = typedMine(both, 40);
        expect(typed.mine).toBe(40);
        expect(typed.friends.map((friend) => friend.amount)).toStrictEqual([20, null]);
        expect(sharesOf(typed, 80).mine).toBe(40);
    });

    it("releases me when the last open friend gets a figure", () => {
        const mineTyped = typedMine(addFriend(EMPTY_PEOPLE_SPLIT, "ana"), 40);
        const typed = typedFriend(mineTyped, "ana", 20);
        expect(typed.mine).toBeNull();
        expect(typed.friends.map((friend) => friend.amount)).toStrictEqual([20]);
        expect(sharesOf(typed, 60)).toStrictEqual({
            friends: [{ amount: 20, personId: "ana" }],
            mine: 40,
        });
    });

    it("keeps the other typed figures when a friend joins or leaves", () => {
        const draft = typedFriend(addFriend(addFriend(EMPTY_PEOPLE_SPLIT, "ana"), "luis"), "ana", 20);
        const joined = addFriend(draft, "marta");
        expect(joined.friends.find((friend) => friend.personId === "ana")?.amount).toBe(20);
        const left = removeFriend(joined, "luis");
        expect(left.friends.find((friend) => friend.personId === "ana")?.amount).toBe(20);
        expect(left.friends.map((friend) => friend.personId)).toStrictEqual(["ana", "marta"]);
    });

    it("leaves the remaining draft alone when the last friend is removed", () => {
        const draft = typedMine(addFriend(EMPTY_PEOPLE_SPLIT, "ana"), 40);
        expect(draft.mine).toBe(40);
        const removed = removeFriend(draft, "ana");
        expect(removed.friends).toStrictEqual([]);
        expect(sharesOf(removed, 60)).toStrictEqual({ friends: [], mine: 60 });
    });

    it("toggles a friend on and off", () => {
        const on = toggleFriend(EMPTY_PEOPLE_SPLIT, "ana");
        expect(on.friends.map((friend) => friend.personId)).toStrictEqual(["ana"]);
        const off = toggleFriend(on, "ana");
        expect(off.friends).toStrictEqual([]);
    });
});

describe("loadedPeopleSplit", () => {
    it("leaves every part open when the stored figures are an equal split", () => {
        const draft = loadedPeopleSplit(
            60,
            [
                { amount: 20, personId: "ana" },
                { amount: 20, personId: "luis" },
            ],
            2
        );
        expect(draft).toStrictEqual({
            friends: [
                { amount: null, personId: "ana" },
                { amount: null, personId: "luis" },
            ],
            mine: null,
        });
    });

    it("keeps the friends fixed and leaves me open when they were typed", () => {
        const draft = loadedPeopleSplit(
            60,
            [
                { amount: 15, personId: "ana" },
                { amount: 15, personId: "luis" },
            ],
            2
        );
        expect(draft).toStrictEqual({
            friends: [
                { amount: 15, personId: "ana" },
                { amount: 15, personId: "luis" },
            ],
            mine: null,
        });
        expect(sharesOf(draft, 60).mine).toBe(30);
    });

    it("keeps a friend equal to me open so a changed total does not land on my part alone", () => {
        const draft = loadedPeopleSplit(
            100,
            [
                { amount: 40, personId: "ana" },
                { amount: 30, personId: "luis" },
            ],
            2
        );
        expect(sharesOf(draft, 130)).toStrictEqual({
            friends: [
                { amount: 40, personId: "ana" },
                { amount: 45, personId: "luis" },
            ],
            mine: 45,
        });
    });

    it("keeps a friend one cent below me open, so an odd-cent split still follows a changed total", () => {
        const draft = loadedPeopleSplit(
            100.01,
            [
                { amount: 40, personId: "ana" },
                { amount: 30, personId: "luis" },
            ],
            2
        );
        expect(sharesOf(draft, 100.01)).toStrictEqual({
            friends: [
                { amount: 40, personId: "ana" },
                { amount: 30, personId: "luis" },
            ],
            mine: 30.01,
        });
        expect(sharesOf(draft, 120)).toStrictEqual({
            friends: [
                { amount: 40, personId: "ana" },
                { amount: 40, personId: "luis" },
            ],
            mine: 40,
        });
    });

    it("is empty without stored shares", () => {
        expect(loadedPeopleSplit(60, [], 2)).toStrictEqual(EMPTY_PEOPLE_SPLIT);
    });
});
