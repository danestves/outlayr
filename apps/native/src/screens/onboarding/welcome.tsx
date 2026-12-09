import * as Cause from "effect/Cause";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";

import { FirstRun } from "@/components/first-run";
import { useDatabase } from "@/contexts/local-data-context";
import { useGlobalCurrency } from "@/data/app-meta";
import { formatAmount } from "@/domain/money";
import { welcomeExampleAmount } from "@/domain/welcome-example";
import { useLanguage, useTranslation } from "@/i18n/context";
import { useAppImportSession } from "@/lib/app-import-session";
import { authClient } from "@/lib/auth-client";
import { useAuthSession } from "@/lib/auth-session";
import { useWhen } from "@/lib/lifecycle";
import { notifyFailure } from "@/lib/notify";
import { posthog } from "@/lib/posthog";
import { useHaptics } from "@/lib/use-haptics";
import { SILENT } from "@/state/atom-command";
import { finishAsExistingCommand } from "@/state/settings-flow-commands";
import { useAtomAction } from "@/state/use-atom-action";

import { ExistingAccountSheet } from "./existing-account-sheet";
import { QuietReceiptRow } from "./receipt-parts";
import { existingHeldForSignIn, holdExistingForSignIn } from "./scan-sign-in";

export function OnboardingWelcome() {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const { language } = useLanguage();
    const haptics = useHaptics();
    const currency = useGlobalCurrency(db);
    const example = welcomeExampleAmount(currency);
    const { pending } = useAppImportSession();
    const { gate } = useAuthSession();
    const [hop, setHop] = useState(0);
    const [signInOpen, setSignInOpen] = useState(false);
    const finishing = useRef(false);

    // A backup opened in Outlayr before the first run lands here, since the guard keeps the ledger's routes shut.
    useWhen(pending !== null, () => {
        holdExistingForSignIn(false);
        router.push("/onboarding/import/money-manager/open");
    });

    const finishAsExisting = useAtomAction(
        finishAsExistingCommand,
        {
            onFailure: (cause) => {
                console.error("Finishing as an existing account failed", Cause.squash(cause));
                finishing.current = false;
                notifyFailure({
                    body: t("onboarding.currency.saveFailed.body"),
                    title: t("onboarding.currency.saveFailed.title"),
                });
            },
        },
        SILENT
    );
    const finish = () => {
        if (finishing.current) {
            return;
        }
        finishing.current = true;
        finishAsExisting({
            code: currency,
            db,
            track: () => posthog?.capture("onboarding_currency_saved", { onboarding_path: "finish" }),
        });
    };

    const existingAccount = () => {
        if (authClient === null || gate === "signed-in") {
            finish();
            return;
        }
        setSignInOpen(true);
    };

    useWhen(gate === "signed-in" && existingHeldForSignIn(), () => {
        if (!existingHeldForSignIn()) {
            return;
        }
        holdExistingForSignIn(false);
        setSignInOpen(false);
        finish();
    });

    return (
        <>
            <FirstRun
                action={{
                    label: t("onboarding.welcome.start"),
                    onPress: () => {
                        // Only a sign-in begun here finishes as an existing account; any later one is the flow's own.
                        holdExistingForSignIn(false);
                        router.push("/onboarding/goal");
                    },
                }}
                body={t("onboarding.welcome.body")}
                coverLine={
                    example === null ? undefined : (
                        <QuietReceiptRow
                            label={t("onboarding.welcome.today")}
                            value={t("onboarding.welcome.left", {
                                amount: formatAmount(example, currency, false, language),
                            })}
                        />
                    )
                }
                layout="cover"
                links={[
                    {
                        label: t("appImport.welcome.switching"),
                        onPress: () => {
                            holdExistingForSignIn(false);
                            router.push("/onboarding/import");
                        },
                    },
                    { label: t("onboarding.currency.shortcut"), onPress: existingAccount },
                ]}
                ori={{
                    hop,
                    onPress: () => {
                        haptics("light");
                        setHop((count) => count + 1);
                    },
                    pose: "cover",
                    wave: true,
                }}
                title={t("onboarding.welcome.title")}
            />
            {authClient === null ? null : (
                <ExistingAccountSheet client={authClient} onOpenChange={setSignInOpen} open={signInOpen} />
            )}
        </>
    );
}
