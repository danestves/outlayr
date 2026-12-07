import { isPerson } from "@outlayr/money/account-kind";
import type { ReactNode } from "react";
import { useState } from "react";
import { Keyboard } from "react-native";

import { useAccounts } from "@/data/accounts";
import type { Account } from "@/data/accounts-core";
import { expenseSharesOf } from "@/data/expense-shares-core";
import type { ExpenseShare } from "@/data/expense-shares-core";
import type { Transaction } from "@/data/transactions-core";
import type { Database } from "@/db/client";
import { newPersonCurrency } from "@/domain/debt-rate";
import { formatAmount, minorUnitsFor, roundToMinorUnits } from "@/domain/money";
import { numpadToNumber } from "@/domain/numpad";
import {
    addFriend,
    loadedPeopleSplit,
    peopleSplitShares,
    personNamed,
    toggleFriend,
    typedFriend,
    typedMine,
} from "@/domain/people-split";
import type { PeopleSplitDraft } from "@/domain/people-split";
import { useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";
import { useOpenPaywall, usePeopleCapped } from "@/hooks/use-pro-gate";
import { useLanguage, useTranslation } from "@/i18n/context";
import { createPersonCommand } from "@/state/debt-flow-commands";
import { useAtomAction } from "@/state/use-atom-action";

import { AmountNumpad } from "../amount-numpad";
import { SentenceValue } from "../sentence/sentence-value";
import { SentenceWord } from "../sentence/sentence-word";
import type { SentenceVerb } from "./sentence/fact-glyphs";
import type { TransactionPeopleSlot } from "./sentence/slots";
import type { TransactionPeopleClause } from "./sentence/transaction-sentence";
import type { StageNavigation, StageStepContent } from "./stage/stage-steps";
import { StepPeople } from "./stage/step-people";
import { StepPersonName } from "./stage/step-person-name";
import { StepRateField } from "./stage/step-rate";

type ShareTarget = { kind: "friend"; personId: string } | { kind: "mine" } | null;

interface PeopleSplitArgs {
    account: Account | null;
    currency: string;
    db: Database;
    income: boolean;
    initial: Transaction | undefined;
    installmentDrafting: boolean;
    installmentPurchase: boolean;
    isSubscription: boolean;
    moveSelected: boolean;
    onEdit: () => void;
    reportSaveFailure: (message: string) => void;
    restored: PeopleSplitDraft | undefined;
    stage: StageNavigation;
}

// Out of the form store, like a split: the loans are written after the row exists.
export function usePeopleSplit({
    account,
    currency,
    db,
    income,
    initial,
    installmentDrafting,
    installmentPurchase,
    isSubscription,
    moveSelected,
    onEdit,
    reportSaveFailure,
    restored,
    stage,
}: PeopleSplitArgs) {
    const t = useTranslation();
    const { language } = useLanguage();
    const largeText = useAccessibilityTextSize();
    const peopleCapped = usePeopleCapped();
    const openPaywall = useOpenPaywall();
    const [initialSplit] = useState(() => {
        const stored = initial === undefined ? [] : expenseSharesOf(db, initial.id);
        const total =
            initial === undefined
                ? 0
                : roundToMinorUnits(
                      initial.amount + stored.reduce((sum, share) => sum + share.amount, 0),
                      initial.currency ?? currency
                  );
        const decimals = minorUnitsFor(initial === undefined ? currency : (initial.currency ?? currency));
        return { draft: restored ?? loadedPeopleSplit(total, stored, decimals), total };
    });
    const [draft, setDraft] = useState<PeopleSplitDraft>(initialSplit.draft);
    const [newName, setNewName] = useState("");
    const [shareTarget, setShareTarget] = useState<ShareTarget>(null);
    const [shareText, setShareText] = useState("");
    const decimals = minorUnitsFor(currency);
    const eligible =
        !income &&
        initial?.feeForId == null &&
        initial?.transferId == null &&
        initial?.installmentId == null &&
        !isSubscription &&
        !installmentDrafting &&
        !installmentPurchase &&
        account !== null &&
        !isPerson(account) &&
        !moveSelected;
    const chosen = draft.friends.length > 0;

    const everyone = useAccounts(db).filter(isPerson);
    const people = everyone.filter((person) => person.archivedAt === null);
    const friendIds = draft.friends.map((friend) => friend.personId);

    const createPerson = useAtomAction(createPersonCommand, {
        onFailure: () => reportSaveFailure(t("debts.error.saveFailed")),
        onSuccess: (id: string) => {
            onEdit();
            setDraft((current) => addFriend(current, id));
        },
    });

    const nameOf = (personId: string) => everyone.find((person) => person.id === personId)?.name ?? "";

    const sharesFor = (total: number) =>
        eligible ? peopleSplitShares(draft, total, decimals) : { friends: [], mine: total };

    const shareOf = (target: ShareTarget, total: number) => {
        const shares = sharesFor(roundToMinorUnits(total, currency));
        const share =
            target?.kind === "friend"
                ? shares.friends.find((friend) => friend.personId === target.personId)?.amount
                : shares.mine;
        return Math.max(share ?? 0, 0);
    };

    const openShare = (target: ShareTarget) => {
        setShareTarget(target);
        // Empty, so the first key replaces the figure; the sentence keeps showing it until then.
        setShareText("");
        stage.enter("share");
    };

    const isEditingShare = (target: NonNullable<ShareTarget>) =>
        stage.step === "share" &&
        shareTarget !== null &&
        (target.kind === "mine"
            ? shareTarget.kind === "mine"
            : shareTarget.kind === "friend" && shareTarget.personId === target.personId);

    const toggle = (personId: string) => {
        onEdit();
        setDraft((current) => toggleFriend(current, personId));
    };

    const openNewPerson = () => {
        setNewName("");
        stage.enter("personName");
    };

    const confirmPerson = () => {
        const name = newName.trim();
        if (name === "") {
            return;
        }
        const existing = personNamed(people, name);
        if (existing === null && peopleCapped) {
            openPaywall("people");
            return;
        }
        // Cleared before the write lands, so a second tap on Done finds nothing to create.
        setNewName("");
        stage.leave("people");
        if (existing !== null) {
            onEdit();
            setDraft((current) => addFriend(current, existing.id));
            return;
        }
        createPerson({
            currency: newPersonCurrency(account?.currency ?? null, currency),
            db,
            name,
        });
    };

    const typeShare = (next: string) => {
        if (shareTarget === null) {
            return;
        }
        setShareText(next);
        const amount = roundToMinorUnits(numpadToNumber(next), currency);
        onEdit();
        setDraft((current) =>
            shareTarget.kind === "mine"
                ? typedMine(current, amount)
                : typedFriend(current, shareTarget.personId, amount)
        );
    };

    const shareTitle =
        shareTarget?.kind === "mine"
            ? t("transaction.people.mine")
            : t("transaction.people.share", {
                  name: shareTarget === null ? "" : nameOf(shareTarget.personId),
              });

    const figureSlot = (share: number, label: string, target: NonNullable<ShareTarget>, swapKey: string) => {
        // Amounts print unsigned, so an overdrawn part would read as money owed.
        const amount = Math.max(share, 0);
        return (
            <SentenceValue
                accessibilityLabel={label}
                active={isEditingShare(target)}
                figure={{ amount, code: currency }}
                onPress={() => openShare(target)}
                swapKey={swapKey}
                value={formatAmount(amount, currency, true, language)}
            />
        );
    };

    const clause = (total: number): TransactionPeopleClause | undefined => {
        if (!eligible || !chosen || total <= 0) {
            return undefined;
        }
        // Switching to a currency with fewer decimals keeps the typed digits, and a save rounds them.
        const shares = peopleSplitShares(draft, roundToMinorUnits(total, currency), decimals);
        const count = draft.friends.length + 1;
        const slots: Record<TransactionPeopleSlot, ReactNode> = {
            count: (
                <SentenceValue
                    accessibilityLabel={t("transaction.people.count")}
                    active={stage.step === "people" || stage.step === "personName"}
                    onPress={() => stage.enter("people")}
                    swapKey="peopleCount"
                    value={`${count}`}
                />
            ),
            mine: figureSlot(shares.mine, t("transaction.people.mine"), { kind: "mine" }, "shareMine"),
        };
        const parts = shares.friends.map((friend, index) => {
            const name = nameOf(friend.personId);
            slots[`name${index}`] = <SentenceWord>{name}</SentenceWord>;
            slots[`share${index}`] = figureSlot(
                friend.amount,
                t("transaction.people.share", { name }),
                { kind: "friend", personId: friend.personId },
                `share:${friend.personId}`
            );
            return `{name${index}} {share${index}}`;
        });
        return {
            slots,
            template: t("transaction.people.clause", {
                others: parts
                    .slice(0, -1)
                    .map((part) => `, ${part}`)
                    .join(""),
                last: parts.at(-1) ?? "",
            }),
        };
    };

    const verb: SentenceVerb | null = eligible
        ? {
              accessibilityLabel: t("transaction.people.title"),
              active: chosen,
              key: "people",
              label: t("transaction.sentence.add.people"),
              onPress: () => {
                  Keyboard.dismiss();
                  stage.enter("people");
              },
          }
        : null;

    const steps = {
        people: (): StageStepContent => ({
            body: (
                <StepPeople
                    onNew={openNewPerson}
                    onToggle={toggle}
                    people={everyone.filter((person) => people.includes(person) || friendIds.includes(person.id))}
                    selectedIds={friendIds}
                />
            ),
            title: t("transaction.people.title"),
        }),
        personName: (): StageStepContent => ({
            body: <StepPersonName onChange={setNewName} onSubmit={confirmPerson} value={newName} />,
            footer: { label: t("common.done"), onPress: confirmPerson, tone: "primary" },
            title: t("transaction.people.new"),
        }),
        share: (total: number): StageStepContent => {
            const share = shareOf(shareTarget, total);
            const numpad = (
                <AmountNumpad
                    code={currency}
                    minorUnits={decimals}
                    onChange={typeShare}
                    showDisplay={false}
                    value={shareText}
                />
            );
            return {
                // At large text the sentence that shows the share has scrolled away.
                body: largeText ? (
                    <StepRateField
                        error={null}
                        note={null}
                        placeholder={shareText === ""}
                        value={formatAmount(share, currency, true, language)}
                    >
                        {numpad}
                    </StepRateField>
                ) : (
                    numpad
                ),
                title: shareTitle,
            };
        },
    };

    const refusal = (total: number): string | null => {
        if (!eligible || !chosen) {
            return null;
        }
        const shares = peopleSplitShares(draft, total, decimals);
        return shares.mine <= 0 || shares.friends.some((friend) => friend.amount <= 0)
            ? t("transaction.people.tooMuch")
            : null;
    };

    return {
        clause,
        draft,
        hidesInstallments: eligible && chosen,
        hidesMove: eligible && chosen,
        initialTotal: initialSplit.total,
        mine: (total: number) => sharesFor(total).mine,
        refusal,
        shares: (total: number): ExpenseShare[] => sharesFor(total).friends,
        steps,
        verb,
    };
}
