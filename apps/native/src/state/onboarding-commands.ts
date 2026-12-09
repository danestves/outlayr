import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import { accountsRepo } from "@/data/accounts-core";
import { Meta } from "@/data/app-meta-core";
import { budgetsRepo } from "@/data/budgets-core";
import { clearReminderChosen, finishFirstRun, markReminderChosen, releaseAccountOffer } from "@/data/onboarding-core";
import { setCurrency } from "@/data/settings-core";
import type { Database } from "@/db/client";
import type { MoneyGoal } from "@/domain/money-goal";
import type { AccountPick } from "@/domain/onboarding-accounts";
import { armChosenReminder, askForReminder, settleChosenReminder } from "@/lib/chosen-reminder";
import { fetchMerchantImage } from "@/lib/logo-fetch";
import { trackOnboarding } from "@/lib/onboarding-events";
import { persistLogo } from "@/lib/persist-logo";
import { posthog } from "@/lib/posthog";
import { appRuntime } from "@/lib/runtime";

import { createRuntimeCommand } from "./atom-command";
import { commitEntry } from "./entry-commit";
import type { EntryDraft } from "./entry-commit";

const recordFirstEntrySaved = Effect.fn("Onboarding.recordFirstEntrySaved")(function* recordFirstEntrySaved(
    db: Database,
    method: "manual" | "scan",
    source: "onboarding" | "form"
) {
    const now = yield* DateTime.nowAsDate;
    yield* Effect.all([
        Meta.set(db, "secondEntryNudgeSavedAt", now.getTime()),
        Meta.set(db, "secondEntryNudgeArmedAt", 0),
    ]).pipe(Effect.catchCause((cause) => Effect.logError("Marking the second-entry nudge failed", cause)));
    if (source === "onboarding") {
        posthog?.capture("onboarding_first_entry", { outcome: "saved", method });
    }
});

export const saveFirstEntryCommand = createRuntimeCommand(appRuntime, {
    execute: Effect.fn("Onboarding.saveFirstEntry")(function* saveFirstEntry(input: {
        db: Database;
        draft: Omit<EntryDraft, "date">;
        source: "onboarding" | "form";
    }) {
        const now = yield* DateTime.nowAsDate;
        const outcome = yield* commitEntry({
            db: input.db,
            draft: { ...input.draft, date: now },
            source: input.source,
        });
        if (outcome.kind === "failed") {
            return false;
        }
        yield* recordFirstEntrySaved(input.db, "manual", input.source);
        return true;
    }),
    label: "onboarding:save-first-entry",
});

export const saveScanFirstEntryCommand = createRuntimeCommand(appRuntime, {
    execute: (db: Database) => recordFirstEntrySaved(db, "scan", "onboarding"),
    label: "onboarding:save-scan-entry",
});

export const awaitReminderPromptCommand = createRuntimeCommand(appRuntime, {
    execute: (db: Database) => armChosenReminder(db),
    label: "onboarding:await-reminder-prompt",
});

export const releaseAccountOfferCommand = createRuntimeCommand(appRuntime, {
    execute: (db: Database) => releaseAccountOffer(db),
    label: "onboarding:release-account-offer",
});

// A slow logo must not hold the step: the account is worth more than its picture.
const LOGO_WAIT = "4 seconds";

const pickLogo = Effect.fn("Onboarding.pickLogo")(function* pickLogo(domain: string) {
    const outcome = yield* fetchMerchantImage({ domain, name: domain });
    return outcome.kind === "logo" ? yield* persistLogo(outcome.bytes, domain) : null;
});

const pickLogoInTime = (domain: string) =>
    pickLogo(domain).pipe(
        Effect.timeoutOption(LOGO_WAIT),
        Effect.map(Option.getOrNull),
        Effect.orElseSucceed(() => null)
    );

