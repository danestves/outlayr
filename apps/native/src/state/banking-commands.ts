import { BANK_ANALYTICS_AT_MS } from "@outlayr/backend/confect/legal";
import { api } from "@outlayr/backend/convex/_generated/api";
import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import { Platform } from "react-native";

import type { BankInstitution, LinkedBankAccount } from "@/domain/linked-banks";
import { duringHandoff } from "@/lib/app-handoff";
import { cloudAction, cloudMutation } from "@/lib/convex";
import { openPlaidLink } from "@/lib/plaid-link";
import { posthog } from "@/lib/posthog";
import { collectBankAccounts } from "@/lib/stripe-link";

import { createCommand } from "./atom-command";

const linkBank = Effect.fn("Banking.linkBank")(function* linkBank(
    institution: BankInstitution["id"],
    repair: LinkedBankAccount["id"] | null,
    language: string
) {
    const request = {
        institution,
        language,
        platform: Platform.OS === "ios" ? ("ios" as const) : ("android" as const),
        repair,
    };
    const started = yield* cloudAction(api.banking.startLink, request);
    if (started.kind === "redirect") {
        return { kind: "failed" as const };
    }
    if (started.kind !== "sdk") {
        return started;
    }
    switch (started.provider) {
        case "binance": {
            // Binance links from the settings screen in a later build; the banking flow never starts one.
            return { kind: "failed" as const };
        }
        case "plaid": {
            const link = yield* duringHandoff(Effect.promise(() => openPlaidLink(started.clientSecret)));
            if (link.kind !== "collected") {
                return link;
            }
            return yield* cloudAction(api.banking.finishLink, {
                completion: link.publicToken,
                provider: started.provider,
                repair,
                sessionId: started.id,
            });
        }
        case "stripe": {
            const sheet = yield* collectBankAccounts(started.clientSecret);
            if (sheet.kind !== "collected") {
                return sheet;
            }
            return yield* cloudAction(api.banking.finishLink, {
                completion: null,
                provider: started.provider,
                repair,
                sessionId: sheet.sessionId,
            });
        }
        default: {
            // A new provider must be handled before it can reach the finish call.
            const unhandled: never = started.provider;
            return unhandled;
        }
    }
});

export type BankLinkOutcome = Effect.Success<ReturnType<typeof linkBank>>;

interface LinkResult {
    accounts: number;
    outcome: "linked" | "canceled" | "failed";
}

// A relink that leaves the account unfixed is a failure even when it linked another account on the way.
function linkResult(outcome: BankLinkOutcome, repair: LinkedBankAccount["id"] | null): LinkResult | null {
    switch (outcome.kind) {
        case "linked": {
            return outcome.repaired || (repair === null && outcome.added.length > 0)
                ? { accounts: outcome.added.length, outcome: "linked" }
                : { accounts: outcome.added.length, outcome: "failed" };
        }
        case "canceled": {
            return { accounts: 0, outcome: "canceled" };
        }
        case "plan":
        case "unavailable": {
            return null;
        }
        default: {
            return { accounts: 0, outcome: "failed" };
        }
    }
}

const trackLink = Effect.fn("Banking.trackLink")(function* trackLink(
    result: LinkResult | null,
    repair: LinkedBankAccount["id"] | null
) {
    if (result !== null && (yield* Clock.currentTimeMillis) >= BANK_ANALYTICS_AT_MS) {
        posthog?.capture("bank_link_finished", { ...result, relink: repair !== null });
    }
});

export const linkBankCommand = createCommand({
    execute: ({
        institution,
        language,
        repair,
    }: {
        institution: BankInstitution["id"];
        language: string;
        repair: LinkedBankAccount["id"] | null;
    }) =>
        linkBank(institution, repair, language).pipe(
            Effect.tap((outcome) => trackLink(linkResult(outcome, repair), repair)),
            Effect.tapError(() => trackLink({ accounts: 0, outcome: "failed" }, repair))
        ),
    label: "banking:link",
});

export const unlinkBankCommand = createCommand({
    execute: ({ id }: { id: LinkedBankAccount["id"] }) => cloudAction(api.banking.unlink, { id }),
    label: "banking:unlink",
});

export const setFilesIntoCommand = createCommand({
    execute: ({ accountId, id }: { accountId: string | null; id: LinkedBankAccount["id"] }) =>
        cloudMutation(api.banking.setFilesInto, { accountId, id }),
    label: "banking:setFilesInto",
});

export const confirmCardPaymentCommand = createCommand({
    execute: ({
        inflowAmount,
        inflowDate,
        inflowId,
        outflowAmount,
        outflowDate,
        outflowId,
    }: {
        inflowAmount: number;
        inflowDate: number;
        inflowId: string;
        outflowAmount: number;
        outflowDate: number;
        outflowId: string;
    }) =>
        cloudMutation(api.banking.confirmCardPayment, {
            inflowAmount,
            inflowDate,
            inflowId,
            outflowAmount,
            outflowDate,
            outflowId,
        }),
    label: "banking:confirmCardPayment",
});

export const dismissCardPaymentCommand = createCommand({
    execute: ({ inflowId, outflowId }: { inflowId: string; outflowId: string }) =>
        cloudMutation(api.banking.dismissCardPayment, { inflowId, outflowId }),
    label: "banking:dismissCardPayment",
});
