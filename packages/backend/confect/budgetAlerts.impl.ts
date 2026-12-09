import { budgetStandings } from "@outlayr/money/ledger-view";
import { isoDay } from "@outlayr/money/ledger-zone";
import * as Clock from "effect/Clock";
import * as Console from "effect/Console";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";

import type { BudgetAlertTargetsDoc } from "./_generated/docs";
import refs from "./_generated/refs";
import { FunctionImpl, GroupImpl } from "./_generated/server";
import {
    DatabaseReader,
    DatabaseWriter,
    MutationCtx,
    MutationRunner,
    QueryRunner,
    Scheduler,
} from "./_generated/services";
import budgetAlertChecksTable from "./_generated/tables/budgetAlertChecks";
import budgetAlertMarksTable from "./_generated/tables/budgetAlertMarks";
import budgetAlertTargetsTable from "./_generated/tables/budgetAlertTargets";
import budgetsTable from "./_generated/tables/budgets";
import categoriesTable from "./_generated/tables/categories";
import mainBudgetTable from "./_generated/tables/mainBudget";
import transactionsTable from "./_generated/tables/transactions";
import transactionSplitsTable from "./_generated/tables/transactionSplits";
import type { BudgetAlert } from "./budgetAlerts.spec";
import spec from "./budgetAlerts.spec";
import { MAX_ID_LENGTH } from "./captureLookup.spec";
import { requireBillingId } from "./lib/auth";
import {
    alertLevelFor,
    budgetAlertReadFrom,
    budgetAlertRecipients,
    budgetAlertRequest,
    ledgerProfileId,
    nextMark,
    seedBudgetAlerts,
    TARGETS_PER_ACCOUNT,
} from "./lib/budgetAlerts";
import { DEVICE_TOKEN, isDeadToken, rejectionReason } from "./lib/capturePush";
import { apnsConfig } from "./lib/config";
import { dieAsConvexError } from "./lib/convexError";
import { outboundHttp } from "./lib/http";
import { refuseWhileDeleting } from "./lib/syncGuards";
import { ratesIn, setting, zoneOffset } from "./mcpLedger.impl";

// One stalled APNs call must not use up the action before the remaining phones are tried.
const APNS_TIMEOUT = Duration.seconds(10);

const nullOnMissing = { GetByIndexFailure: () => Effect.succeed(null) } as const;

const targetFor = Effect.fn("BudgetAlerts.targetFor")(function* targetFor(userId: string, deviceId: string) {
    const reader = yield* DatabaseReader;
    return yield* reader
        .table(budgetAlertTargetsTable)
        .get("by_user_and_device", userId, deviceId)
        .pipe(Effect.catchTags(nullOnMissing));
});

// A sign-out whose clear never reached us leaves the old account's row on this phone; the next account on it deletes
// that row, so one account's alerts never reach a phone another account signed in on.
const deleteOtherAccounts = Effect.fn("BudgetAlerts.deleteOtherAccounts")(function* deleteOtherAccounts(
    userId: string,
    rows: readonly BudgetAlertTargetsDoc[]
) {
    const writer = yield* DatabaseWriter;
    for (const row of rows) {
        if (row.userId !== userId) {
            yield* writer.table(budgetAlertTargetsTable).delete(row._id);
        }
    }
});

const setTarget = FunctionImpl.make(
    spec,
    "setTarget",
    Effect.fn("BudgetAlerts.setTarget")(
        function* setTarget({ deviceId, ...target }) {
            const ctx = yield* MutationCtx;
            const userId = yield* requireBillingId(ctx);
            if (!DEVICE_TOKEN.test(target.token) || deviceId.length > MAX_ID_LENGTH) {
                return false;
            }
            // The purge already ran, so a target set now would outlive the account.
            const deleting = yield* refuseWhileDeleting(userId).pipe(
                Effect.as(false),
                Effect.catchTags({ AccountDeleting: () => Effect.succeed(true) })
            );
            if (deleting) {
                return false;
            }
            const reader = yield* DatabaseReader;
            yield* deleteOtherAccounts(
                userId,
                yield* reader
                    .table(budgetAlertTargetsTable)
                    .index("by_token", (q) => q.eq("token", target.token))
                    .collect()
            );
            const existing = yield* targetFor(userId, deviceId);
            const writer = yield* DatabaseWriter;
            if (existing !== null) {
                yield* writer.table(budgetAlertTargetsTable).patch(existing._id, target);
                return true;
            }
            yield* writer.table(budgetAlertTargetsTable).insert({ ...target, deviceId, userId });
            // A budget's first check is silent, so it runs now rather than on the write that crosses a line.
            yield* seedBudgetAlerts(userId);
            return true;
        },
        Effect.catchTags({ Unauthenticated: dieAsConvexError }),
        Effect.orDie
    )
);

