import { HOUR, RateLimiter } from "@convex-dev/rate-limiter";
import type * as Schema from "effect/Schema";

import { components } from "../convex/_generated/api";
import { findKnownFeature } from "./featureFinder";
import type { submitArgs } from "./featureRequests.spec";
import type { Email } from "./lib/email";
import type { FeatureRequestInput } from "./tables/featureRequests";

export const MAX_TEXT = 1000;
export const MAX_CONTEXT = 64;
const SUBJECT_WISH = 80;

type SubmitArgs = Schema.Struct<typeof submitArgs>["Type"];
type RequestRow = typeof FeatureRequestInput.Type;

export interface Account {
    email: string;
    userId: string;
}

export const rateLimiter = new RateLimiter(components.rateLimiter, {
    featureRequestsAnonymous: { kind: "fixed window", period: HOUR, rate: 50 },
    featureRequestsGlobal: { kind: "fixed window", period: HOUR, rate: 100, shards: 10 },
    featureRequestsPerUser: { capacity: 5, kind: "token bucket", period: HOUR, rate: 10 },
    // Apart from requests, so a send that takes the last slot never drops the "No" right after it.
    featureMatchRejections: { kind: "fixed window", period: HOUR, rate: 100, shards: 10 },
});

export function requestRow(args: SubmitArgs, account: Account | null): RequestRow | null {
    const wish = args.wish.trim();
    const reason = args.reason.trim();
    const submissionId = args.submissionId.trim();
    if (
        wish === "" ||
        wish.length > MAX_TEXT ||
        reason.length > MAX_TEXT ||
        submissionId === "" ||
        submissionId.length > MAX_CONTEXT
    ) {
        return null;
    }
    const feature = findKnownFeature(`${wish} ${reason}`);
    // Only builds whose form doesn't say "Sent with your account" send linkAccount, so they keep the old rule.
    const linked = account !== null && (args.linkAccount !== false || args.notify);
    return {
        appVersion: args.appVersion.slice(0, MAX_CONTEXT),
        locale: args.locale.slice(0, MAX_CONTEXT),
        matchedFeature: feature ?? undefined,
        notify: account !== null && args.notify,
        osName: args.osName.slice(0, MAX_CONTEXT),
        osVersion: args.osVersion.slice(0, MAX_CONTEXT),
        reason,
        submissionId,
        userId: linked ? account.userId : undefined,
        wish,
    };
}

/** Kept plain text: the owner reads it in an inbox and runs the command at the bottom. */
export function supportEmail(row: RequestRow, requestId: string, account: Account | null): Email {
    const from =
        account === null || row.userId === undefined
            ? "anonymous"
            : `${account.email} (account ${account.userId})${row.notify ? ", wants an email when it ships" : ""}`;
    const text = [
        `I wish Outlayr could: ${row.wish}`,
        `So I could: ${row.reason === "" ? "(not given)" : row.reason}`,
        "",
        `Matched feature: ${row.matchedFeature ?? "none"}`,
        `From: ${from}`,
        `App: ${row.appVersion} on ${row.osName} ${row.osVersion}, ${row.locale}`,
        `Request: ${requestId}`,
        "",
        "Mark it shipped (emails them if they asked), on production as in docs/operations/policy-change.md:",
        `convex run featureRequests:setStatus '{"requestId":"${requestId}","status":"shipped"}'`,
    ].join("\n");
    return {
        replyTo: row.notify ? account?.email : undefined,
        subject: `Feature request: ${row.wish.slice(0, SUBJECT_WISH)}`,
        text,
    };
}
