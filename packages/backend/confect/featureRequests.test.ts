/// <reference types="vite/client" />

import rateLimiterTest from "@convex-dev/rate-limiter/test";
import workpoolTest from "@convex-dev/workpool/test";
import { convexTest } from "convex-test";
import type { TestConvex } from "convex-test";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import { authenticatedAs, seedAuthUser } from "./test.helpers";

const modules = import.meta.glob("../convex/**/*.ts");

const ARGS = {
    appVersion: "1.4.0",
    locale: "es-VE",
    notify: true,
    osName: "iOS",
    osVersion: "26.1",
    reason: "",
    submissionId: "3f0c8a2e-5b7d-4c1e-9a6f-2d8b4e7c1a90",
    wish: "split a bill with friends",
};

const SUPPORT_EMAIL = "support@tryoutlayr.com";

afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

function setup() {
    const t = convexTest(schema, modules);
    rateLimiterTest.register(t);
    workpoolTest.register(t, "emailPool");
    workpoolTest.register(t, "noticePool");
    return t;
}

const requests = (t: TestConvex<typeof schema>) => t.run((ctx) => ctx.db.query("featureRequests").collect());

const outbox = (t: TestConvex<typeof schema>) => t.run((ctx) => ctx.db.query("outboundEmails").collect());

async function onlyRequest(t: TestConvex<typeof schema>) {
    const [row] = await requests(t);
    if (row === undefined) {
        throw new Error("no feature request stored");
    }
    return row;
}

/** Cloudflare's shape, since the test env configures it: a send reaches `fetch` only when it is really queued. */
function sentEmails() {
    const sent: { subject: string; to: string }[] = [];
    vi.stubGlobal(
        "fetch",
        vi.fn(async (_url: string, init?: RequestInit) => {
            const {
                subject,
                to: [to = ""],
            }: { subject: string; to: string[] } = JSON.parse(String(init?.body));
            sent.push({ subject, to });
            return Response.json({ errors: [], success: true });
        })
    );
    return sent;
}

describe("submitting a feature request", () => {
    it("files every signed-in request under the account and replies only to those who asked", async () => {
        const t = setup();
        const owner = await seedAuthUser(t);
        const asOwner = authenticatedAs(t, owner);

        await asOwner.action(api.featureRequests.submit, { ...ARGS, notify: true });
        await asOwner.action(api.featureRequests.submit, { ...ARGS, notify: false, submissionId: "quiet" });
        // An older build's form never said "Sent with your account", so analytics off keeps it unlinked.
        await asOwner.action(api.featureRequests.submit, {
            ...ARGS,
            linkAccount: false,
            notify: false,
            submissionId: "old-build",
        });
        await t.action(api.featureRequests.submit, { ...ARGS, notify: true, submissionId: "anonymous" });
        const guest = await seedAuthUser(t, { email: "guest@example.com", guest: true });
        await authenticatedAs(t, guest).action(api.featureRequests.submit, { ...ARGS, submissionId: "guest" });

        const rows = await requests(t);
        expect(rows.map(({ notify, userId }) => [notify, userId])).toStrictEqual([
            [true, owner.userId],
            [false, owner.userId],
            [false, undefined],
            [false, undefined],
            [false, undefined],
        ]);

        const [notified, quiet, oldBuild, anonymous] = await outbox(t);
        expect(notified).toMatchObject({ replyTo: owner.email, to: SUPPORT_EMAIL });
        expect(notified?.text).toContain("wants an email when it ships");
        expect(quiet?.replyTo).toBeUndefined();
        expect(quiet?.text).toContain(`From: ${owner.email} (account ${owner.userId})`);
        expect(quiet?.text).not.toContain("wants an email");
        expect(oldBuild?.text).toContain("From: anonymous");
        expect(anonymous?.replyTo).toBeUndefined();
        expect(anonymous?.text).toContain("From: anonymous");
    });

    it("stores the feature it recognized and answers the caller with it", async () => {
        const t = setup();

        await expect(
            t.action(api.featureRequests.send, { ...ARGS, wish: "move an entry to another account" })
        ).resolves.toStrictEqual({ feature: "entryAccount", status: "ok" });
        await t.action(api.featureRequests.send, { ...ARGS, submissionId: "plain" });

        const [matched, plain] = await requests(t);
        expect(matched).toMatchObject({ matchRejected: false, matchedFeature: "entryAccount", status: "new" });
        expect(plain?.matchedFeature).toBeUndefined();

        const [matchedEmail, plainEmail] = await outbox(t);
        expect(matchedEmail?.text).toContain("Matched feature: entryAccount");
        expect(plainEmail?.text).toContain("Matched feature: none");
    });

    it("stores nothing when the wish is blank", async () => {
        const t = setup();

        await expect(t.action(api.featureRequests.send, { ...ARGS, wish: "  " })).resolves.toStrictEqual({
            feature: null,
            status: "invalid",
        });
        await expect(requests(t)).resolves.toStrictEqual([]);
        await expect(outbox(t)).resolves.toStrictEqual([]);
    });

    it("files a retried send once", async () => {
        const t = setup();

        await t.action(api.featureRequests.send, ARGS);
        await expect(t.action(api.featureRequests.send, ARGS)).resolves.toMatchObject({ status: "ok" });

        await expect(requests(t)).resolves.toHaveLength(1);
        await expect(outbox(t)).resolves.toHaveLength(1);
    });

    it("caps signed-out requests on their own, so they can't lock out signed-in users", async () => {
        const t = setup();
        const owner = await seedAuthUser(t);

        for (let index = 0; index < 50; index += 1) {
            await t.action(api.featureRequests.submit, { ...ARGS, submissionId: `anonymous-${index}` });
        }

        await expect(t.action(api.featureRequests.submit, ARGS)).resolves.toBe("rateLimited");
        await expect(authenticatedAs(t, owner).action(api.featureRequests.submit, ARGS)).resolves.toBe("ok");
    });
});

