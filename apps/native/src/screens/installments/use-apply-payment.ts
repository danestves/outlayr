import { decimalsFor } from "@outlayr/money/currency";
import * as Cause from "effect/Cause";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";

import { useDisplaySettings } from "@/contexts/display-settings-context";
import { useDatabase } from "@/contexts/local-data-context";
import { useAccountBalanceDetails } from "@/data/accounts";
import type { Account } from "@/data/accounts-core";
import { cardStatement } from "@/data/card-statement";
import { planAllocations, unappliedStatement, useFreePayments } from "@/data/installment-allocations";
import type { UnappliedCuota } from "@/data/installment-allocations";
import { useInstallmentPlans } from "@/data/installments";
import { useNow } from "@/data/use-now";
import { formatAmount } from "@/domain/money";
import { useLeaveWhenGone } from "@/hooks/use-leave-when-gone";
import { useLanguage, useTranslation } from "@/i18n/context";
import { useHaptics } from "@/lib/use-haptics";
import { SILENT } from "@/state/atom-command";
import { applyInstallmentAllocationsCommand } from "@/state/planning-commands";
import { useAtomAction } from "@/state/use-atom-action";

export interface ApplyPaymentForm {
    amount: number;
    busy: boolean;
    checked: ReadonlySet<string>;
    confirm: () => void;
    cuotas: readonly UnappliedCuota[];
    failure: string | null;
    money: (value: number) => string;
    payments: { date: Date; free: number; transferId: string }[];
    toggle: (installmentId: string) => void;
    totalFree: number;
}

const toMinor = (amount: number, currency: string) => Math.round(amount * 10 ** decimalsFor(currency));

const fromMinor = (minor: number, currency: string) => minor / 10 ** decimalsFor(currency);

function totalFreeMinor(payments: readonly { free: number }[], currency: string): number {
    return payments.reduce((sum, payment) => sum + toMinor(payment.free, currency), 0);
}

function pickDefaults(cuotas: readonly UnappliedCuota[], freeMinor: number, currency: string): Set<string> {
    const picked = new Set<string>();
    let spent = 0;
    for (const cuota of cuotas) {
        const next = spent + toMinor(cuota.remaining, currency);
        if (next > freeMinor) {
            break;
        }
        picked.add(cuota.installmentId);
        spent = next;
    }
    return picked;
}

export function useApplyPayment(account: Account): ApplyPaymentForm | null {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const haptics = useHaptics();
    const { language } = useLanguage();
    const { showCents } = useDisplaySettings().state;
    const nowMs = useNow();
    const details = useAccountBalanceDetails(db, account, nowMs);
    const plans = useInstallmentPlans(db, nowMs, account.id);
    const freePayments = useFreePayments(db, account.id);
    const statement = cardStatement(account, details.cells, details.rates, plans, nowMs);
    const entry = statement === null ? null : unappliedStatement(account, statement, plans, freePayments);

    const left = useRef(false);
    const leave = () => {
        if (!left.current) {
            left.current = true;
            router.back();
        }
    };
    useLeaveWhenGone(entry === null, leave);

    const freeMinor = entry === null ? 0 : totalFreeMinor(entry.payments, account.currency);
    const [checked, setChecked] = useState<ReadonlySet<string>>(() =>
        entry === null ? new Set() : pickDefaults(entry.cuotas, freeMinor, account.currency)
    );
    const [busy, setBusy] = useState(false);
    // A second tap lands before `busy` re-renders, and the repo would accept it while the payment has room.
    const submitting = useRef(false);
    const [failure, setFailure] = useState<string | null>(null);

    const apply = useAtomAction(
        applyInstallmentAllocationsCommand,
        {
            onFailure: (cause) => {
                console.error("Failed to apply the installment payment", Cause.squash(cause));
                haptics("error");
                setFailure(t("installments.failedBody"));
                submitting.current = false;
                setBusy(false);
            },
            onSuccess: () => {
                haptics("success");
                leave();
            },
        },
        SILENT
    );

    if (entry === null) {
        return null;
    }

    const checkedCuotas = entry.cuotas.filter((cuota) => checked.has(cuota.installmentId));
    const checkedMinor = checkedCuotas.reduce((sum, cuota) => sum + toMinor(cuota.remaining, account.currency), 0);
    const amount = fromMinor(Math.min(checkedMinor, freeMinor), account.currency);
    const money = (value: number) => formatAmount(value, account.currency, showCents, language);

    // Allocations are per plan and a plan pays its earliest due cuotas first, the order `cuotas` is sorted in, so
    // picks stay an earliest-first run per plan.
    const toggle = (installmentId: string) => {
        const target = entry.cuotas.find((cuota) => cuota.installmentId === installmentId);
        if (target === undefined) {
            return;
        }
        const run = entry.cuotas.filter((cuota) => cuota.planId === target.planId);
        const at = run.indexOf(target);
        setChecked((current) => {
            const next = new Set(current);
            const adding = !next.has(installmentId);
            for (const [index, cuota] of run.entries()) {
                if (adding && index <= at) {
                    next.add(cuota.installmentId);
                }
                if (!adding && index >= at) {
                    next.delete(cuota.installmentId);
                }
            }
            return next;
        });
    };

    const confirm = () => {
        if (submitting.current || amount <= 0) {
            return;
        }
        submitting.current = true;
        setBusy(true);
        setFailure(null);
        apply({
            db,
            rows: planAllocations(
                checkedCuotas.map((cuota) => ({ amount: cuota.remaining, planId: cuota.planId })),
                entry.payments,
                account.currency
            ),
        });
    };

    return {
        amount,
        busy,
        checked,
        confirm,
        cuotas: entry.cuotas,
        failure,
        money,
        payments: entry.payments,
        toggle,
        totalFree: fromMinor(freeMinor, account.currency),
    };
}
