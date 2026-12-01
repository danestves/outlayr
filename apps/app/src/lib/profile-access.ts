export type ProfileAccess = "joined" | "none" | "own" | "unknown";

export const profileAccess = (
    requested: string | null,
    own: boolean,
    joined: readonly { profileId: string }[]
): ProfileAccess => {
    if (requested === null) {
        return "none";
    }
    if (own) {
        return "own";
    }
    return joined.some((row) => row.profileId === requested) ? "joined" : "unknown";
};

/** Null means signed out or unknown, so only a real list can call the requested profile lost. */
export const joinedProfileLost = (
    joined: readonly { profileId: string }[] | null | undefined,
    profileId: string | null
): boolean => profileId !== null && Array.isArray(joined) && joined.every((row) => row.profileId !== profileId);

/** A null answer is signed out or unknown, so it keeps the last known list instead of clearing it. */
export function keepKnownJoined<Row>(
    old: readonly Row[] | undefined,
    next: readonly Row[] | null
): readonly Row[] | null {
    return next === null && old !== undefined ? old : next;
}
