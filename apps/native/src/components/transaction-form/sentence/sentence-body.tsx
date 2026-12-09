import type { ReactNode } from "react";
import { View } from "react-native";
import Animated from "react-native-reanimated";

import type { SentenceSize } from "../../sentence/sentence";
import { revealEntering } from "../../sentence/sentence-motion";
import type { SentenceFigure } from "../../sentence/sentence-value";
import { FontScaleCapContext } from "../../text";
import { FactChips } from "./fact-chips";
import type { SentenceFactKey, SentenceVerb } from "./fact-glyphs";
import type { TransactionSentenceMark } from "./slots";
import { TransactionSentence } from "./transaction-sentence";
import type {
    TransactionMerchantField,
    TransactionPaidViaClause,
    TransactionPeopleClause,
    TransactionRateClause,
    TransactionSentenceLabels,
} from "./transaction-sentence";

// Just above the first accessibility size: any larger leaves a phone one word a line.
const FONT_SCALE_CAP = 1.8;

const REST_FACTS: ReadonlySet<SentenceFactKey> = new Set(["repeat", "tags"]);

interface SentenceBodyProps {
    account: string | null;
    accountTile?: ReactNode;
    activeSlot?: TransactionSentenceMark | null;
    amount: string | null;
    amountFigure?: SentenceFigure;
    amountFlagged?: boolean;
    amountShake?: boolean;
    category: string | null;
    categoryFlagged: boolean;
    categoryPending: boolean;
    categoryShake: boolean;
    categoryTile?: ReactNode;
    /** iPad's left column: less space on top, and the chips on one scrolling row. */
    column?: boolean;
    /** `RNHostView matchContents` sizes an unconstrained child against the screen, so the sentence needs its box. */
    contentWidth: number;
    feeLine?: ReactNode;
    extras: readonly string[];
    fee: string | null;
    labels: TransactionSentenceLabels;
    merchant: string | null;
    merchantField?: TransactionMerchantField;
    merchantTile?: ReactNode;
    moveNote?: string;
    onAccountPress: () => void;
    coach?: ReactNode;
    onAmountPress: () => void;
    onCategoryPress: () => void;
    onCurrencyPress: () => void;
    onFeePress: () => void;
    onKindPress: () => void;
    onLayout?: (height: number) => void;
    onMerchantPress: () => void;
    onWhenPress: () => void;
    paidVia?: TransactionPaidViaClause;
    people?: TransactionPeopleClause;
    rate?: TransactionRateClause;
    rest?: { addAccessibilityLabel: string; addLabel: string; onWake: () => void };
    size?: SentenceSize;
    verbs: readonly SentenceVerb[];
    when: string;
    whenDefault?: boolean;
}

export function TransactionSentenceBody({
    account,
    accountTile,
    activeSlot = null,
    amount,
    amountFigure,
    amountFlagged,
    amountShake,
    category,
    categoryFlagged,
    categoryPending,
    categoryShake,
    categoryTile,
    coach,
    column = false,
    contentWidth,
    extras,
    fee,
    feeLine,
    labels,
    merchant,
    merchantField,
    merchantTile,
    moveNote,
    onAccountPress,
    onAmountPress,
    onCategoryPress,
    onCurrencyPress,
    onFeePress,
    onKindPress,
    onLayout,
    onMerchantPress,
    onWhenPress,
    paidVia,
    people,
    rate,
    rest,
    size,
    verbs,
    when,
    whenDefault,
}: SentenceBodyProps) {
    const chips: readonly SentenceVerb[] =
        rest === undefined
            ? verbs
            : [
                  ...verbs
                      .filter((verb) => verb.active && REST_FACTS.has(verb.key))
                      .map((verb) => ({
                          ...verb,
                          onPress: () => {
                              rest.onWake();
                              verb.onPress();
                          },
                          onRemove: undefined,
                      })),
                  {
                      accessibilityLabel: rest.addAccessibilityLabel,
                      active: false,
                      key: "add",
                      label: rest.addLabel,
                      onPress: rest.onWake,
                  },
              ];

    return (
        <View
            className={column ? "pt-1" : "pt-8"}
            onLayout={(event) => onLayout?.(event.nativeEvent.layout.height)}
            style={{ width: contentWidth }}
        >
            <FontScaleCapContext value={FONT_SCALE_CAP}>
                <TransactionSentence
                    account={account}
                    accountTile={accountTile}
                    activeSlot={activeSlot}
                    amount={amount}
                    amountFigure={amountFigure}
                    amountFlagged={amountFlagged}
                    amountShake={amountShake}
                    category={category}
                    categoryFlagged={categoryFlagged}
                    categoryPending={categoryPending}
                    categoryShake={categoryShake}
                    categoryTile={categoryTile}
                    fee={fee}
                    labels={labels}
                    merchant={merchant}
                    merchantField={merchantField}
                    merchantTile={merchantTile}
                    onAccountPress={onAccountPress}
                    onAmountPress={onAmountPress}
                    onCategoryPress={onCategoryPress}
                    onCurrencyPress={onCurrencyPress}
                    onFeePress={onFeePress}
                    onKindPress={onKindPress}
                    onMerchantPress={onMerchantPress}
                    onWhenPress={onWhenPress}
                    paidVia={paidVia}
                    people={people}
                    rate={rate}
                    size={size}
                    when={when}
                    whenDefault={whenDefault}
                />
            </FontScaleCapContext>

            {moveNote === undefined ? null : (
                <Animated.Text className="text-muted text-subtitle mt-5" entering={revealEntering()}>
                    {moveNote}
                </Animated.Text>
            )}

            {feeLine === undefined ? null : (
                <Animated.View className="mt-5" entering={revealEntering()}>
                    {feeLine}
                </Animated.View>
            )}

            {extras.length > 0 ? (
                <View className="mt-5 gap-1">
                    {extras.map((extra) => (
                        <Animated.Text className="text-muted text-subtitle" entering={revealEntering()} key={extra}>
                            {extra}
                        </Animated.Text>
                    ))}
                </View>
            ) : null}

            {coach === undefined ? null : (
                <Animated.View className="mt-5" entering={revealEntering()}>
                    {coach}
                </Animated.View>
            )}

            <FactChips chips={chips} oneRow={column} />
        </View>
    );
}