const clearTarget = FunctionImpl.make(
    spec,
    "clearTarget",
    Effect.fn("BudgetAlerts.clearTarget")(
        function* clearTarget({ deviceId }) {
            const ctx = yield* MutationCtx;
            const userId = yield* requireBillingId(ctx);
            const existing = yield* targetFor(userId, deviceId);
            if (existing !== null) {
                yield* (yield* DatabaseWriter).table(budgetAlertTargetsTable).delete(existing._id);
            }
            return null;
        },
        Effect.catchTags({ Unauthenticated: dieAsConvexError }),
        Effect.orDie
    )
);

const claimDevice = FunctionImpl.make(
    spec,
    "claimDevice",
    Effect.fn("BudgetAlerts.claimDevice")(
        function* claimDevice({ deviceId }) {
            const ctx = yield* MutationCtx;
            const userId = yield* requireBillingId(ctx);
            const reader = yield* DatabaseReader;
            yield* deleteOtherAccounts(
                userId,
                yield* reader
                    .table(budgetAlertTargetsTable)
                    .index("by_device", (q) => q.eq("deviceId", deviceId))
                    .collect()
            );
            return null;
        },
        Effect.catchTags({ Unauthenticated: dieAsConvexError }),
        Effect.orDie
    )
);

const targets = FunctionImpl.make(
    spec,
    "targets",
    Effect.fn("BudgetAlerts.targets")(function* targets({ ids }) {
        const reader = yield* DatabaseReader;
        const rows = yield* Effect.all(
            ids.map((id) =>
                reader
                    .table(budgetAlertTargetsTable)
                    .get(id)
                    .pipe(Effect.catchTags({ GetByIdFailure: () => Effect.succeed(null) }))
            ),
            { concurrency: "unbounded" }
        );
        return rows.filter((row) => row !== null);
    }, Effect.orDie)
);

const dropTarget = FunctionImpl.make(
    spec,
    "dropTarget",
    Effect.fn("BudgetAlerts.dropTarget")(function* dropTarget({ id, token }) {
        const reader = yield* DatabaseReader;
        const row = yield* reader
            .table(budgetAlertTargetsTable)
            .get(id)
            .pipe(Effect.catchTags({ GetByIdFailure: () => Effect.succeed(null) }));
        if (row?.token === token) {
            yield* (yield* DatabaseWriter).table(budgetAlertTargetsTable).delete(row._id);
        }
        return null;
    }, Effect.orDie)
);

const check = FunctionImpl.make(
    spec,
    "check",
    Effect.fn("BudgetAlerts.check")(function* check({ ledgerKey }) {
        const reader = yield* DatabaseReader;
        const writer = yield* DatabaseWriter;
        const now = yield* Clock.currentTimeMillis;
        const offsetAt = yield* zoneOffset(ledgerKey, now);
        const currency = (yield* setting(ledgerKey, "currency")) ?? "USD";
        const [budgets, mainBudget, categories, marks, checks] = yield* Effect.all(
            [
                reader
                    .table(budgetsTable)
                    .index("by_user_and_seq", (q) => q.eq("userId", ledgerKey))
                    .collect(),
                reader
                    .table(mainBudgetTable)
                    .index("by_user_and_seq", (q) => q.eq("userId", ledgerKey))
                    .collect(),
                reader
                    .table(categoriesTable)
                    .index("by_user_and_seq", (q) => q.eq("userId", ledgerKey))
                    .collect(),
                reader
                    .table(budgetAlertMarksTable)
                    .index("by_ledger_and_budget", (q) => q.eq("ledgerKey", ledgerKey))
                    .collect(),
                reader
                    .table(budgetAlertChecksTable)
                    .index("by_ledger", (q) => q.eq("ledgerKey", ledgerKey))
                    .collect(),
            ],
            { concurrency: "unbounded" }
        );
        const main = mainBudget.find((row) => row.deletedAt === null) ?? null;
        const from = budgetAlertReadFrom(budgets, main, offsetAt, now);
        const [rates, transactions, transactionSplits] = yield* Effect.all(
            [
                ratesIn(currency),
                from === null
                    ? Effect.succeed([])
                    : reader
                          .table(transactionsTable)
                          .index("by_user_and_deletedAt_and_date", (q) =>
                              q.eq("userId", ledgerKey).eq("deletedAt", null).gte("date", from).lte("date", now)
                          )
                          .collect(),
                from === null
                    ? Effect.succeed([])
                    : reader
                          .table(transactionSplitsTable)
                          .index("by_user_and_seq", (q) => q.eq("userId", ledgerKey))
                          .collect(),
            ],
            { concurrency: "unbounded" }
        );
        const standings = budgetStandings(
            { budgets, categories, mainBudget, transactionSplits, transactions },
            currency,
            rates,
            { now, offsetAt }
        );
        // A budget has one mark; a duplicate can only come from two checks racing, so the spare goes.
        const marksByBudget = new Map<string, (typeof marks)[number]>();
        for (const mark of marks) {
            if (marksByBudget.has(mark.budgetId)) {
                yield* writer.table(budgetAlertMarksTable).delete(mark._id);
            } else {
                marksByBudget.set(mark.budgetId, mark);
            }
        }
        const today = isoDay(now, offsetAt(now));
        const profile = ledgerProfileId(ledgerKey);
        const alerts: (typeof BudgetAlert.Type)[] = [];
        const liveIds = new Set<string>();
        for (const standing of standings) {
            liveIds.add(standing.id);
            // Only rollover debt may zero a limit; a budget set to nothing has no line to cross.
            if (standing.limit <= 0) {
                continue;
            }
            const existing = marksByBudget.get(standing.id) ?? null;
            const { alert, mark } = nextMark(existing, {
                level: alertLevelFor(standing.spent, standing.effectiveLimit, currency),
                windowFrom: standing.from,
            });
            if (existing === null) {
                yield* writer.table(budgetAlertMarksTable).insert({ budgetId: standing.id, ledgerKey, ...mark });
            } else if (existing.level !== mark.level || existing.windowFrom !== mark.windowFrom) {
                yield* writer.table(budgetAlertMarksTable).patch(existing._id, mark);
            }
            if (alert !== null) {
                const pushed = {
                    budgetId: standing.id,
                    currency,
                    effectiveLimit: standing.effectiveLimit,
                    kind: standing.kind,
                    level: alert,
                    name: standing.name,
                    spent: standing.spent,
                    to: standing.to,
                    today,
                };
                alerts.push(profile === undefined ? pushed : { ...pushed, profile });
            }
        }
        // A budget that is gone cannot carry its mark into a restored one.
        yield* Effect.all(
            [...marksByBudget.values()]
                .filter((mark) => !liveIds.has(mark.budgetId))
                .map((mark) => writer.table(budgetAlertMarksTable).delete(mark._id)),
            { concurrency: "unbounded", discard: true }
        );
        if (alerts.length > 0) {
            const recipients = yield* budgetAlertRecipients(ledgerKey);
            const recipientsTargets = yield* Effect.all(
                recipients.map((userId) =>
                    reader
                        .table(budgetAlertTargetsTable)
                        .index("by_user_and_device", (q) => q.eq("userId", userId))
                        .take(TARGETS_PER_ACCOUNT)
                ),
                { concurrency: "unbounded" }
            );
            const targetIds = recipientsTargets.flat().map((row) => row._id);
            if (targetIds.length > 0) {
                yield* (yield* Scheduler).runAfter(Duration.zero, refs.internal.budgetAlerts.deliver, {
                    alerts,
                    targetIds,
                });
            }
        }
        yield* Effect.all(
            checks.map((row) => writer.table(budgetAlertChecksTable).delete(row._id)),
            { concurrency: "unbounded", discard: true }
        );
        return null;
    }, Effect.orDie)
);

