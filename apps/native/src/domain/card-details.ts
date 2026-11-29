import { toAccountKind } from "@outlayr/money/account-kind";
import { isInstallmentAppAccount } from "@outlayr/money/institution-map";

/** Every day a statement can close or a payment can fall on. */
export const CARD_DAYS = Array.from({ length: 31 }, (_, index) => index + 1);

export interface CardDetailsCandidate {
    archivedAt: Date | null;
    creditLimit: number | null;
    kind: string;
    name: string;
    paymentDay: number | null;
    statementDay: number | null;
}

// Asks until the card lines have something to show: a limit, or both days of the cycle.
// An installment app is a liability with its own payoff math, not a card: it has no limit or cycle to ask for.
export function needsCardDetails(account: CardDetailsCandidate): boolean {
    return (
        toAccountKind(account.kind) === "liability" &&
        account.archivedAt === null &&
        !isInstallmentAppAccount(account) &&
        account.creditLimit === null &&
        (account.statementDay === null || account.paymentDay === null)
    );
}
