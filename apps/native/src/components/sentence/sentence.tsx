import { createContext, use } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import Animated from "react-native-reanimated";

import { parseSentence } from "@/domain/sentence-template";

import { Text } from "../text";
import { cn } from "../tw";
import { clusterEntering } from "./sentence-motion";

interface SentenceStyle {
    ruleBottom: number;
    textClassName: string;
}

/** The form's face, a smaller one for short screens, and the wide form's larger one. */
export type SentenceSize = "compact" | "default" | "wide";

const SentenceTextContext = createContext<string | null>(null);
const SentenceRuleContext = createContext<number | null>(null);

export function useSentenceStyle(): SentenceStyle {
    const textClassName = use(SentenceTextContext);
    const ruleBottom = use(SentenceRuleContext);
    if (textClassName === null || ruleBottom === null) {
        throw new Error("A sentence part must render inside a <Sentence>");
    }
    return { ruleBottom, textClassName };
}

interface SentenceProps<TSlot extends string> {
    gapClassName?: string;
    /** A record over the union, not named children, so a forgotten slot is a type error rather than a missing fact. */
    slots: Readonly<Record<TSlot, ReactNode>>;
    size?: SentenceSize;
    template: string;
    textClassName?: string;
}

// `text-grammar` reaches only the template's connector words: every slot fill names its own colour.
const SENTENCE_FACES = {
    compact: {
        ruleBottom: 5,
        textClassName: "font-sans-medium text-[20px] leading-[29px] tracking-tight text-grammar",
    },
    default: {
        ruleBottom: 7,
        textClassName: "font-sans-medium text-[26px] leading-[38px] tracking-tight text-grammar",
    },
    wide: {
        ruleBottom: 10,
        textClassName: "font-sans-medium text-[36px] leading-[44px] tracking-tight text-grammar",
    },
} as const satisfies Record<SentenceSize, SentenceStyle>;

export function Sentence<TSlot extends string>({
    gapClassName = "gap-x-2",
    size = "default",
    slots,
    template,
    textClassName,
}: SentenceProps<TSlot>) {
    const clusters = parseSentence(template);
    const fills = new Map<string, ReactNode>(Object.entries(slots));
    const face = SENTENCE_FACES[size];
    const faceText = textClassName ?? face.textClassName;

    return (
        <SentenceRuleContext value={face.ruleBottom}>
            <SentenceTextContext value={faceText}>
                <View className={cn("flex-row flex-wrap items-baseline", gapClassName)}>
                    {clusters.map((cluster, index) => (
                        <Animated.View
                            className="shrink flex-row items-baseline"
                            entering={clusterEntering(index)}
                            key={`${index}:${cluster.atoms.map((atom) => atom.value).join(",")}`}
                        >
                            {cluster.atoms.map((atom, atomIndex) =>
                                atom.kind === "slot" ? (
                                    <View className="shrink" key={`${atomIndex}:${atom.value}`}>
                                        {fills.get(atom.value) ?? null}
                                    </View>
                                ) : (
                                    <Text className={faceText} key={`${atomIndex}:${atom.value}`}>
                                        {atom.value}
                                    </Text>
                                )
                            )}
                        </Animated.View>
                    ))}
                </View>
            </SentenceTextContext>
        </SentenceRuleContext>
    );
}
