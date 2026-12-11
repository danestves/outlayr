import { api } from "@outlayr/backend/convex/_generated/api";
import { useMirror } from "@outlayr/shared/lifecycle";
import { useQuery } from "@tanstack/react-query";
import { useLoaderData, useLocation, useNavigate } from "@tanstack/react-router";
import { useContext, useRef, useState, useSyncExternalStore } from "react";
import { useLocale } from "react-intlayer";

import { useLedgerDb } from "@/components/dashboard/accounts/flows";
import { useDateFormat } from "@/components/dashboard/home/format";
import { usePresetLabel } from "@/components/dashboard/settings/categories/preset-label";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { useLedgerCommitter } from "@/components/dashboard/shell/ledger-committer";
import { pushConfigQuery } from "@/lib/account-state";
import { categoryPush, seededCategories } from "@/lib/category-writes";
import { convexClient } from "@/lib/convex";
import { wallText } from "@/lib/entry-writes";
import { clockOf } from "@/lib/ledger";
import { LedgerSettingsContext, useDisplayFormat, writeSettings } from "@/lib/ledger-settings";
import {
    freshProgress,
    ONBOARDING_STEPS,
    onboardingDue,
    readProgress,
    screenOf,
    stepIndex,
    subscribeProgress,
    writeProgress,
} from "@/lib/onboarding";
import type { OnboardingProgress, OnboardingScreen } from "@/lib/onboarding";
import { currentPush, pushAccess, subscribePush } from "@/lib/web-push";

import { AutoLog } from "./auto-log";
import { StepMotionContext } from "./chrome";
import type { StepMotion } from "./chrome";
import { Currency } from "./currency";
import { Done } from "./done";
import { FirstEntry } from "./first-entry";
import { ImportSources, MoneyManagerSteps } from "./import";
import type { ReminderAnswer } from "./ledger-panel";
import { Rhythm } from "./rhythm";
import { Welcome } from "./welcome";

const DAY_LENGTH = 10;
const noProgress = () => undefined;
// Motion order only: `stepIndex` collapses the screens outside the numbered steps,
// so it cannot tell welcome from import.
const SCREEN_ORDER: readonly OnboardingScreen[] = ["welcome", "import", "money-manager", ...ONBOARDING_STEPS, "done"];
const orderOf = (screen: OnboardingScreen) => SCREEN_ORDER.indexOf(screen);

// The compiler bails on `?.` and `??` inside try, so the key defaults live here.
const pushKeys = (keys: PushSubscriptionJSON["keys"]) => ({ auth: keys?.auth ?? "", p256dh: keys?.p256dh ?? "" });

/** A typed address cannot skip ahead of the furthest screen reached, and a saved first entry is not asked for twice. */
function shownScreen(asked: OnboardingScreen | null, reached: OnboardingScreen, entered: boolean): OnboardingScreen {
    const screen = asked !== null && stepIndex(asked) <= stepIndex(reached) ? asked : reached;
    return screen === "first-entry" && entered ? "done" : screen;
}

