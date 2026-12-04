import { RegistryContext } from "@effect/atom-react/RegistryContext";
import type { BottomSheetModal } from "@expo/ui/community/bottom-sheet";
import { isPerson, toAccountKind } from "@outlayr/money/account-kind";
import type { AccountKind } from "@outlayr/money/account-kind";
import { isInstallmentAppAccount } from "@outlayr/money/institution-map";
import { useForm, useSelector } from "@tanstack/react-form";
import * as Cause from "effect/Cause";
import { useRouter } from "expo-router";
import { use, useRef, useState } from "react";
import { Alert, Keyboard } from "react-native";

import { holdAfterSuccess, pressSubmit } from "@/components/form/submit-guard";
import { useAppSettings } from "@/contexts/display-settings-context";
import {
    useIdentityDraft,
    useIdentityDraftScope,
    useIdentityFlyUp,
    useIdentitySeed,
} from "@/contexts/identity-draft-context";
import { useDatabase } from "@/contexts/local-data-context";
import { useAccountBalance } from "@/data/accounts";
import { getAccountById } from "@/data/accounts-core";
import type { Account } from "@/data/accounts-core";
import { useGlobalCurrency } from "@/data/app-meta";
import { useDeferredDelete } from "@/data/use-deferred-delete";
import { formatFeeRate } from "@/domain/card-fee";
import { interestRateText, readInterestRate } from "@/domain/interest-rate";
import { formatAmount, minorUnitsFor, roundToMinorUnits } from "@/domain/money";
import { numberToNumpad, numpadToNumber } from "@/domain/numpad";
import { FREE_ACCOUNTS } from "@/domain/pro-limits";
import { useAccountIdentity } from "@/hooks/use-account-identity";
import { useLocaleTag } from "@/hooks/use-locale-tag";
import { useAccountSaveCapped, useCurrencyBlocked, useFreeAccountsUsed, useOpenPaywall } from "@/hooks/use-pro-gate";
import { useRegionCode } from "@/hooks/use-region-code";
import { useLanguage, useTranslation } from "@/i18n/context";
import { posthog } from "@/lib/posthog";
import { useHaptics } from "@/lib/use-haptics";
import { personDeleteNotice } from "@/screens/debts/debts-wording";
import { saveAccountCommand, setAccountArchivedCommand } from "@/state/accounts-commands";
import { runAtomCommand, SILENT } from "@/state/atom-command";
import { askForInstallmentReminders, rearmInstallmentReminders } from "@/state/surfaces-commands";
import { useAtomAction } from "@/state/use-atom-action";
import { useColors } from "@/theme/use-colors";

import { accountIdentityLookup, accountIdentitySeed, draftHasIdentity, logoMayReplaceIdentity } from "./identity-seed";
import { useYieldRatePrompt } from "./yield-rate-prompt";

export type AccountEditorProps = { mode: "create"; liability?: boolean } | { mode: "edit"; id: string };

export interface CardFields {
    dayLabel: (day: number) => string;
    limitLabel: string;
    limitValue: string | null;
    notSetLabel: string;
    onLimitPress: () => void;
    onPaymentDayChange: (day: number | null) => void;
    onStatementDayChange: (day: number | null) => void;
    paymentDay: number | null;
    paymentDayLabel: string;
    statementDay: number | null;
    statementDayLabel: string;
}

export interface AccountFields {
    balanceEditA11y: string;
    balanceLabel: string;
    balanceSignA11y: string;
    /** Already formatted for the active language and currency, without its sign. */
    balanceValue: string;
    card: CardFields | null;
    currencyCode: string;
    currencyLabel: string;
    kindLabel: string;
    liability: boolean;
    nameLabel: string;
    namePlaceholder: string;
    negative: boolean;
    onBalancePress: () => void;
    onCurrencyPress: () => void;
    onNameChange: (name: string) => void;
    onSubmitName: () => void;
    /** Omitted for a person, which hides the row. */
    onToggleLiability?: (next: boolean) => void;
    onToggleSign: () => void;
    /** Only an asset carries a fixed yield; a liability and a person hide the rows. */
    yieldFields: YieldFields | null;
}

export interface YieldFields {
    interestLabel: string;
    interestValue: string | null;
    maturityDate: Date | null;
    maturityLabel: string;
    notSetLabel: string;
    onInterestPress: () => void;
    onMaturityChange: (date: Date) => void;
    onMaturityClear: () => void;
}

