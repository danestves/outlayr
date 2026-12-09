import ArrowRight01Icon from "@hugeicons-pro/core-stroke-rounded/ArrowRight01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

import { MonoLabel } from "@/components/mono-label";
import { Text } from "@/components/text";
import { cn } from "@/components/tw";
import { WidgetCard } from "@/components/widget-card";
import { useColors } from "@/theme/use-colors";

/** The wide look: a hairline instead of card chrome, with the card itself as the tap target. */
export type AnswerCardFlat = "grid" | "stack";

interface AnswerCardProps {
    children?: ReactNode;
    evidence?: string;
    flat?: AnswerCardFlat;
    kicker: string;
    kickerClass?: string;
    onSee?: () => void;
    seeLabel?: string;
    title: string;
}

function CardBody({
    children,
    evidence,
    kicker,
    kickerClass,
    title,
    titleLines,
}: Omit<AnswerCardProps, "flat" | "onSee" | "seeLabel"> & { titleLines?: number }) {
    return (
        <>
            <MonoLabel className={kickerClass} numberOfLines={1}>
                {kicker}
            </MonoLabel>
            <Text
                accessibilityRole="header"
                className="font-sans-bold text-headline text-foreground pt-2"
                numberOfLines={titleLines}
            >
                {title}
            </Text>
            {evidence ? <Text className="text-caption text-muted pt-1">{evidence}</Text> : null}
            {children ? <View className="pt-3">{children}</View> : null}
        </>
    );
}

export function AnswerCard({ children, evidence, flat, kicker, kickerClass, onSee, seeLabel, title }: AnswerCardProps) {
    const colors = useColors();
    if (flat) {
        return (
            <Pressable
                accessibilityRole={onSee ? "button" : undefined}
                className={cn(
                    "active:opacity-60",
                    flat === "grid" ? "border-border flex-1 border-t pt-3 pb-3" : "pb-3"
                )}
                onPress={onSee}
            >
                <CardBody evidence={evidence} kicker={kicker} kickerClass={kickerClass} title={title} titleLines={2}>
                    {children}
                </CardBody>
            </Pressable>
        );
    }
    return (
        <WidgetCard className="p-4">
            <CardBody evidence={evidence} kicker={kicker} kickerClass={kickerClass} title={title}>
                {children}
            </CardBody>
            {onSee && seeLabel ? (
                <Pressable
                    accessibilityRole="button"
                    className="border-border mt-3 flex-row items-center justify-between border-t pt-3 active:opacity-60"
                    onPress={onSee}
                >
                    <Text className="font-sans-medium text-subtitle text-foreground flex-1" numberOfLines={1}>
                        {seeLabel}
                    </Text>
                    <HugeiconsIcon color={colors.muted} icon={ArrowRight01Icon} size={16} strokeWidth={2.2} />
                </Pressable>
            ) : null}
        </WidgetCard>
    );
}
