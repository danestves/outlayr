import { shareOut } from "@outlayr/money/expense-shares";
import { roundMoney } from "@outlayr/money/round";

export interface PeopleSplitFriend {
    amount: number | null;
    personId: string;
}

/** `mine` and each friend's figure; `null` means an equal part of whatever the fixed figures leave. */
export interface PeopleSplitDraft {
    friends: PeopleSplitFriend[];
    mine: number | null;
}

export interface PeopleSplitShares {
    friends: { amount: number; personId: string }[];
    mine: number;
}

export const EMPTY_PEOPLE_SPLIT: PeopleSplitDraft = { friends: [], mine: null };

export function loadedPeopleSplit(
    total: number,
    stored: readonly { amount: number; personId: string }[],
    decimals: number
): PeopleSplitDraft {
    if (stored.length === 0) {
        return EMPTY_PEOPLE_SPLIT;
    }
    // `shareOut` hands odd units to the first parts, and rows come back in id order.
    const shares = [...stored].sort((a, b) => b.amount - a.amount);
    const mine = roundMoney(total - shares.reduce((sum, share) => sum + share.amount, 0), decimals);
    const scale = 10 ** decimals;
    const mineMinor = Math.round(mine * scale);
    return {
        friends: shares.map((share) => {
            const minor = Math.round(roundMoney(share.amount, decimals) * scale);
            // `shareOut` gives spare units to my part first, so an equal friend can be one unit below.
            const open = minor === mineMinor || minor === mineMinor - 1;
            return { amount: open ? null : roundMoney(share.amount, decimals), personId: share.personId };
        }),
        mine: null,
    };
}

export function peopleSplitShares(draft: PeopleSplitDraft, total: number, decimals: number): PeopleSplitShares {
    if (draft.friends.length === 0) {
        return { friends: [], mine: total };
    }
    const parts = [draft.mine, ...draft.friends.map((friend) => friend.amount)];
    const amounts = shareOut(total, parts, decimals);
    return {
        friends: draft.friends.map((friend, index) => ({
            amount: amounts[index + 1] ?? 0,
            personId: friend.personId,
        })),
        mine: amounts[0] ?? 0,
    };
}

function withFriends(draft: PeopleSplitDraft, friends: PeopleSplitFriend[]): PeopleSplitDraft {
    if (friends.length === 0) {
        return { friends, mine: draft.mine };
    }
    const allFixed = draft.mine !== null && friends.every((friend) => friend.amount !== null);
    return { friends, mine: allFixed ? null : draft.mine };
}

export function addFriend(draft: PeopleSplitDraft, personId: string): PeopleSplitDraft {
    if (draft.friends.some((friend) => friend.personId === personId)) {
        return draft;
    }
    return { friends: [...draft.friends, { amount: null, personId }], mine: draft.mine };
}

export function removeFriend(draft: PeopleSplitDraft, personId: string): PeopleSplitDraft {
    return withFriends(
        draft,
        draft.friends.filter((friend) => friend.personId !== personId)
    );
}

export function toggleFriend(draft: PeopleSplitDraft, personId: string): PeopleSplitDraft {
    return draft.friends.some((friend) => friend.personId === personId)
        ? removeFriend(draft, personId)
        : addFriend(draft, personId);
}

export function typedMine(draft: PeopleSplitDraft, amount: number): PeopleSplitDraft {
    const allFriendsFixed = draft.friends.every((friend) => friend.amount !== null);
    if (draft.friends.length === 0 || !allFriendsFixed) {
        return { friends: draft.friends, mine: amount };
    }
    const last = draft.friends.length - 1;
    return {
        friends: draft.friends.map((friend, index) => (index === last ? { ...friend, amount: null } : friend)),
        mine: amount,
    };
}

export function typedFriend(draft: PeopleSplitDraft, personId: string, amount: number): PeopleSplitDraft {
    if (!draft.friends.some((friend) => friend.personId === personId)) {
        return draft;
    }
    const friends = draft.friends.map((friend) => (friend.personId === personId ? { ...friend, amount } : friend));
    const everyFriendFixed = friends.every((friend) => friend.amount !== null);
    return { friends, mine: everyFriendFixed && draft.mine !== null ? null : draft.mine };
}

export function personNamed(
    people: readonly { id: string; name: string }[],
    name: string
): { id: string; name: string } | null {
    const wanted = name.trim().toLocaleLowerCase();
    return people.find((person) => person.name.trim().toLocaleLowerCase() === wanted) ?? null;
}
