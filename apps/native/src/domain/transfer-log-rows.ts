import { roundMoney } from "@outlayr/money/round";
import { NO_FEES, savedRate, transferGap } from "@outlayr/money/transfer-reconcile";

import type { Account } from "@/data/accounts-core";

import { minorUnitsFor } from "./money";

export interface TransferLogSource {
    createdBy?: string | null;
    date: Date;
    day: Date;
    exchangeRate: number | null;
    fromAccountId: string;
    fromAmount: number;
    fromAmountUsd: number | null;
    fromCurrency: string;
    id: string;
    note: string;
    splitForId?: string | null;
    toAccountId: string;
    toAmount: number;
    toAmountUsd: number | null;
    toCurrency: string;
    unsent?: boolean;
}

export interface AccountTransferLogSource extends TransferLogSource {
    categoryColor?: string | null;
    categoryEmoji?: string | null;
    categoryIcon?: string | null;
    categoryName?: string | null;
    entryAmount?: number | null;
    entryCategoryId?: string | null;
    entryCurrency?: string | null;
    entryCustomColor?: string | null;
    entryEmoji?: string | null;
    entryIcon?: string | null;
    entryId?: string | null;
    entryImageColor?: string | null;
    entryImageUri?: string | null;
    entryLent?: number | null;
    entryNote?: string | null;
}

export interface TransferLogFee {
    accountId: string | null;
    amount: number;
}

export type TransferEnd = Pick<Account, "customColor" | "emoji" | "icon" | "imageColor" | "imageUri" | "kind" | "name">;

export interface TransferMove {
    arrived: number;
    arrivedCurrency: string;
    fees: { amount: number; currency: string }[];
    outside: { amount: number; currency: string } | null;
    sent: number;
}

export interface TransferShare {
    currency: string;
    entryId: string;
    /** The whole charge: the entry's share plus every live loan linked to it, in `currency`. */
    paid: number;
}

export interface TransferLogRow {
    adjustment?: boolean;
    amount: number;
    amountUsd: number | null;
    categoryColor: string | null;
    categoryEmoji: string | null;
    categoryIcon: string | null;
    categoryId: string | null;
    categoryName: string | null;
    createdBy: string | null;
    currency: string;
    customColor: string | null;
    date: Date;
    day: Date;
    emoji: string | null;
    ends: { from: TransferEnd; to: TransferEnd } | null;
    exchangeRate: null;
    exchangeRateType: null;
    excludedFromTotals: boolean;
    feeForId: null;
    icon: string | null;
    id: string;
    imageColor: string | null;
    imageUri: string | null;
    income: boolean;
    installmentId: null;
    lent: number;
    moved?: TransferMove;
    note: string;
    recurringAnchorDay: number | null;
    recurringCoefficient: number;
    recurringEndDate: null;
    recurringType: number;
    share: TransferShare | null;
    sign?: "+" | "-";
    transferId: string;
    uncleared: false;
    unreviewed: false;
    unsent: boolean;
}

const UNKNOWN_ACCOUNT = "–";

function transferMove(transfer: TransferLogSource, fees: readonly TransferLogFee[] = []): TransferMove {
    const fromDecimals = minorUnitsFor(transfer.fromCurrency);
    const toDecimals = minorUnitsFor(transfer.toCurrency);
    const charged = { ...NO_FEES };
    const shown = fees.map((fee) => {
        const atDestination = fee.accountId === transfer.toAccountId;
        const side = atDestination ? "destination" : "source";
        charged[side] = roundMoney(charged[side] + fee.amount, atDestination ? toDecimals : fromDecimals);
        return { amount: fee.amount, currency: atDestination ? transfer.toCurrency : transfer.fromCurrency };
    });
    const arrived = roundMoney(transfer.toAmount - charged.destination, toDecimals);
    const sent = roundMoney(transfer.fromAmount + charged.source, fromDecimals);
    const rate =
        transfer.fromCurrency === transfer.toCurrency
            ? null
            : savedRate(transfer.fromAmount, transfer.toAmount, transfer.exchangeRate);
    const gap = rate === null ? 0 : transferGap({ arrived, fees: charged, rate, sent }, fromDecimals, toDecimals);
    return {
        arrived,
        arrivedCurrency: transfer.toCurrency,
        fees: shown,
        outside: gap < 0 ? { amount: -gap, currency: transfer.fromCurrency } : null,
        sent,
    };
}

