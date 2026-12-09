import PlusSignIcon from "@hugeicons-pro/core-stroke-rounded/PlusSignIcon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import type { ReactNode } from "react";
import { Pressable, ScrollView } from "react-native";

import { CategoryIconTile } from "@/components/category-icon-tile";
import { Text } from "@/components/text";
import type { Category, CategoryWithChildren } from "@/data/categories-core";
import { useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";
import { useTranslation } from "@/i18n/context";
import { useScreenSize } from "@/navigation/screen-frame";
import { withAlpha } from "@/theme/shade";
import { useColors } from "@/theme/use-colors";

import { StageOptionRow } from "./stage-options";
import type { StageOptionItem } from "./stage-options";

// Four rows of 38pt pills with 8pt gaps. Past that the options scroll inside the step, or the docked stage would
// push the sentence off the screen.
const MAX_LIST_HEIGHT = 176;

const TILE = 22;

const WIDE_TILE = 34;

const WIDE_ROW_HEIGHT = 52;

const WIDE_COLUMN_GAP = 16;

const WIDE_ROW_GAP = 8;

/** Below this, as in iPad's left column, two columns cut most names short. */
const TWO_COLUMN_MIN_WIDTH = 380;

const SELECTED_ALPHA = 0.13;

const CRUMB = " › ";

// No category id can collide: they are uuids.
const CREATE_OPTION = "__create__";

interface FlatCategory {
    category: Category;
    label: string;
}

// A row of pills has no disclosure, so a child states its holder inline: two leaves called "Coffee" would otherwise
// be the same pill twice.
function flattenCategories(categories: readonly CategoryWithChildren[]): FlatCategory[] {
    const flat: FlatCategory[] = [];
    for (const parent of categories) {
        flat.push({ category: parent, label: parent.name ?? "" });
        for (const child of parent.children) {
            flat.push({ category: child, label: `${parent.name ?? ""}${CRUMB}${child.name ?? ""}` });
        }
    }
    return flat;
}

interface StepCategoryProps {
    categories: readonly CategoryWithChildren[];
    onCreate?: () => void;
    onSelect: (category: Category) => void;
    selectedId: string | null;
    wide?: boolean;
}

export function StepCategory({ categories, onCreate, onSelect, selectedId, wide = false }: StepCategoryProps) {
    const t = useTranslation();
    const { income: incomeColor, muted, tint } = useColors();
    const largeText = useAccessibilityTextSize();
    const { width: paneWidth } = useScreenSize();
    const flat = flattenCategories(categories);

    const pick = (id: string) => {
        if (id === CREATE_OPTION) {
            onCreate?.();
            return;
        }
        const picked = flat.find((entry) => entry.category.id === id);
        if (picked) {
            onSelect(picked.category);
        }
    };

    if (wide) {
        const oneColumn = paneWidth < TWO_COLUMN_MIN_WIDTH;
        const columnWidth = oneColumn ? paneWidth : Math.floor((paneWidth - WIDE_COLUMN_GAP) / 2);
        const row = (id: string, label: string, leading: ReactNode, selected: boolean) => (
            <Pressable
                accessibilityLabel={label}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                className="flex-row items-center gap-3 rounded-2xl px-3 active:opacity-60"
                key={id}
                onPress={() => pick(id)}
                style={{
                    backgroundColor: selected ? withAlpha(tint, SELECTED_ALPHA) : undefined,
                    height: WIDE_ROW_HEIGHT,
                    width: columnWidth,
                }}
            >
                {leading}
                <Text className="text-subtitle text-foreground shrink" numberOfLines={1}>
                    {label}
                </Text>
            </Pressable>
        );

        return (
            <ScrollView
                contentContainerStyle={{
                    columnGap: WIDE_COLUMN_GAP,
                    flexDirection: "row",
                    flexWrap: "wrap",
                    rowGap: oneColumn ? 0 : WIDE_ROW_GAP,
                }}
                keyboardShouldPersistTaps="handled"
                nestedScrollEnabled
                showsVerticalScrollIndicator={false}
                style={{ flex: 1 }}
                testID="stage-categories"
            >
                {flat.map(({ category, label }) =>
                    row(
                        category.id,
                        label,
                        <CategoryIconTile
                            color={category.income ? incomeColor : (category.color ?? muted)}
                            emoji={category.emoji}
                            icon={category.icon}
                            radius={10}
                            size={WIDE_TILE}
                            type="solid"
                        />,
                        category.id === selectedId
                    )
                )}
                {onCreate
                    ? row(
                          CREATE_OPTION,
                          t("categories.addCategory"),
                          <CategoryIconTile
                              color={tint}
                              future
                              glyph={plusGlyph}
                              icon={null}
                              radius={10}
                              size={WIDE_TILE}
                          />,
                          false
                      )
                    : null}
            </ScrollView>
        );
    }

    const options: StageOptionItem<string>[] = flat.map(({ category, label }) => ({
        id: category.id,
        label,
        leading: (
            <CategoryIconTile
                color={category.income ? incomeColor : (category.color ?? muted)}
                emoji={category.emoji}
                icon={category.icon}
                radius={6}
                size={TILE}
                type="solid"
            />
        ),
    }));
    if (onCreate) {
        options.push({ id: CREATE_OPTION, label: t("categories.addCategory") });
    }

    return (
        <ScrollView
            keyboardShouldPersistTaps="handled"
            // Android's edit form is a native sheet that claims every vertical drag unless the list opts in.
            nestedScrollEnabled
            scrollEnabled={!largeText}
            showsVerticalScrollIndicator={false}
            style={largeText ? undefined : { maxHeight: MAX_LIST_HEIGHT }}
            testID="stage-categories"
        >
            <StageOptionRow onSelect={pick} options={options} selectedId={selectedId} />
        </ScrollView>
    );
}

function plusGlyph({ color, size }: { color: string; size: number }) {
    return <HugeiconsIcon color={color} icon={PlusSignIcon} size={size} strokeWidth={2.4} />;
}