const createPicks = Effect.fn("Onboarding.createPicks")(function* createPicks(
    db: Database,
    picks: readonly AccountPick[]
) {
    const logos = yield* Effect.all(
        picks.map((pick) => (pick.domain === null ? Effect.succeed(null) : pickLogoInTime(pick.domain))),
        { concurrency: "unbounded" }
    );
    // One at a time: each new account takes the next sort position.
    for (const [index, pick] of picks.entries()) {
        yield* accountsRepo.create(db, { currency: pick.currency, kind: "asset", name: pick.label, ...logos[index] });
    }
});

export const saveOnboardingMoneyCommand = createRuntimeCommand(appRuntime, {
    execute: Effect.fn("Onboarding.saveMoney")(function* saveMoney(input: {
        code: string;
        db: Database;
        now: readonly AccountPick[];
        waiting: readonly AccountPick[];
    }) {
        yield* setCurrency(input.db, input.code);
        yield* createPicks(input.db, input.now);
        yield* Meta.set(input.db, "onboardingWaitingAccounts", input.waiting);
        yield* Effect.sync(() => {
            posthog?.capture("onboarding_currency_saved", { onboarding_path: "continue" });
            posthog?.capture("onboarding_accounts", {
                created: input.now.length,
                currencies: new Set([...input.now, ...input.waiting].map((pick) => pick.currency)).size,
                waiting: input.waiting.length,
            });
        });
    }),
    label: "onboarding:save-money",
});

export const saveOnboardingPlanCommand = createRuntimeCommand(appRuntime, {
    execute: Effect.fn("Onboarding.savePlan")(function* savePlan(input: {
        budget: { amount: number; type: number } | null;
        db: Database;
        reminder: number | null;
    }) {
        if (input.reminder === null) {
            yield* clearReminderChosen(input.db);
        } else {
            yield* Effect.all(
                [Meta.set(input.db, "notificationOption", input.reminder), markReminderChosen(input.db)],
                { concurrency: "unbounded" }
            );
            yield* settleChosenReminder(input.db);
        }
        if (input.budget !== null) {
            yield* budgetsRepo.createMainBudget(input.db, input.budget);
            yield* Effect.sync(() => trackOnboarding("onboarding_budget", { outcome: "kept" }));
        }
    }),
    label: "onboarding:save-plan",
});

export const askForReminderCommand = createRuntimeCommand(appRuntime, {
    execute: () => askForReminder(),
    label: "onboarding:ask-for-reminder",
});

export const setMoneyGoalCommand = createRuntimeCommand(appRuntime, {
    execute: Effect.fn("Onboarding.setMoneyGoal")(function* setMoneyGoal(input: {
        db: Database;
        goal: MoneyGoal;
        source: "onboarding" | "settings";
    }) {
        yield* Meta.set(input.db, "moneyGoal", input.goal);
        yield* Effect.sync(() => {
            if (input.source === "onboarding") {
                trackOnboarding("onboarding_goal_chosen", { goal: input.goal });
            }
        });
    }),
    label: "onboarding:set-money-goal",
});

// Pro is already bought: a failed account write must not keep them in onboarding.
const claimWaitingAccounts = Effect.fn("Onboarding.claimWaitingAccounts")(function* claimWaitingAccounts(db: Database) {
    yield* Meta.get(db, "onboardingWaitingAccounts").pipe(
        Effect.flatMap((waiting) => createPicks(db, waiting)),
        Effect.tap(() => Meta.set(db, "onboardingWaitingAccounts", [])),
        Effect.catchCause((cause) => Effect.logError("Creating the waiting accounts failed", cause))
    );
});

export const finishOnboardingOfferCommand = createRuntimeCommand(appRuntime, {
    execute: Effect.fn("Onboarding.finishOffer")(function* finishOffer(input: { db: Database; purchased: boolean }) {
        if (input.purchased) {
            yield* claimWaitingAccounts(input.db);
        }
        yield* finishFirstRun(input.db);
    }),
    label: "onboarding:finish-offer",
});

/** The bank step's "Files into" picker needs the accounts picked earlier to exist before onboarding ends. */
export const claimOnboardingAccountsCommand = createRuntimeCommand(appRuntime, {
    execute: (db: Database) => claimWaitingAccounts(db),
    label: "onboarding:claim-accounts",
});