const deliver = FunctionImpl.make(
    spec,
    "deliver",
    Effect.fn("BudgetAlerts.deliver")(
        function* deliver({ alerts, targetIds }) {
            const credentials = yield* apnsConfig;
            if (alerts.length === 0 || targetIds.length === 0 || Option.isNone(credentials)) {
                return null;
            }
            const { runQuery } = yield* QueryRunner;
            const rows = yield* runQuery(refs.internal.budgetAlerts.targets, { ids: targetIds });
            const nowSeconds = Math.floor((yield* Clock.currentTimeMillis) / 1000);
            const privateKey = Redacted.value(credentials.value.privateKey);
            for (const target of rows) {
                for (const alert of alerts) {
                    const sent = yield* Effect.gen(function* sent() {
                        const { init, url } = yield* Effect.tryPromise(() =>
                            budgetAlertRequest({ ...credentials.value, privateKey }, target, alert, nowSeconds)
                        );
                        const response = yield* HttpClient.execute(
                            HttpClientRequest.post(url).pipe(
                                HttpClientRequest.setHeaders(init.headers),
                                HttpClientRequest.bodyText(init.body, "application/json")
                            )
                        );
                        return {
                            reason: response.status === 200 ? undefined : rejectionReason(yield* response.text),
                            status: response.status,
                        };
                    }).pipe(
                        Effect.timeout(APNS_TIMEOUT),
                        Effect.provide(outboundHttp),
                        Effect.catchCause((cause) =>
                            Console.warn("[budget] push not sent", cause).pipe(Effect.as(null))
                        )
                    );
                    if (sent === null) {
                        continue;
                    }
                    if (isDeadToken(sent.status, sent.reason)) {
                        const { runMutation } = yield* MutationRunner;
                        yield* runMutation(refs.internal.budgetAlerts.dropTarget, {
                            id: target._id,
                            token: target.token,
                        });
                        break;
                    }
                    if (sent.status !== 200) {
                        yield* Console.warn(`[budget] push refused: ${sent.status} ${sent.reason ?? ""}`);
                    }
                }
            }
            return null;
        },
        Effect.catchCause((cause) => Console.warn("[budget] delivery skipped", cause).pipe(Effect.as(null)))
    )
);

export default GroupImpl.make(spec).pipe(
    Layer.provide(setTarget),
    Layer.provide(clearTarget),
    Layer.provide(claimDevice),
    Layer.provide(targets),
    Layer.provide(dropTarget),
    Layer.provide(check),
    Layer.provide(deliver),
    GroupImpl.finalize
);
