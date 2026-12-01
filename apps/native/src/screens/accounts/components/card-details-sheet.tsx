import { BottomSheetModal, BottomSheetView } from "@expo/ui/community/bottom-sheet";
import * as Cause from "effect/Cause";
import { useRef, useState } from "react";
import type { Ref } from "react";
import { View } from "react-native";

import { AmountEntrySheet } from "@/components/amount-entry-sheet";
import { InlineFailure } from "@/components/form/inline-failure";
import { SheetGestureRoot } from "@/components/sheet-gesture-root";
import { SheetTitleBar } from "@/components/sheet-title-bar";
import { useSheetBottomPadding } from "@/components/use-sheet-insets";
import { useDatabase } from "@/contexts/local-data-context";
import type { Account, AccountInput } from "@/data/accounts-core";
import { CARD_DAYS } from "@/domain/card-details";
import { formatAmount, minorUnitsFor, roundToMinorUnits } from "@/domain/money";
import { numpadToNumber } from "@/domain/numpad";
import { useSheetSurface } from "@/hooks/use-sheet-surface";
import { useLanguage, useTranslation } from "@/i18n/context";
import { useHaptics } from "@/lib/use-haptics";
import { EditorRow } from "@/screens/budgets/components/editor-row";
import { SheetCommitButton } from "@/screens/budgets/components/sheet-commit-button";
import { MenuRow } from "@/screens/installments/menu-row";
import { updateAccountCommand } from "@/state/accounts-commands";
import { SILENT } from "@/state/atom-command";
import { askForInstallmentReminders, rearmInstallmentReminders } from "@/state/surfaces-commands";
import { useAtomAction } from "@/state/use-atom-action";

interface CardDetailsSheetProps {
    account: Account;
    onClose: () => void;
    ref?: Ref<BottomSheetModal>;
}

export function CardDetailsSheet({ account, onClose, ref }: CardDetailsSheetProps) {
    const sheetSurface = useSheetSurface();
    const [presentation, setPresentation] = useState(0);
    const sheetBottom = useSheetBottomPadding(28);

    return (
        <BottomSheetModal
            backgroundStyle={{ backgroundColor: sheetSurface }}
            enableDynamicSizing
            enablePanDownToClose
            onDismiss={() => setPresentation((count) => count + 1)}
            ref={ref}
        >
            <SheetGestureRoot style={{}}>
                <BottomSheetView style={{ paddingBottom: sheetBottom }}>
                    {/* A dismissed draft must not be what the next presentation opens on. */}
                    <CardDetailsBody account={account} key={presentation} onClose={onClose} />
                </BottomSheetView>
            </SheetGestureRoot>
        </BottomSheetModal>
    );
}

function CardDetailsBody({ account, onClose }: Omit<CardDetailsSheetProps, "ref">) {
    const db = useDatabase();
    const t = useTranslation();
    const { language } = useLanguage();
    const haptics = useHaptics();
    const [limitText, setLimitText] = useState("");
    const [statementDay, setStatementDay] = useState<number | null>(account.statementDay);
    const [paymentDay, setPaymentDay] = useState<number | null>(account.paymentDay);
    const [opened] = useState(() => ({ paymentDay: account.paymentDay, statementDay: account.statementDay }));
    const [busy, setBusy] = useState(false);
    const [failure, setFailure] = useState<string | null>(null);
    const limitPadRef = useRef<BottomSheetModal>(null);

    const limit = roundToMinorUnits(numpadToNumber(limitText), account.currency);
    const canSave = limit > 0 || (statementDay !== null && paymentDay !== null);
    const dayLabel = (day: number) => t("accounts.field.day", { day });
    const dayOptions = CARD_DAYS.map((day) => ({ id: String(day), title: dayLabel(day) }));

    const updateAccount = useAtomAction(
        updateAccountCommand,
        {
            onFailure: (cause) => {
                console.error("Failed to save the card details", Cause.squash(cause));
                haptics("error");
                setFailure(t("accounts.error.saveFailed"));
                setBusy(false);
            },
            onSuccess: () => {
                haptics("success");
                onClose();
                if (statementDay !== null && paymentDay !== null) {
                    askForInstallmentReminders(db, "debts.reminder.ask");
                }
                rearmInstallmentReminders(db);
            },
        },
        SILENT
    );

    const save = () => {
        if (busy || !canSave) {
            return;
        }
        setBusy(true);
        setFailure(null);
        // Only fields the user changed: a value synced in while the sheet was open must survive the save.
        const patch: Partial<AccountInput> = {};
        if (limit > 0) {
            patch.creditLimit = limit;
        }
        if (paymentDay !== null && paymentDay !== opened.paymentDay) {
            patch.paymentDay = paymentDay;
        }
        if (statementDay !== null && statementDay !== opened.statementDay) {
            patch.statementDay = statementDay;
        }
        updateAccount({ db, id: account.id, patch });
    };

    return (
        <View>
            <SheetTitleBar onClose={onClose} title={t("accounts.card.detailsTitle")} />
            <View className="border-border mx-5 border-t">
                <EditorRow
                    label={t("accounts.field.creditLimit")}
                    onPress={() => limitPadRef.current?.present()}
                    value={
                        limit > 0 ? formatAmount(limit, account.currency, true, language) : t("accounts.field.notSet")
                    }
                />
                <MenuRow
                    label={t("accounts.field.statementDay")}
                    onPick={(day) => setStatementDay(Number(day))}
                    options={dayOptions}
                    selected={statementDay === null ? null : String(statementDay)}
                    value={statementDay === null ? t("accounts.field.notSet") : dayLabel(statementDay)}
                />
                <MenuRow
                    label={t("accounts.field.paymentDay")}
                    onPick={(day) => setPaymentDay(Number(day))}
                    options={dayOptions}
                    selected={paymentDay === null ? null : String(paymentDay)}
                    value={paymentDay === null ? t("accounts.field.notSet") : dayLabel(paymentDay)}
                />
            </View>
            <View className="px-5 pt-4">
                <InlineFailure message={failure} />
                <SheetCommitButton busy={busy} disabled={!canSave} label={t("common.save")} onPress={save} />
            </View>
            <AmountEntrySheet
                code={account.currency}
                minorUnits={minorUnitsFor(account.currency)}
                onChange={setLimitText}
                onDone={() => limitPadRef.current?.dismiss()}
                ref={limitPadRef}
                value={limitText}
            />
        </View>
    );
}