export function toTransferLogRow(
    transfer: TransferLogSource,
    accounts: ReadonlyMap<string, TransferEnd>,
    fees?: ReadonlyMap<string, readonly TransferLogFee[]>
): TransferLogRow {
    const from = accounts.get(transfer.fromAccountId);
    const to = accounts.get(transfer.toAccountId);
    return {
        amount: transfer.fromAmount,
        amountUsd: transfer.fromAmountUsd,
        categoryColor: null,
        categoryEmoji: null,
        categoryIcon: null,
        categoryId: null,
        categoryName: null,
        createdBy: transfer.createdBy ?? null,
        currency: transfer.fromCurrency,
        customColor: null,
        date: transfer.date,
        day: transfer.day,
        emoji: null,
        ends: from && to ? { from, to } : null,
        exchangeRate: null,
        exchangeRateType: null,
        excludedFromTotals: true,
        feeForId: null,
        icon: null,
        id: transfer.id,
        imageColor: null,
        imageUri: null,
        income: false,
        installmentId: null,
        lent: 0,
        moved: fees === undefined ? undefined : transferMove(transfer, fees.get(transfer.id)),
        note:
            transfer.note === "" ? `${from?.name ?? UNKNOWN_ACCOUNT} → ${to?.name ?? UNKNOWN_ACCOUNT}` : transfer.note,
        recurringAnchorDay: null,
        recurringCoefficient: 1,
        recurringEndDate: null,
        recurringType: 0,
        share: null,
        transferId: transfer.id,
        uncleared: false,
        unreviewed: false,
        unsent: transfer.unsent ?? false,
    };
}

export function toAccountTransferRow(
    transfer: AccountTransferLogSource,
    accountId: string,
    accounts: ReadonlyMap<string, TransferEnd>,
    fees: ReadonlyMap<string, readonly TransferLogFee[]>
): TransferLogRow {
    const row = { ...toTransferLogRow(transfer, accounts, fees), excludedFromTotals: false };
    if (transfer.toAccountId !== accountId) {
        return { ...row, sign: "-" };
    }
    const { arrived } = transferMove(transfer, fees.get(transfer.id));
    const moved = { arrived, arrivedCurrency: transfer.toCurrency, fees: [], outside: null, sent: arrived };
    if (transfer.entryId != null) {
        return {
            ...row,
            amount: transfer.toAmount,
            amountUsd: transfer.toAmountUsd,
            categoryColor: transfer.categoryColor ?? null,
            categoryEmoji: transfer.categoryEmoji ?? null,
            categoryIcon: transfer.categoryIcon ?? null,
            categoryId: transfer.entryCategoryId ?? null,
            categoryName: transfer.categoryName ?? null,
            currency: transfer.toCurrency,
            customColor: transfer.entryCustomColor ?? null,
            emoji: transfer.entryEmoji ?? null,
            ends: null,
            icon: transfer.entryIcon ?? null,
            imageColor: transfer.entryImageColor ?? null,
            imageUri: transfer.entryImageUri ?? null,
            income: true,
            moved,
            note: transfer.entryNote ?? row.note,
            share: {
                currency: transfer.entryCurrency ?? transfer.toCurrency,
                entryId: transfer.entryId,
                paid: (transfer.entryAmount ?? 0) + (transfer.entryLent ?? 0),
            },
            sign: "+",
        };
    }
    return {
        ...row,
        amount: transfer.toAmount,
        amountUsd: transfer.toAmountUsd,
        currency: transfer.toCurrency,
        income: true,
        moved,
        sign: "+",
    };
}

interface Recent {
    date: Date;
    day: Date;
}

/**
 * Both inputs are already newest-first, so this merges rather than re-sorts: re-sorting
 * the whole list would cost the windowing that produced it.
 */
export function mergeByRecency<T extends Recent>(left: readonly T[], right: readonly T[]): T[] {
    const merged: T[] = [];
    let l = 0;
    let r = 0;
    while (l < left.length && r < right.length) {
        const a = left[l];
        const b = right[r];
        if (a === undefined || b === undefined) {
            break;
        }
        const byDay = b.day.getTime() - a.day.getTime();
        const takeLeft = byDay === 0 ? a.date.getTime() >= b.date.getTime() : byDay < 0;
        if (takeLeft) {
            merged.push(a);
            l += 1;
        } else {
            merged.push(b);
            r += 1;
        }
    }
    return [...merged, ...left.slice(l), ...right.slice(r)];
}