export function Onboarding({ step }: { step: string | undefined }) {
    const navigate = useNavigate();
    const { profileId, userId } = useLoaderData({ from: "/_account/_app" });
    const db = useLedgerDb();
    const committer = useLedgerCommitter();
    const { ledger } = useDashboard();
    const settings = useContext(LedgerSettingsContext);
    const labelOf = usePresetLabel();
    const date = useDateFormat();
    const { clockTime } = useDisplayFormat();
    const { locale } = useLocale();
    const { data: push } = useQuery(pushConfigQuery);
    const stored = useSyncExternalStore(subscribeProgress, () => readProgress(userId), noProgress);
    const [begunAt] = useState(() => Date.now());
    const [picked, setPicked] = useState<string | null>(null);
    const [currencyFailed, setCurrencyFailed] = useState(false);
    const [direction, setDirection] = useState<StepMotion>("next");
    const lastStep = useRef<OnboardingScreen | null>(null);
    const backStep = useRef<OnboardingScreen | null>(null);
    const savingCurrency = useRef(false);
    const stillOnboarding = useLocation({ select: (location) => location.pathname.startsWith("/onboarding") });

    const progress = stored ?? freshProgress(begunAt);
    const currency = picked ?? settings.currency;
    const entered = ledger.books.transactions.some((row) => row.deletedAt === null);
    const screen = shownScreen(screenOf(step), progress.screen, entered);
    // Buttons, Back and Forward all change the screen, so the motion compares it with the last one rendered.
    const [rendered, setRendered] = useState(screen);
    if (rendered !== screen) {
        setRendered(screen);
        setDirection(orderOf(screen) >= orderOf(rendered) ? "next" : "prev");
    }
    const begun = date.day(wallText(progress.begunAt, ledger).slice(0, DAY_LENGTH));
    const reminderAnswer: ReminderAnswer = stepIndex(screen) > stepIndex("rhythm") ? progress.reminderMinute : "unset";

    const show = (next: OnboardingScreen, replace = false) =>
        navigate({ replace, search: (prev) => ({ ...prev, step: next }), to: "/onboarding" });
    const go = (next: OnboardingScreen, answers: Partial<OnboardingProgress> = {}, replace = false) => {
        lastStep.current = next;
        if (!replace) {
            backStep.current = screen;
        }
        const reached = stepIndex(next) > stepIndex(progress.screen) ? next : progress.screen;
        writeProgress(userId, { ...progress, ...answers, screen: reached });
        void show(next, replace);
    };
    // A step this flow pushed is one history step back; anything else is replaced, so Back never adds an entry.
    const goBack = (target: OnboardingScreen) => {
        if (backStep.current === target) {
            backStep.current = null;
            window.history.back();
            return;
        }
        go(target, {}, true);
    };
    // A reload carries the step in the address, so fill it in once the stored record is known. Replace, never push.
    // The app shell sends a flow that is not due to the dashboard, and a step written here would send it back.
    const due = stored !== undefined && profileId === null && onboardingDue(stored, ledger.books);
    useMirror([screen, step, due], () => {
        if (!due) {
            return;
        }
        const asked = screenOf(step);
        // The address already holds the step this flow just navigated to, even if the stored record lags a render.
        if (asked !== null && asked === lastStep.current) {
            return;
        }
        if (asked !== null && stepIndex(asked) <= stepIndex(screen)) {
            lastStep.current = asked;
            return;
        }
        lastStep.current = screen;
        void show(screen, true);
    });
    // The shell withholds a personal flow until progress is read; rendering it earlier would paint live money.
    if (stored === undefined) {
        return <div className="bg-app-bg min-h-dvh" />;
    }
    const finish = () => {
        writeProgress(userId, { ...progress, finished: true });
        void navigate({ replace: true, to: "/" });
    };

    const saveCurrency = () => {
        if (savingCurrency.current) {
            return;
        }
        savingCurrency.current = true;
        setCurrencyFailed(false);
        // Progress lands before the first ledger write, which alone makes the ledger look set up.
        writeProgress(userId, progress);
        const refused = () => {
            savingCurrency.current = false;
            if (!stillOnboarding) {
                return;
            }
            setCurrencyFailed(true);
            void show("currency", true);
        };
        const seeded =
            ledger.books.categories.length === 0
                ? committer.commit(seededCategories(labelOf, Date.now()).map((row) => categoryPush(row)))
                : Promise.resolve(true);
        void Promise.all([writeSettings(db, { currency, currencyChosen: "true" }), seeded])
            .then(([, saved]) => {
                if (!saved) {
                    refused();
                    return;
                }
                savingCurrency.current = false;
                go("rhythm");
            })
            .catch(refused);
    };

    const keepReminder = (reminderMinute: number | null) => {
        const latest = readProgress(userId);
        if (latest) {
            writeProgress(userId, { ...latest, reminderMinute });
        }
    };
    // Asked for from the click that leaves the last step: a browser only shows the prompt to a fresh gesture.
    const remind = async (minute: number) => {
        const publicKey = push?.publicKey;
        if (!publicKey) {
            keepReminder(null);
            return;
        }
        try {
            const subscription = await subscribePush(publicKey);
            if (subscription === null) {
                keepReminder(null);
                return;
            }
            const { auth, p256dh } = pushKeys(subscription.toJSON().keys);
            await convexClient().mutation(api.webPush.save, {
                auth,
                dailyMinute: minute,
                endpoint: subscription.endpoint,
                locale: String(locale),
                p256dh,
                timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            });
        } catch {
            keepReminder(null);
        }
    };
    // A reminder saved on an earlier pass keeps firing unless the server forgets it too.
    const stopReminding = async (previous: number | null) => {
        try {
            const subscription = await currentPush();
            if (subscription) {
                await convexClient().mutation(api.webPush.remove, { endpoint: subscription.endpoint });
            }
        } catch {
            keepReminder(previous);
        }
    };
    const askToRemind = (minute: number | null) => {
        if (minute !== null && pushAccess() !== "unsupported") {
            void remind(minute);
        }
    };
    const leaveEntry = () => {
        go("done");
        askToRemind(progress.reminderMinute);
    };

    const page = (() => {
        switch (screen) {
            case "welcome": {
                return <Welcome onContinue={() => go("currency")} onImport={() => go("import")} />;
            }
            case "import": {
                return <ImportSources onMoneyManager={() => go("money-manager")} onSkip={() => go("currency")} />;
            }
            case "money-manager": {
                return <MoneyManagerSteps onBack={() => goBack("import")} />;
            }
            case "currency": {
                return (
                    <Currency
                        code={currency}
                        failed={currencyFailed}
                        onContinue={saveCurrency}
                        onLeave={finish}
                        onPick={(code) => {
                            setPicked(code);
                            setCurrencyFailed(false);
                        }}
                    />
                );
            }
            case "rhythm": {
                return (
                    <Rhythm
                        currency={currency}
                        onAnswer={(reminderMinute) => {
                            go("auto-log", { reminderMinute, rhythmAnswered: true });
                            if (reminderMinute === null) {
                                void stopReminding(progress.reminderMinute);
                            } else if (entered) {
                                askToRemind(reminderMinute);
                            }
                        }}
                        onBack={() => goBack("currency")}
                        saved={progress.reminderMinute}
                    />
                );
            }
            case "auto-log": {
                return (
                    <AutoLog
                        currency={currency}
                        onBack={() => goBack("rhythm")}
                        onContinue={() => go(entered ? "done" : "first-entry")}
                        reminder={reminderAnswer}
                    />
                );
            }
            case "first-entry": {
                return <FirstEntry onLater={leaveEntry} onSaved={leaveEntry} reminder={reminderAnswer} />;
            }
            default: {
                return (
                    <Done
                        asksSource={entered}
                        begun={begun}
                        currency={currency}
                        onOpen={finish}
                        reminder={progress.reminderMinute === null ? null : clockTime(clockOf(progress.reminderMinute))}
                        reminderMinute={progress.reminderMinute}
                    />
                );
            }
        }
    })();

    return <StepMotionContext value={direction}>{page}</StepMotionContext>;
}
