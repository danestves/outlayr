import { decimalsFor } from "@outlayr/money/currency";
import { useState } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { useAmountDraft } from "@/components/ui/amount-draft";
import { ExchangeField } from "@/components/ui/exchange-field";
import { parseAmount } from "@/lib/account-writes";
import { currencyOptionsFor } from "@/lib/currency-pick";
import { quoteDirection } from "@/lib/exchange-quote";

import { SettingsCard } from "./parts";

const START_AMOUNT = "100";

// Intl rounds the way the shown result does (2.675 to 2.68); toFixed rounds the binary value down.
function plainFigure(value: number, decimals: number) {
    return new Intl.NumberFormat("en-US", {
        maximumFractionDigits: decimals,
        minimumFractionDigits: decimals,
        useGrouping: false,
    }).format(value);
}

export function CurrencyConverter({
    codes,
    rate,
}: {
    codes: readonly string[];
    rate: (code: string) => number | null;
}) {
    const { currency: text } = useIntlayer("dashboard-settings");
    const { locale } = useLocale();
    const priced = codes.flatMap((code) => {
        const perUsd = rate(code);
        return perUsd === null ? [] : [{ code, perUsd }];
    });
    const [first, following] = priced;
    const second = following ?? first;
    const [fromCode, setFromCode] = useState(first?.code ?? "");
    const [toCode, setToCode] = useState(second?.code ?? "");
    const [amountText, setAmountText] = useState(START_AMOUNT);
    const amountDraft = useAmountDraft();
    const [hand, setHand] = useState<{ from: string; pair: number; to: string } | null>(null);
    // The exact figure a swap moved to the result side, so swapping back never reprices from a rounded amount.
    const [held, setHeld] = useState<{ code: string; value: number } | null>(null);
    if (!first || !second) {
        return null;
    }
    const from = priced.find((each) => each.code === fromCode) ?? first;
    const to = priced.find((each) => each.code === toCode) ?? second;
    const same = from.code === to.code;
    const handPair = hand?.from === from.code && hand.to === to.code ? hand.pair : null;
    const officialPair = from.perUsd > 0 ? to.perUsd / from.perUsd : null;
    const pair = same ? 1 : (handPair ?? officialPair);
    const amount = amountText.trim() === "" ? null : parseAmount(amountText, decimalsFor(from.code));
    const options = currencyOptionsFor(
        priced.map(({ code }) => code),
        locale
    );
    const converted = amount === null || pair === null ? null : amount * pair;
    const result = held?.code === to.code ? held.value : converted;
    const pick = (set: (code: string) => void) => (code: string) => {
        setHand(null);
        setHeld(null);
        set(code);
    };
    const rated = (next: { from: string; pair: number; to: string } | null) => {
        setHand(next);
        setHeld(null);
    };
    return (
        <SettingsCard title={text.convert}>
            <div className="px-3 py-2">
                <ExchangeField
                    amount={{
                        code: from.code,
                        label: text.convertFrom.value,
                        onChange: (next) => {
                            setHeld(null);
                            setAmountText(next);
                        },
                        onDraft: amountDraft.report,
                        text: amountText,
                    }}
                    from={{
                        label: text.convertFrom.value,
                        onPick: pick(setFromCode),
                        options,
                        value: from.code,
                    }}
                    rate={
                        same
                            ? null
                            : {
                                  direction: quoteDirection(from.perUsd, to.perUsd),
                                  edited: handPair !== null,
                                  officialAmount:
                                      !amountDraft.pending && amount !== null && officialPair !== null
                                          ? amount * officialPair
                                          : null,
                                  officialPair,
                                  officialSource: "BCV",
                                  onPickSource: () => undefined,
                                  onRate: (next) => rated({ from: from.code, pair: next, to: to.code }),
                                  onReset: () => rated(null),
                                  pair,
                                  sourceCode: from.code,
                                  sourceLabel: "BCV",
                                  sourceOptions: [{ label: "BCV", value: "official" }],
                                  sourceValue: "official",
                                  targetCode: to.code,
                              }
                    }
                    result={{
                        code: to.code,
                        label: text.convertTo.value,
                        muted: same,
                        value: amountDraft.pending ? null : result,
                    }}
                    swap={{
                        label: text.convertSwap.value,
                        onSwap: () => {
                            // The shown result becomes the amount, so each leg keeps its figure.
                            if (result !== null) {
                                setAmountText(plainFigure(result, decimalsFor(to.code)));
                            }
                            setHeld(amount === null ? null : { code: from.code, value: amount });
                            setHand(handPair === null ? null : { from: to.code, pair: 1 / handPair, to: from.code });
                            setFromCode(to.code);
                            setToCode(from.code);
                        },
                    }}
                    to={{
                        label: text.convertTo.value,
                        onPick: pick(setToCode),
                        options,
                        value: to.code,
                    }}
                />
            </div>
        </SettingsCard>
    );
}
