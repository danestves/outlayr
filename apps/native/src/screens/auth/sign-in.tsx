import { currencyDisplayFor } from "@outlayr/money/currency";
import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import { router } from "expo-router";
import { ScrollView, View } from "react-native";

import { ProviderSignInButtons } from "@/components/account/provider-sign-in-buttons";
import { FirstRun } from "@/components/first-run";
import { Text } from "@/components/text";
import { useAppSettings } from "@/contexts/display-settings-context";
import { useDatabase } from "@/contexts/local-data-context";
import { useGlobalCurrency } from "@/data/app-meta";
import { useReminderChosen } from "@/data/onboarding";
import { deferAccount } from "@/data/onboarding-core";
import { useNow } from "@/data/use-now";
import { flyleafDate } from "@/domain/flyleaf";
import { clampTimeOfDay, formatTimeOfDay, reminderTime } from "@/domain/reminder";
import { useLanguage, useTranslation } from "@/i18n/context";
import { openInAppBrowser } from "@/lib/app-handoff";
import { authClient } from "@/lib/auth-client";
import { legalUrl } from "@/lib/legal-url";
import { useProviderSignIn } from "@/lib/use-provider-sign-in";
import { useWideScreen } from "@/navigation/screen-frame";
import { SILENT } from "@/state/atom-command";
import { deferAccountCommand } from "@/state/lifecycle-commands";
import { useAtomAction } from "@/state/use-atom-action";

type AuthClient = NonNullable<typeof authClient>;

const PLACEHOLDER = /\{\w+\}/;

export function SignIn() {
    if (authClient === null) {
        return null;
    }
    return <SignInContent client={authClient} />;
}

/** Splits rather than interpolates: `t` leaves `{braces}` alone when no params are passed. */
function FlyleafLine({ template, value }: { template: string; value: string }) {
    const [before, after] = template.split(PLACEHOLDER);
    // "Bs." plus the template's own full stop would print "Bs..", so the value's period absorbs the sentence's.
    const tail = value.endsWith(".") && after?.startsWith(".") ? after.slice(1) : after;
    return (
        <View className="border-fr-rule border-b py-3">
            <Text className="text-body text-fr-ink">
                {before}
                <Text className="font-mono-medium text-body text-fr-ink tabular-nums">{value}</Text>
                {tail}
            </Text>
        </View>
    );
}

function Flyleaf() {
    const nowMs = useNow();
    const db = useDatabase();
    const t = useTranslation();
    const { language } = useLanguage();
    const currency = useGlobalCurrency(db);
    const reminderChosen = useReminderChosen(db);
    const { state: settings } = useAppSettings();
    const option = settings.get("notificationOption");
    const hour = settings.get("notificationHour");
    const minute = settings.get("notificationMinute");
    const time = reminderTime(option, clampTimeOfDay(hour, minute));

    return (
        <View className="border-fr-rule border-t">
            <FlyleafLine template={t("auth.signIn.begun")} value={flyleafDate(new Date(nowMs), language)} />
            <FlyleafLine
                template={t("auth.signIn.kept")}
                value={`${currency} ${currencyDisplayFor(currency).symbol}`}
            />
            {reminderChosen ? <FlyleafLine template={t("auth.signIn.written")} value={formatTimeOfDay(time)} /> : null}
        </View>
    );
}

function Agreement() {
    const t = useTranslation();
    const { language } = useLanguage();
    const [lead, middle, tail] = t("auth.signIn.agreement").split(PLACEHOLDER);
    return (
        <>
            {lead}
            <Text
                accessibilityRole="link"
                className="text-fr-ink underline"
                onPress={() => openInAppBrowser(legalUrl("terms", language))}
            >
                {t("settings.row.terms")}
            </Text>
            {middle}
            <Text
                accessibilityRole="link"
                className="text-fr-ink underline"
                onPress={() => openInAppBrowser(legalUrl("privacy", language))}
            >
                {t("settings.row.privacy")}
            </Text>
            {tail}
        </>
    );
}

function SignInContent({ client }: { client: AuthClient }) {
    const wide = useWideScreen();
    const db = useDatabase();
    const t = useTranslation();
    const deferOffer = useAtomAction(
        deferAccountCommand,
        { onFailure: (cause) => console.error("Deferring the account offer failed", Cause.squash(cause)) },
        SILENT
    );
    const { busy, error, start } = useProviderSignIn(client, {
        onAppleFailure: () => deferAccount(db).pipe(Effect.andThen(Effect.sync(() => router.replace("/")))),
    });

    return (
        <FirstRun
            body={t("auth.signIn.body")}
            error={error ?? null}
            footnote={
                <>
                    {t("auth.signIn.offline")}
                    {"\n"}
                    <Agreement />
                </>
            }
            layout="stage"
            ori={{ pose: "proud" }}
            skip={{
                label: t("auth.signIn.notNow"),
                onPress: () => deferOffer(db),
            }}
            title={t("auth.signIn.title")}
        >
            <ScrollView
                alwaysBounceVertical={false}
                className="flex-1"
                contentContainerClassName="grow justify-between gap-6"
            >
                <View className={wide ? "my-auto" : undefined}>
                    <Flyleaf />
                </View>
                <ProviderSignInButtons busy={busy} emailRoute="/auth/email" start={start} />
            </ScrollView>
        </FirstRun>
    );
}
