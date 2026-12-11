import { convexQuery } from "@convex-dev/react-query";
import { api } from "@outlayr/backend/convex/_generated/api";
import { useMirror } from "@outlayr/shared/lifecycle";
import { queryOptions, skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useMatch } from "@tanstack/react-router";

import { authClient } from "./auth-client";
import { convexClient } from "./convex";
import type { BankInstitution } from "./linked-banks";
import { currentProfileId } from "./profile";
import { keepKnownJoined } from "./profile-access";
import { profilesQuery } from "./profile-registry";
import { currentPush } from "./web-push";
import { webhooksOpen } from "./webhooks";

const FOR_THE_SESSION = Number.POSITIVE_INFINITY;
const PLAN_FRESH_MS = 5 * 60_000;
const AUTH_FRESH_MS = 60_000;

const kept = { gcTime: FOR_THE_SESSION } as const;

export const limitsQuery = { ...convexQuery(api.limits.mine, {}), ...kept };
export const notionQuery = { ...convexQuery(api.notion.connected, {}), ...kept };
export const referralsQuery = { ...convexQuery(api.referrals.overview, {}), ...kept };
export const connectionsQuery = { ...convexQuery(api.mcp.listConnections, {}), ...kept };
export const bankOverviewQuery = { ...convexQuery(api.banking.overviewV2, {}), ...kept };
export const sharedLinksQuery = { ...convexQuery(api.sharedReports.mine, {}), ...kept };
export const webhooksQuery = { ...convexQuery(api.webhooks.status, {}), ...kept };
export const joinedProfilesQuery = { ...convexQuery(api.profileSharing.joinedV2, {}), ...kept };

/**
 * A null answer means signed out or unknown, and caching it would clear every profile. Set as query defaults because
 * the live watch can answer a server-seeded entry before any observer brings its options.
 */
export function guardProfiles(client: QueryClient) {
    client.setQueryDefaults(joinedProfilesQuery.queryKey, {
        structuralSharing: (oldData, newData) =>
            keepKnownJoined(Array.isArray(oldData) ? oldData : undefined, Array.isArray(newData) ? newData : null),
    });
    client.setQueryDefaults(profilesQuery.queryKey, {
        structuralSharing: (oldData, newData) => newData ?? oldData ?? null,
    });
}

export const pushConfigQuery = queryOptions({
    ...kept,
    queryFn: () => convexClient().query(api.webPush.config, {}),
    queryKey: ["web-push", "config"],
    staleTime: FOR_THE_SESSION,
});

export const profileSharingEnabledQuery = queryOptions({
    ...kept,
    queryFn: () => convexClient().query(api.profileSharing.enabled, {}),
    queryKey: ["profile-sharing", "enabled"],
    staleTime: FOR_THE_SESSION,
});

export const profileMembersQuery = (profileId: string | null) => ({
    ...convexQuery(api.profileSharing.members, profileId === null ? "skip" : { profileId }),
    ...kept,
});

export const reminderQuery = (endpoint: string | null | undefined) => ({
    ...convexQuery(api.webPush.mine, endpoint ? { endpoint } : "skip"),
    ...kept,
});

export const bankSearchQuery = (
    q: string,
    region: string | null,
    providers: readonly BankInstitution["provider"][]
) => ({
    ...convexQuery(api.banking.searchInstitutions, { providers: [...providers], q, region }),
    ...kept,
});

export const pushEndpointQuery = queryOptions({
    ...kept,
    queryFn: async () => {
        const subscription = await currentPush();
        return { endpoint: subscription?.endpoint ?? null };
    },
    queryKey: ["web-push", "endpoint"],
});

export const planQuery = queryOptions({
    ...kept,
    queryFn: () => convexClient().action(api.billing.plan, {}),
    queryKey: ["billing", "plan"],
    retry: false,
    staleTime: PLAN_FRESH_MS,
});

/** Whether the account is on Free. Pending or errored reads as not Free. */
export const useFreePlan = () => useQuery(limitsQuery).data?.pro === false;

/**
 * Caps the Personal ledger only: a shared profile rides on its owner's plan, so a free member must stay unlocked
 * there. Pending reads as unlocked either way, since the server still refuses past a cap.
 */
export const useProLocked = () => {
    const free = useFreePlan();
    const loaded = useMatch({ from: "/_account/_app", select: (match) => match.loaderData, shouldThrow: false });
    return free && (loaded?.profileId ?? null) === null;
};