type IdentitySource = "initial" | "suggested" | "user";

function formKind(person: boolean, liability: boolean): AccountKind {
    if (person) {
        return "person";
    }
    return liability ? "liability" : "asset";
}

export function useAccountForm(props: AccountEditorProps) {
    const { mode } = props;
    const db = useDatabase();
    const registry = use(RegistryContext);
    const editId = props.mode === "edit" ? props.id : null;
    const router = useRouter();
    const openPaywall = useOpenPaywall();
    const currencyBlocked = useCurrencyBlocked(editId);
    const accountCapped = useAccountSaveCapped();
    const freeUsed = useFreeAccountsUsed();
    const t = useTranslation();
    const { language } = useLanguage();
    const colors = useColors();
    const haptics = useHaptics();
    const globalCurrency = useGlobalCurrency(db);
    const settings = useAppSettings().state;
    const locale = useLocaleTag();
    const regionCode = useRegionCode();
    const { requestDelete } = useDeferredDelete("account");

    useIdentityDraftScope();
    const { draft, setDraft } = useIdentityDraft();
    const { pickerOpen, setPickerOpen, floatProgress } = useIdentityFlyUp();

    // Lazy `useState`, not `useMemo`: a re-read would re-fire the draft effects below and clobber a picked logo.
    const [loaded] = useState<Account | null>(() =>
        mode === "edit" && editId != null ? getAccountById(db, editId) : null
    );

    const [failure, setFailure] = useState<string | null>(null);

    const currencySheetRef = useRef<BottomSheetModal>(null);
    const balanceSheetRef = useRef<BottomSheetModal>(null);
    const limitSheetRef = useRef<BottomSheetModal>(null);

    const startingCurrency = loaded?.currency ?? globalCurrency;
    const [balanceAt] = useState(Date.now);
    const currentBalance = useAccountBalance(
        db,
        {
            currency: startingCurrency,
            id: loaded?.id ?? "",
            initialBalance: loaded?.initialBalance ?? 0,
        },
        balanceAt
    ).total;
    const person = loaded != null && isPerson(loaded);
    const [initialValues] = useState(() => {
        const startingBalance = roundToMinorUnits(currentBalance, startingCurrency);
        const newLiability = props.mode === "create" && props.liability === true;
        return {
            balanceText: numberToNumpad(Math.abs(startingBalance), minorUnitsFor(startingCurrency)),
            currency: startingCurrency,
            interestText: loaded?.interestRate == null ? "" : interestRateText(loaded.interestRate, language),
            liability: toAccountKind(loaded?.kind) === "liability" || newLiability,
            limitText:
                loaded?.creditLimit == null ? "" : numberToNumpad(loaded.creditLimit, minorUnitsFor(startingCurrency)),
            maturityDate: loaded?.maturityDate ?? null,
            name: loaded?.name ?? "",
            negative: startingBalance < 0 || newLiability,
            paymentDay: loaded?.paymentDay ?? null,
            statementDay: loaded?.statementDay ?? null,
        };
    });
    const form = useForm({
        defaultValues: initialValues,
        onSubmit: ({ value }) => {
            setFailure(null);
            // A currency swapped after typing can leave more precision than the new code has: JPY cannot hold "12.34".
            const magnitude = roundToMinorUnits(numpadToNumber(value.balanceText), value.currency);
            const balance = value.negative ? -magnitude : magnitude;
            const balanceChanged =
                value.balanceText !== initialValues.balanceText ||
                value.negative !== initialValues.negative ||
                value.currency !== initialValues.currency;
            const limit = roundToMinorUnits(numpadToNumber(value.limitText), value.currency);
            const card = value.liability && !person;
            const rate = readInterestRate(value.interestText);
            if (rate === undefined) {
                setFailure(t("debts.interest.invalid"));
                return;
            }
            const input = {
                creditLimit: card && limit > 0 ? limit : null,
                currency: value.currency,
                customColor: draft.color ?? null,
                emoji: draft.emoji ?? null,
                icon: draft.icon ?? null,
                imageColor: draft.photoColor ?? null,
                imageUri: draft.photoUri ?? null,
                interestRate: rate,
                kind: formKind(person, value.liability),
                maturityDate: value.maturityDate,
                name: value.name.trim(),
                paymentDay: card ? value.paymentDay : null,
                statementDay: card ? value.statementDay : null,
            };
            if (mode === "edit" && loaded == null) {
                return;
            }
            const capped = accountCapped(input, mode === "create" ? null : loaded);
            // The form opens on the global currency, which is not capped, so an untouched field can still be the
            // second currency in the ledger.
            if (capped !== null || currencyBlocked(input)) {
                openPaywall(capped ?? "currencies");
                return;
            }
            return holdAfterSuccess(
                runAtomCommand(
                    registry,
                    saveAccountCommand,
                    {
                        balance,
                        db,
                        draft: input,
                        onFailure: (error) => {
                            console.error("Failed to save the account", error);
                            haptics("error");
                            setFailure(t("accounts.error.saveFailed"));
                        },
                        onSaved: () => {
                            if (isPerson(input)) {
                                if (mode === "create") {
                                    posthog?.capture("person_saved", { created: true });
                                }
                            } else {
                                posthog?.capture("account_saved", { account_kind: input.kind, mode });
                            }
                            haptics("success");
                            router.back();
                            if (input.paymentDay !== null && input.statementDay !== null) {
                                askForInstallmentReminders(db, "debts.reminder.ask");
                            }
                            rearmInstallmentReminders(db);
                        },
                        target:
                            loaded == null
                                ? { mode: "create" }
                                : {
                                      id: loaded.id,
                                      initialBalance: loaded.initialBalance,
                                      mode: "edit",
                                      reopenAt: balanceChanged ? new Date(balanceAt) : null,
                                  },
                    },
                    SILENT
                )
            );
        },
    });
    const {
        name,
        currency,
        balanceText,
        negative,
        liability,
        limitText,
        paymentDay,
        statementDay,
        interestText,
        maturityDate,
    } = useSelector(form.store, (s) => s.values);
    const isSubmitting = useSelector(form.store, (s) => s.isSubmitting);

    const [identitySource, setIdentitySource] = useState<IdentitySource>("initial");
    const hasIdentity = draftHasIdentity(draft);

    const [seed] = useState(() => accountIdentitySeed(mode, loaded));
    useIdentitySeed(seed);

    const identity = useAccountIdentity({
        ...accountIdentityLookup(mode, loaded, settings.get),
        canAttach: () => logoMayReplaceIdentity(identitySource, pickerOpen, hasIdentity),
        initialName: initialValues.name,
        locale,
        onClear: () => {
            if (identitySource !== "suggested") {
                return;
            }
            setIdentitySource("initial");
            setDraft((previous) => ({
                ...previous,
                photoColor: null,
                photoUri: null,
            }));
        },
        onLogo: (logo) => {
            setIdentitySource("suggested");
            setDraft((previous) => ({
                ...previous,
                photoColor: logo.imageColor,
                photoUri: logo.imageUri,
            }));
        },
        regionCode,
    });

    const submit = () => pressSubmit(form);

    const yieldRate = useYieldRatePrompt(interestText, (text) => form.setFieldValue("interestText", text));
    const parsedRate = readInterestRate(interestText);

    const openPicker = () => {
        Keyboard.dismiss();
        // Opening the picker claims the tile, so a late suggestion cannot overwrite what the user is about to choose.
        setIdentitySource("user");
        setPickerOpen(true);
        router.push("/transactions/identity");
    };

    const fields: AccountFields = {
        balanceEditA11y: t("accounts.a11y.editBalance"),
        balanceLabel: t("accounts.field.balance"),
        balanceSignA11y: t("accounts.a11y.balanceSign"),
        balanceValue: formatAmount(numpadToNumber(balanceText), currency, true, language),
        card:
            liability && !person
                ? {
                      dayLabel: (day) => t("accounts.field.day", { day }),
                      limitLabel: t("accounts.field.creditLimit"),
                      limitValue:
                          numpadToNumber(limitText) > 0
                              ? formatAmount(numpadToNumber(limitText), currency, true, language)
                              : null,
                      notSetLabel: t("accounts.field.notSet"),
                      onLimitPress: () => {
                          Keyboard.dismiss();
                          limitSheetRef.current?.present();
                      },
                      onPaymentDayChange: (day) => form.setFieldValue("paymentDay", day),
                      onStatementDayChange: (day) => form.setFieldValue("statementDay", day),
                      paymentDay,
                      paymentDayLabel: t("accounts.field.paymentDay"),
                      statementDay,
                      statementDayLabel: t("accounts.field.statementDay"),
                  }
                : null,
        currencyCode: currency,
        currencyLabel: t("accounts.field.currency"),
        kindLabel: t("accounts.field.kind"),
        liability,
        nameLabel: t("accounts.field.name"),
        namePlaceholder: t("accounts.namePlaceholder"),
        negative,
        onBalancePress: () => {
            Keyboard.dismiss();
            balanceSheetRef.current?.present();
        },
        onCurrencyPress: () => {
            Keyboard.dismiss();
            currencySheetRef.current?.present();
        },
        onNameChange: (next) => {
            form.setFieldValue("name", next);
            identity.onNameChange(next);
        },
        onSubmitName: submit,
        onToggleLiability:
            loaded == null || person
                ? undefined
                : (next) => {
                      form.setFieldValue("liability", next);
                      // A savings yield is not a debt's interest, so the terms never carry over a kind switch.
                      form.setFieldValue("interestText", "");
                      form.setFieldValue("maturityDate", null);
                  },
        onToggleSign: () => form.setFieldValue("negative", !negative),
        yieldFields:
            liability || person
                ? null
                : {
                      interestLabel: t("accounts.form.yearlyInterest"),
                      interestValue: parsedRate == null ? null : formatFeeRate(parsedRate, language),
                      maturityDate,
                      maturityLabel: t("accounts.form.matures"),
                      notSetLabel: t("accounts.field.notSet"),
                      onInterestPress: yieldRate.open,
                      onMaturityChange: (date) => form.setFieldValue("maturityDate", date),
                      onMaturityClear: () => form.setFieldValue("maturityDate", null),
                  },
    };

    // No confirmation: the write is held for the undo window by a toast mounted at the app root, outliving this sheet.
    const deleteAccount =
        loaded == null
            ? null
            : () => {
                  requestDelete(
                      loaded.id,
                      person ? personDeleteNotice(t, loaded.name) : { body: t("accounts.undo.body") }
                  );
                  haptics("warning");
                  router.back();
              };

    const setArchived = useAtomAction(
        setAccountArchivedCommand,
        {
            onFailure: (cause) => {
                console.error("Failed to archive the account", Cause.squash(cause));
                haptics("error");
                setFailure(t("accounts.error.archiveFailed"));
            },
            onSuccess: () => {
                haptics("success");
                router.back();
            },
        },
        SILENT
    );
    const archiveAccount =
        loaded == null || person || loaded.archivedAt !== null
            ? null
            : () => {
                  Alert.alert(t("accounts.archive.title", { name: loaded.name }), t("accounts.archive.body"), [
                      { style: "cancel", text: t("common.cancel") },
                      {
                          onPress: () => setArchived({ archived: true, db, id: loaded.id }),
                          text: t("accounts.archive"),
                      },
                  ]);
              };

    return {
        archiveAccount,
        balanceSheet: {
            code: currency,
            minorUnits: minorUnitsFor(currency),
            onChange: (next: string) => form.setFieldValue("balanceText", next),
            onDone: () => balanceSheetRef.current?.dismiss(),
            ref: balanceSheetRef,
            value: balanceText,
        },
        canSave: name.trim() !== "" && !isSubmitting,
        limitSheet: {
            code: currency,
            minorUnits: minorUnitsFor(currency),
            onChange: (next: string) => form.setFieldValue("limitText", next),
            onDone: () => limitSheetRef.current?.dismiss(),
            ref: limitSheetRef,
            value: limitText,
        },
        currencySheet: {
            onSelect: (code: string) => {
                currencySheetRef.current?.dismiss();
                if (currencyBlocked({ currency: code, kind: formKind(person, liability), name })) {
                    openPaywall("currencies");
                    return;
                }
                form.setFieldValue("currency", code);
            },
            ref: currencySheetRef,
            selected: currency,
        },
        deleteAccount,
        draft,
        failure,
        fields,
        floatProgress,
        isSubmitting,
        lastFree:
            mode === "create" &&
            freeUsed === FREE_ACCOUNTS - 1 &&
            !isInstallmentAppAccount({ kind: formKind(person, liability), name }) &&
            !currencyBlocked({ currency, kind: formKind(person, liability), name }),
        name,
        openPicker,
        person,
        pickerOpen,
        resetIdentity: () => {
            setIdentitySource("user");
            setDraft({
                color: draft.color,
                emoji: null,
                icon: null,
                photoColor: null,
                photoUri: null,
            });
        },
        submit,
        tint: draft.photoColor ?? draft.color ?? colors.foreground,
        yieldRateDialog: yieldRate.dialog,
    };
}
