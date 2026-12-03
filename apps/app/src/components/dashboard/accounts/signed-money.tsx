import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { focusAmount } from "@/components/dashboard/transactions/entry-form";
import { MoneyField } from "@/components/ui/money-field";
import { Switch } from "@/components/ui/switch";

export function SignedMoney({
    amount,
    autoFocus = false,
    className,
    codes,
    currency,
    label,
    negative,
    onAmount,
    onCurrency,
    onNegative,
}: {
    amount: number | null;
    autoFocus?: boolean;
    className?: string;
    codes?: readonly string[];
    currency: string;
    label: ReactNode;
    negative: boolean;
    onAmount: (amount: number | null) => void;
    onCurrency?: (code: string) => void;
    onNegative: (negative: boolean) => void;
}) {
    const { flows } = useIntlayer("dashboard-accounts");
    return (
        <MoneyField
            className={`max-w-none ${className ?? ""}`}
            codes={codes ?? [currency]}
            detail={
                <label className="text-app-caption flex items-center gap-2">
                    <Switch checked={negative} onCheckedChange={onNegative} size="xs" />
                    {flows.negativeBalance}
                </label>
            }
            label={label}
            onValueChange={(next) => (next.code === currency ? onAmount(next.amount) : onCurrency?.(next.code))}
            ref={autoFocus ? focusAmount : undefined}
            value={{ amount, code: currency }}
        />
    );
}
