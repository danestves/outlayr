import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Switch } from "@/components/ui/switch";

import { CurrencyAmountField } from "./fields";

export function SignedMoney({
    amount,
    autoFocus = false,
    codes,
    currency,
    error,
    invalid = false,
    label,
    negative,
    onAmount,
    onCurrency,
    onDraft,
    onNegative,
}: {
    amount: number | null;
    autoFocus?: boolean;
    codes?: readonly string[];
    currency: string;
    error?: ReactNode;
    invalid?: boolean;
    label: ReactNode;
    negative: boolean;
    onAmount: (amount: number | null) => void;
    onCurrency?: (code: string) => void;
    onDraft?: (pending: boolean) => void;
    onNegative: (negative: boolean) => void;
}) {
    const { flows } = useIntlayer("dashboard-accounts");
    return (
        <CurrencyAmountField
            amount={amount}
            autoFocus={autoFocus}
            codes={codes ?? [currency]}
            currency={currency}
            detail={
                <label className="text-app-caption flex items-center gap-2">
                    <Switch checked={negative} onCheckedChange={onNegative} size="xs" />
                    {flows.negativeBalance}
                </label>
            }
            error={error}
            invalid={invalid}
            label={label}
            onAmount={onAmount}
            onCurrency={onCurrency}
            onDraft={onDraft}
        />
    );
}