type AuthSession = typeof authClient.$Infer.Session;

export interface Profile {
    email: string;
    emailVerified: boolean;
    id: string;
    image: string | null;
    name: string;
    sessionId: string;
}

const profileOf = ({ session, user }: AuthSession): Profile => ({
    email: user.email,
    emailVerified: user.emailVerified,
    id: user.id,
    image: user.image ?? null,
    name: user.name,
    sessionId: session.id,
});

const profileQuery = queryOptions<Profile>({
    ...kept,
    queryFn: skipToken,
    queryKey: ["auth", "profile"],
    staleTime: FOR_THE_SESSION,
});

interface ListedSession {
    id: string;
    updatedAt: Date | number | string;
    userAgent?: string | null;
}

export const sessionRows = (sessions: readonly ListedSession[]) =>
    sessions.map(({ id, updatedAt, userAgent }) => ({
        id,
        updatedAt: new Date(updatedAt).getTime(),
        userAgent: userAgent ?? null,
    }));

export const sessionsQuery = queryOptions({
    ...kept,
    queryFn: async () => {
        const { data, error } = await authClient.listSessions();
        if (error || !data) {
            throw new Error("Could not list sessions");
        }
        return sessionRows(data);
    },
    queryKey: ["auth", "sessions"],
    staleTime: AUTH_FRESH_MS,
});

export const accountsQuery = queryOptions({
    ...kept,
    queryFn: async () => {
        const { data, error } = await authClient.listAccounts();
        if (error || !data) {
            throw new Error("Could not list sign-in methods");
        }
        return data.map(({ createdAt, id, providerId }) => ({
            id,
            linkedAt: new Date(createdAt).getTime(),
            providerId,
        }));
    },
    queryKey: ["auth", "accounts"],
    staleTime: AUTH_FRESH_MS,
});

export const useProfile = () => useQuery(profileQuery).data;

export function useProfileMirror() {
    const client = useQueryClient();
    const { data: session } = authClient.useSession();
    useMirror([client, session], () => {
        if (session) {
            client.setQueryData(profileQuery.queryKey, profileOf(session));
        }
    });
}

export function seedProfile(client: QueryClient, profile: Profile | undefined) {
    if (profile) {
        client.setQueryData(profileQuery.queryKey, profile);
    }
}

export const offerProfile = (client: QueryClient, profile: Profile | undefined) =>
    seedProfile(client, client.getQueryData(profileQuery.queryKey) ?? profile);

const unlessKnown = { staleTime: Number.POSITIVE_INFINITY } as const;

// Settings-only queries start from the Settings loader, since every cached convexQuery is a live subscription.
export function warmSettingsState(client: QueryClient) {
    void client.prefetchQuery({ ...limitsQuery, ...unlessKnown });
    void client.prefetchQuery({ ...notionQuery, ...unlessKnown });
    void client.prefetchQuery({ ...referralsQuery, ...unlessKnown });
    void client.prefetchQuery({ ...connectionsQuery, ...unlessKnown });
    void client.prefetchQuery({ ...bankOverviewQuery, ...unlessKnown });
    void client.prefetchQuery({ ...pushConfigQuery, ...unlessKnown });
    void client.prefetchQuery({ ...joinedProfilesQuery, ...unlessKnown });
    void client.prefetchQuery({ ...profileSharingEnabledQuery, ...unlessKnown });
    const profileId = currentProfileId();
    if (profileId !== null) {
        void client.prefetchQuery({ ...profileMembersQuery(profileId), ...unlessKnown });
    }
    void client.prefetchQuery({ ...planQuery, ...unlessKnown });
    void client.prefetchQuery({ ...profilesQuery, ...unlessKnown });
    void client.prefetchQuery({ ...sessionsQuery, ...unlessKnown });
    void client.prefetchQuery({ ...accountsQuery, ...unlessKnown });
    void client
        .fetchQuery({ ...pushEndpointQuery, ...unlessKnown })
        .then(({ endpoint }) => client.prefetchQuery({ ...reminderQuery(endpoint), ...unlessKnown }))
        .catch(() => undefined);
}

export function warmWebhooksState(client: QueryClient) {
    if (webhooksOpen(Date.now())) {
        void client.prefetchQuery({ ...webhooksQuery, ...unlessKnown });
    }
}
