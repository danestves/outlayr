import type { ReactNode } from "react";
import { View } from "react-native";

import { useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";

import { Sentence } from "../../sentence/sentence";
import type { SentenceSize } from "../../sentence/sentence";
import { SentenceBlank } from "../../sentence/sentence-blank";
import { SentenceInput } from "../../sentence/sentence-input";
import { SentenceToggle } from "../../sentence/sentence-toggle";
import { SentenceValue } from "../../sentence/sentence-value";
import type { SentenceFigure } from "../../sentence/sentence-value";
import { cn } from "../../tw";
import { CurrencyCode } from "./currency-code";
import { continueSentence } from "./slots";
import type {
    TransactionPeopleSlot,
    TransactionRateSlot,
    TransactionSentenceMark,
    TransactionSentenceSlot,
} from "./slots";

export interface TransactionSentenceLabels {
    account: { blank: string; field: string };
    amount: { blank: string; field: string };
    category: { blank: string; field: string };
    currency: { code: string | null; field: string };
    fee: { field: string };
    kind: { switchLabel: string; verb: string };
    merchant: { field: string; placeholder: string };
    optional: string;
    rate: { blank: string; converted: string; field: string; source: string };
    template: string;
    when: { field: string };
}

export interface TransactionMerchantField {
    maxLength: number;
    onChange: (next: string) => void;
    onSubmit: () => void;
}

export interface TransactionRateClause {
    converted: { amount: number; text: string } | null;
    flagged: boolean;
    missing: boolean;
    onConvertedPress: () => void;
    onSourcePress: () => void;
    shake: boolean;
    source: string;
    template: string;
}

export interface TransactionPaidViaClause {
    blank: string;
    field: string;
    onPress: () => void;
    template: string;
    value: string | null;
}

export interface TransactionPeopleClause {
    slots: Readonly<Record<TransactionPeopleSlot, ReactNode>>;
    template: string;
}

interface TransactionSentenceProps {
    account: string | null;
    accountTile?: ReactNode;
    activeSlot: TransactionSentenceMark | null;
    amount: string | null;
    /** Zero is a value, not a blank, so a filled amount can still be what holds the save back. */
    amountFigure?: SentenceFigure;
    amountFlagged?: boolean;
    amountShake?: boolean;
    category: string | null;
    categoryFlagged: boolean;
    categoryPending: boolean;
    categoryShake: boolean;
    categoryTile?: ReactNode;
    fee: string | null;
    labels: TransactionSentenceLabels;
    merchant: string | null;
    /** Set while the name is the step: the slot becomes the field the keyboard types into. */
    merchantField?: TransactionMerchantField;
    merchantTile?: ReactNode;
    onAccountPress: () => void;
    onAmountPress: () => void;
    onCategoryPress: () => void;
    onCurrencyPress: () => void;
    onFeePress: () => void;
    onKindPress: () => void;
    onMerchantPress: () => void;
    onWhenPress: () => void;
    paidVia?: TransactionPaidViaClause;
    people?: TransactionPeopleClause;
    rate?: TransactionRateClause;
    size?: SentenceSize;
    when: string;
    /** Today is the default, not an answer: drawn like an optional blank so it reads as changeable. */
    whenDefault?: boolean;
}

// The template decides where each slot sits, so this names the slots but never their order.
export function TransactionSentence({
    account,
    accountTile,
    activeSlot,
    amount,
    amountFigure,
    amountFlagged,
    amountShake,
    category,
    categoryFlagged,
    categoryPending,
    categoryShake,
    categoryTile,
    fee,
    labels,
    merchant,
    merchantField,
    merchantTile,
    onAccountPress,
    onAmountPress,
    onCategoryPress,
    onCurrencyPress,
    onFeePress,
    onKindPress,
    onMerchantPress,
    onWhenPress,
    paidVia,
    people,
    rate,
    size,
    when,
    whenDefault,
}: TransactionSentenceProps) {
    const largeText = useAccessibilityTextSize();
    let { template } = labels;
    if (rate !== undefined) {
        template = rate.missing ? `${template} ${rate.template}` : continueSentence(template, rate.template);
    }
    let merchantSlot: ReactNode;
    if (merchantField) {
        merchantSlot = (
            <SentenceInput
                accessibilityLabel={labels.merchant.field}
                maxLength={merchantField.maxLength}
                onChange={merchantField.onChange}
                onSubmit={merchantField.onSubmit}
                placeholder={labels.merchant.placeholder}
                value={merchant ?? ""}
            >
                {merchantTile}
            </SentenceInput>
        );
    } else if (merchant === null) {
        merchantSlot = (
            <SentenceBlank
                accessibilityLabel={labels.merchant.field}
                active={activeSlot === "merchant"}
                label={labels.merchant.placeholder}
                onPress={onMerchantPress}
                optional
                optionalHint={labels.optional}
            />
        );
    } else {
        merchantSlot = (
            <SentenceValue
                accessibilityLabel={labels.merchant.field}
                active={activeSlot === "merchant"}
                onPress={onMerchantPress}
                value={merchant}
            >
                {merchantTile}
            </SentenceValue>
        );
    }
    let paidViaSlot: ReactNode = null;
    if (paidVia !== undefined) {
        template = `${template} ${paidVia.template}`;
        paidViaSlot =
            paidVia.value === null ? (
                <SentenceBlank
                    accessibilityLabel={paidVia.field}
                    active={activeSlot === "paidVia"}
                    label={paidVia.blank}
                    onPress={paidVia.onPress}
                    optional
                    optionalHint={labels.optional}
                />
            ) : (
                <SentenceValue
                    accessibilityLabel={paidVia.field}
                    active={activeSlot === "paidVia"}
                    onPress={paidVia.onPress}
                    swapKey="paidVia"
                    value={paidVia.value}
                />
            );
    }
    if (people !== undefined) {
        template = `${template} ${people.template}`;
    }

    return (
        <Sentence<TransactionRateSlot | TransactionSentenceSlot | TransactionPeopleSlot | "paidVia" | "rate">
            slots={{
                ...people?.slots,
                account:
                    account === null ? (
                        <SentenceBlank
                            accessibilityLabel={labels.account.field}
                            active={activeSlot === "account"}
                            label={labels.account.blank}
                            onPress={onAccountPress}
                            optional
                            optionalHint={labels.optional}
                        />
                    ) : (
                        <SentenceValue
                            accessibilityLabel={labels.account.field}
                            active={activeSlot === "account"}
                            onPress={onAccountPress}
                            value={account}
                        >
                            {accountTile}
                        </SentenceValue>
                    ),
                amount: (
                    <View className={cn("flex-row items-baseline gap-1.5", largeText && "flex-wrap")}>
                        {amount === null ? (
                            <SentenceBlank
                                accessibilityLabel={labels.amount.field}
                                active={activeSlot === "amount"}
                                flagged={amountFlagged}
                                label={labels.amount.blank}
                                onPress={onAmountPress}
                                shake={amountShake}
                            />
                        ) : (
                            <SentenceValue
                                accessibilityLabel={labels.amount.field}
                                active={activeSlot === "amount"}
                                figure={amountFigure}
                                flagged={amountFlagged}
                                onPress={onAmountPress}
                                shake={amountShake}
                                swapKey="amount"
                                value={amount}
                            />
                        )}
                        {labels.currency.code === null ? null : (
                            <CurrencyCode
                                accessibilityLabel={labels.currency.field}
                                code={labels.currency.code}
                                onPress={onCurrencyPress}
                            />
                        )}
                        {fee === null ? null : (
                            <SentenceValue
                                accessibilityLabel={labels.fee.field}
                                active={activeSlot === "fee"}
                                onPress={onFeePress}
                                swapKey="fee"
                                value={fee}
                            />
                        )}
                    </View>
                ),
                category:
                    category === null ? (
                        <SentenceBlank
                            accessibilityLabel={labels.category.field}
                            active={activeSlot === "category"}
                            flagged={categoryFlagged}
                            label={labels.category.blank}
                            onPress={onCategoryPress}
                            shake={categoryShake}
                        />
                    ) : (
                        <SentenceValue
                            accessibilityLabel={labels.category.field}
                            active={activeSlot === "category"}
                            flagged={categoryFlagged}
                            onPress={onCategoryPress}
                            pending={categoryPending}
                            shake={categoryShake}
                            value={category}
                        >
                            {categoryTile}
                        </SentenceValue>
                    ),
                count: people?.slots.count ?? null,
                converted:
                    rate?.converted == null ? null : (
                        <SentenceValue
                            accessibilityLabel={labels.rate.converted}
                            active={activeSlot === "converted"}
                            figure={{ amount: rate.converted.amount, code: "USD" }}
                            onPress={rate.onConvertedPress}
                            swapKey="converted"
                            value={rate.converted.text}
                        />
                    ),
                kind: (
                    <SentenceToggle
                        accessibilityLabel={labels.kind.switchLabel}
                        onPress={onKindPress}
                        value={labels.kind.verb}
                    />
                ),
                merchant: merchantSlot,
                mine: people?.slots.mine ?? null,
                paidVia: paidViaSlot,
                rate:
                    rate === undefined ? null : (
                        <SentenceBlank
                            accessibilityLabel={labels.rate.field}
                            active={activeSlot === "rateSource"}
                            flagged={rate.flagged}
                            label={labels.rate.blank}
                            onPress={rate.onSourcePress}
                            shake={rate.shake}
                        />
                    ),
                rateSource:
                    rate === undefined ? null : (
                        <SentenceValue
                            accessibilityLabel={labels.rate.source}
                            active={activeSlot === "rateSource"}
                            flagged={rate.flagged}
                            onPress={rate.onSourcePress}
                            shake={rate.shake}
                            value={rate.source}
                        />
                    ),
                when: whenDefault ? (
                    <SentenceBlank
                        accessibilityLabel={labels.when.field}
                        active={activeSlot === "when"}
                        label={when}
                        onPress={onWhenPress}
                        optional
                    />
                ) : (
                    <SentenceValue
                        accessibilityLabel={labels.when.field}
                        active={activeSlot === "when"}
                        onPress={onWhenPress}
                        value={when}
                    />
                ),
            }}
            size={size}
            template={template}
        />
    );
}
