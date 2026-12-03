import { BankingProviderName, BankTransactionStatus } from "@outlayr/banking/provider";
import type { BankingClient, BankingError, BankingProvider, BankTransaction } from "@outlayr/banking/provider";
import { bankingProviders } from "@outlayr/banking/registry";
import { decimalsFor } from "@outlayr/money/currency";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import { internal } from "../convex/_generated/api";
import type { ActionCtx } from "../convex/_generated/server";
import { outboundHttp } from "./lib/http";

export const BANK_DEVICE_ID = "bank";

// The registry may not carry a provider the contract names yet, so a missing one reads as unconfigured.
const providers: Partial<Record<BankingProviderName, BankingProvider>> = bankingProviders;

export const BankEntry = Schema.Struct({
    amount: Schema.Number,
    currency: Schema.String,
    date: Schema.Number,
    income: Schema.Boolean,
    // Stable for the life of the transaction, so a later pull updates the same ledger row.
    key: Schema.String,
    note: Schema.String,
    // When the bank posted it, in ms; absent while it is still pending.
    postedAt: Schema.optional(Schema.Number),
    status: BankTransactionStatus,
});
export type BankEntry = typeof BankEntry.Type;

export const toBankEntry = (provider: BankingProviderName, tx: BankTransaction): BankEntry | null => {
    // A void must reach the ledger even at zero so it can delete the entry.
    if (tx.amountMinor === 0 && tx.status !== "void") {
        return null;
    }
    const base = {
        amount: Math.abs(tx.amountMinor) / 10 ** decimalsFor(tx.currency),
        currency: tx.currency,
        date: tx.transactedAt,
        income: tx.amountMinor > 0,
        key: `bank:${provider}:${tx.id}`,
        note: tx.description,
        status: tx.status,
    };
    if (tx.postedAt === undefined) {
        return base;
    }
    return { ...base, postedAt: tx.postedAt };
};

export const configuredClients = Effect.fn("Banking.configuredClients")(function* configuredClients() {
    const clients: { readonly client: BankingClient; readonly name: BankingProviderName }[] = [];
    for (const name of BankingProviderName.literals) {
        const provider = providers[name];
        if (provider === undefined) {
            continue;
        }
        const client = yield* provider.connect.pipe(Effect.orDie);
        if (Option.isSome(client)) {
            clients.push({ client: client.value, name });
        }
    }
    return clients;
});

export interface BankHolder {
    readonly holder: string;
    readonly provider: BankingProviderName;
}

export interface BankAccountConnection {
    readonly accountId: string;
    readonly connection: string | null;
    readonly grant: string | null;
    readonly provider: BankingProviderName;
}

export const isAlreadyDisconnected = (error: { readonly reason: string; readonly status?: number }) =>
    error.reason === "disconnected" || (error.reason === "rejected" && error.status === 404);

// Stored ids cover customers the provider's search lags behind; a provider we cannot reach must fail the deletion.
export const forgetBankUser = Effect.fn("Banking.forgetBankUser")(function* forgetBankUser(
    userId: string,
    holders: readonly BankHolder[],
    accounts: readonly BankAccountConnection[]
) {
    const clients = yield* configuredClients();
    for (const name of BankingProviderName.literals) {
        const client = clients.find((configured) => configured.name === name)?.client;
        const stored = holders.filter((row) => row.provider === name).map(({ holder }) => holder);
        if (client === undefined) {
            if (stored.length > 0) {
                return yield* Effect.die(
                    new Error(`[banking] cannot forget ${name} holders: provider is not configured`)
                );
            }
            continue;
        }
        // Where the provider ends a whole sign-in, one call covers every account of it.
        const ended = new Set<string>();
        for (const account of accounts) {
            if (account.provider !== name) {
                continue;
            }
            const key = account.connection ?? account.accountId;
            if (ended.has(key)) {
                continue;
            }
            ended.add(key);
            yield* client.disconnect({ grant: account.grant, id: account.accountId }).pipe(
                Effect.catchIf(
                    (error: BankingError) => isAlreadyDisconnected(error),
                    () => Effect.void
                )
            );
        }
        yield* client.forgetUser(userId, stored);
    }
});

type ReceiveCtx = Pick<ActionCtx, "runMutation">;

const reply = (status: number, body: { readonly error: string } | { readonly received: boolean }) =>
    Response.json(body, { status });

export const receiveBankEvent = Effect.fn("Banking.receiveBankEvent")(function* receiveBankEvent(
    ctx: ReceiveCtx,
    request: Request,
    provider: BankingProviderName
) {
    const configured = providers[provider];
    if (configured === undefined) {
        return reply(404, { error: "unavailable" });
    }
    const client = yield* configured.connect.pipe(Effect.orDie);
    if (Option.isNone(client)) {
        return reply(404, { error: "unavailable" });
    }
    const body = yield* Effect.promise(() => request.text());
    const outcome = yield* client.value.readWebhook(body, request.headers).pipe(
        Effect.map((event) =>
            Option.match(event, {
                onNone: () => ({ kind: "ignored" as const }),
                onSome: (signal) => ({ kind: "event" as const, signal }),
            })
        ),
        Effect.catchTags({
            BankingError: (error) =>
                error.reason === "unverified"
                    ? Effect.succeed({ kind: "unverified" as const })
                    : Console.warn("[banking] webhook failed", error).pipe(Effect.as({ kind: "failed" as const })),
        }),
        Effect.provide(outboundHttp)
    );
    if (outcome.kind === "unverified") {
        return reply(400, { error: "unverified" });
    }
    if (outcome.kind === "failed") {
        return reply(500, { error: "provider" });
    }
    if (outcome.kind === "event") {
        const { signal } = outcome;
        const target = "accountId" in signal ? { accountId: signal.accountId } : { connection: signal.connection };
        yield* Effect.promise(() =>
            ctx.runMutation(internal.banking.onEvent, { ...target, kind: signal.kind, provider })
        );
    }
    return reply(200, { received: outcome.kind === "event" });
});
