import { PICKABLE_CURRENCY_CODES } from "@outlayr/money/catalog";
import { Button } from "panelui-web/button";
import { useId } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { FormError } from "@/components/ui/form-error";
import { Pick } from "@/components/ui/pick";
import { currencyOptionsFor } from "@/lib/currency-pick";

import { Frame, HEADLINE, QUIET } from "./chrome";
import { LedgerBand, LedgerPanel } from "./ledger-panel";

const LEAD = ["USD", "EUR", "GBP", "MXN", "COP", "BRL", "VES"];

export function Currency({
    code,
    failed,
    onContinue,
    onLeave,
    onPick,
}: {
    code: string;
    failed: boolean;
    onContinue: () => void;
    onLeave: () => void;
    onPick: (code: string) => void;
}) {
    const { currency } = useIntlayer("dashboard-onboarding");
    const { locale } = useLocale();
    const fieldId = useId();
    const common = currencyOptionsFor(LEAD, locale);
    const all = currencyOptionsFor(
        PICKABLE_CURRENCY_CODES.filter((item) => !LEAD.includes(item)),
        locale
    );
    return (
        <Frame
            band={<LedgerBand currency={code} draft={null} step="currency" />}
            current="currency"
            footer={
                <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                        <Button className="mr-auto" onClick={onLeave} size="lg" variant="ghost">
                            {currency.account}
                        </Button>
                        <Button onClick={onContinue} size="lg">
                            {currency.continue}
                        </Button>
                    </div>
                    <p className={QUIET}>{currency.footer}</p>
                </div>
            }
            panel={<LedgerPanel currency={code} draft={null} reminder="unset" step="currency" />}
            width="max-w-90"
        >
            <h1 className={`mb-1.5 ${HEADLINE}`}>{currency.title}</h1>
            <p className={`mb-6 ${QUIET}`}>{currency.body}</p>
            <label className="text-app-body mb-2 block w-fit font-medium" htmlFor={fieldId}>
                {currency.label}
            </label>
            <Pick
                className="h-app-control rounded-app-sm border-app-rule bg-app-input w-full border px-3 font-mono"
                contentClassName="max-lg:[&_input]:text-app-field!"
                countUnit="currency"
                groups={[
                    { label: currency.common.value, options: common },
                    { label: currency.all.value, options: all },
                ]}
                id={fieldId}
                noun={currency.none.value}
                onPick={onPick}
                searchLabel={currency.search.value}
                value={code}
            />
            {failed ? <FormError className="mt-3">{currency.failed}</FormError> : null}
        </Frame>
    );
}
