// A template must reference all of these and nothing else; `slots.test.ts` holds each locale to it.
export const TRANSACTION_SENTENCE_SLOTS = ["account", "amount", "category", "kind", "merchant", "when"] as const;

export type TransactionSentenceSlot = (typeof TRANSACTION_SENTENCE_SLOTS)[number];

export const TRANSACTION_RATE_SLOTS = ["converted", "rateSource"] as const;

export type TransactionRateSlot = (typeof TRANSACTION_RATE_SLOTS)[number];

export const TRANSACTION_PEOPLE_SLOTS = ["count", "mine", "name1", "name2", "share1", "share2"] as const;

export type TransactionPeopleSlot = (typeof TRANSACTION_PEOPLE_SLOTS)[number];

export type TransactionSentenceMark =
    | TransactionRateSlot
    | TransactionSentenceSlot
    | "fee"
    | "paidVia"
    | "people"
    | "shareMine"
    | "share1"
    | "share2";

export const TRANSACTION_SENTENCE_KEYS = ["transaction.sentence.expense", "transaction.sentence.income"] as const;

export const TRANSACTION_RATE_SENTENCE_KEYS = [
    "transaction.sentence.rate.custom",
    "transaction.sentence.rate.provider",
] as const;

export const TRANSACTION_PEOPLE_SENTENCE_KEYS = [
    "transaction.people.clause.one",
    "transaction.people.clause.two",
    "transaction.people.clause.many",
] as const;

const CLOSING_STOP = /\.\s*$/;

export function continueSentence(sentence: string, clause: string): string {
    return `${sentence.replace(CLOSING_STOP, "")}${clause}`;
}