describe("rejecting a feature match", () => {
    it("marks only the request whose stored feature was rejected", async () => {
        const t = setup();
        await t.action(api.featureRequests.send, { ...ARGS, wish: "move an entry to another account" });

        await expect(
            t.action(api.featureRequests.rejectMatch, { feature: "entryTime", submissionId: ARGS.submissionId })
        ).resolves.toBe("ok");
        await expect(
            t.action(api.featureRequests.rejectMatch, { feature: "entryAccount", submissionId: "no-such-request" })
        ).resolves.toBe("ok");
        await expect(onlyRequest(t)).resolves.toMatchObject({ matchRejected: false });

        await expect(
            t.action(api.featureRequests.rejectMatch, { feature: "entryAccount", submissionId: ARGS.submissionId })
        ).resolves.toBe("ok");
        await expect(onlyRequest(t)).resolves.toMatchObject({ matchRejected: true });
    });
});

describe("marking a request shipped", () => {
    it("emails the person once, however often the status is set to shipped", async () => {
        vi.useFakeTimers();
        const sent = sentEmails();
        const t = setup();
        const owner = await seedAuthUser(t);
        await authenticatedAs(t, owner).action(api.featureRequests.submit, ARGS);
        const { _id: requestId } = await onlyRequest(t);

        await expect(
            t.mutation(internal.featureRequests.setStatus, { requestId, status: "shipped" })
        ).resolves.toStrictEqual({ notified: true });
        await expect(
            t.mutation(internal.featureRequests.setStatus, { requestId, status: "shipped" })
        ).resolves.toStrictEqual({ notified: false });
        await t.finishAllScheduledFunctions(vi.runAllTimers);

        expect(sent.filter(({ subject }) => subject === "What you asked for is in Outlayr")).toStrictEqual([
            { subject: "What you asked for is in Outlayr", to: owner.email },
        ]);
    });

    it("sends nothing to someone who did not ask to be told", async () => {
        vi.useFakeTimers();
        const sent = sentEmails();
        const t = setup();
        const owner = await seedAuthUser(t);
        await authenticatedAs(t, owner).action(api.featureRequests.submit, { ...ARGS, notify: false });
        const { _id: requestId } = await onlyRequest(t);

        await expect(
            t.mutation(internal.featureRequests.setStatus, { requestId, status: "shipped" })
        ).resolves.toStrictEqual({ notified: false });
        await t.finishAllScheduledFunctions(vi.runAllTimers);

        expect(sent.filter(({ subject }) => subject === "What you asked for is in Outlayr")).toStrictEqual([]);
        const shipped = await onlyRequest(t);
        expect(shipped.status).toBe("shipped");
        expect(shipped).not.toHaveProperty("shippedNotifiedAt");
    });
});
