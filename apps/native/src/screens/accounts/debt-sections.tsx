import {
    Button,
    Divider,
    HStack,
    Image,
    Menu,
    RNHostView,
    Section,
    Spacer,
    Text as SwiftText,
    VStack,
} from "@expo/ui/swift-ui";
import {
    accessibilityAddTraits,
    accessibilityElement,
    accessibilityLabel,
    accessibilityValue,
    background,
    fixedSize,
    font,
    foregroundStyle,
    frame,
    lineLimit,
    listRowBackground,
    minimumScaleFactor,
    monospacedDigit,
    onTapGesture,
    overlay,
} from "@expo/ui/swift-ui/modifiers";
import { useRouter } from "expo-router";
import { use, useState } from "react";
import { View } from "react-native";

import { AccountTile } from "@/components/account-tile";
import { AmountsHiddenContext } from "@/components/amount-text";
import { Eyebrow, PARENT_TILE } from "@/components/category-list-chrome";
import { LABEL, PARENT_NAME } from "@/components/category-list-swift";
import { groupedRows } from "@/components/native/styles";
import { useDisplaySettings } from "@/contexts/display-settings-context";
import type { DebtsScreenOverview, useDebtsOverview } from "@/data/debts";
import type { PayoffLine } from "@/data/payoff-plans";
import { useNow } from "@/data/use-now";
import { formatSignedAmount } from "@/domain/account-display";
import { useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";
import { useLanguage, useTranslation } from "@/i18n/context";
import { hitArea, outline } from "@/lib/swift-ui-geometry";
import { useListSelection } from "@/navigation/list-detail";
import { debtSubtitle, dueStripWording, payoffRowWording } from "@/screens/debts/debts-wording";
import { PayoffBar } from "@/screens/debts/payoff-line";
import { useNewDebtItems } from "@/screens/debts/use-new-debt-items";
import { TILE_WASH_OPACITY, withAlpha } from "@/theme/shade";
import { useColors } from "@/theme/use-colors";
import type { ThemeColors } from "@/theme/use-colors";

import { InstallmentSection } from "./installment-list";
import { withoutInstallmentApps } from "./installment-rows";
import { PushedDebts } from "./pushed-debts";

type DebtListRow = DebtsScreenOverview["youOwe"][number];

interface SectionsProps {
    currency: string;
    debts: ReturnType<typeof useDebtsOverview>;
}

const TOTAL_LABEL = font({ design: "rounded", textStyle: "subheadline" });
const TOTAL = font({ design: "rounded", textStyle: "title2", weight: "semibold" });
const SUBTITLE = font({ design: "rounded", textStyle: "subheadline" });
const AMOUNT = font({ design: "rounded", textStyle: "subheadline", weight: "medium" });
const APPROX = font({ design: "rounded", textStyle: "caption", weight: "semibold" });
const CHEVRON = font({ design: "rounded", textStyle: "footnote", weight: "semibold" });
const PLAN_DATE = font({ design: "rounded", textStyle: "footnote" });
const ADD_GLYPH = font({ design: "rounded", textStyle: "body", weight: "semibold" });
const TILE_RADIUS = 10;
const TOTAL_MIN_SCALE = 0.6;

export function LedgerTotals({ currency, debts }: SectionsProps) {
    const t = useTranslation();
    const colors = useColors();
    const { language } = useLanguage();
    const { showCents } = useDisplaySettings().state;
    const stacked = useAccessibilityTextSize();
    const format = (amount: number) => formatSignedAmount(amount, currency, showCents, language);
    const total = (label: string, amount: number) => (
        <VStack
            alignment="leading"
            modifiers={[accessibilityElement("combine"), accessibilityLabel(label), accessibilityValue(format(amount))]}
            spacing={2}
        >
            <SwiftText modifiers={[TOTAL_LABEL, foregroundStyle(colors.muted)]}>{label}</SwiftText>
            <SwiftText
                modifiers={[
                    TOTAL,
                    monospacedDigit(),
                    lineLimit(1),
                    minimumScaleFactor(TOTAL_MIN_SCALE),
                    foregroundStyle(LABEL),
                ]}
            >
                {format(amount)}
            </SwiftText>
        </VStack>
    );
    const line = (label: string, amount: number) =>
        stacked ? (
            <VStack
                alignment="leading"
                modifiers={[
                    accessibilityElement("combine"),
                    accessibilityLabel(label),
                    accessibilityValue(format(amount)),
                ]}
                spacing={2}
            >
                <SwiftText modifiers={[SUBTITLE, foregroundStyle(colors.muted)]}>{label}</SwiftText>
                <SwiftText modifiers={[AMOUNT, monospacedDigit(), lineLimit(1), fixedSize(), foregroundStyle(LABEL)]}>
                    {format(amount)}
                </SwiftText>
            </VStack>
        ) : (
            <HStack
                modifiers={[
                    accessibilityElement("combine"),
                    accessibilityLabel(label),
                    accessibilityValue(format(amount)),
                ]}
                spacing={4}
            >
                <SwiftText modifiers={[SUBTITLE, foregroundStyle(colors.muted)]}>{label}</SwiftText>
                <Spacer />
                <SwiftText modifiers={[AMOUNT, monospacedDigit(), lineLimit(1), fixedSize(), foregroundStyle(LABEL)]}>
                    {format(amount)}
                </SwiftText>
            </HStack>
        );

    return (
        <Section modifiers={[groupedRows(colors)]}>
            <VStack
                alignment="leading"
                modifiers={[frame({ alignment: "leading", maxWidth: Number.POSITIVE_INFINITY })]}
                spacing={8}
            >
                {total(t("accounts.totals.inAccounts"), debts.inAccounts)}
                <Divider modifiers={[overlay({ color: withAlpha(colors.foreground, 0.08) })]} />
                <VStack alignment="leading" spacing={2}>
                    {debts.owedToYouTotal > 0 ? line(t("accounts.totals.owedToYou"), debts.owedToYouTotal) : null}
                    {line(t("accounts.totals.owe"), debts.youOweTotal)}
                </VStack>
            </VStack>
            {debts.exact && debts.assetsExact ? null : (
                <SwiftText modifiers={[APPROX, foregroundStyle(colors.subtle)]}>{`${currency}?`}</SwiftText>
            )}
            {debts.due === null ? null : (
                <DueRow
                    colors={colors}
                    currency={currency}
                    due={debts.due}
                    format={format}
                    wording={dueStripWording(debts.due, debts, { language, t })}
                />
            )}
        </Section>
    );
}

/** Every row opens its account, which for a person is the person detail. */
export function DebtSections({ currency, debts }: SectionsProps) {
    const router = useRouter();
    const t = useTranslation();
    const colors = useColors();
    const { language } = useLanguage();
    const { showCents } = useDisplaySettings().state;
    const hidden = use(AmountsHiddenContext);
    const nowMs = useNow();
    const [settledOpen, setSettledOpen] = useState(false);
    const rowGround = groupedRows(colors);
    const format = (amount: number) => formatSignedAmount(amount, currency, showCents, language);

    const open = (id: string) => router.push({ params: { accountId: id }, pathname: "/accounts/[accountId]" });

    const wording = { currency, language, showCents, t };
    const tones = { due: colors.tint, income: colors.income, muted: colors.muted, overdue: colors.expense };
    const row = (item: DebtListRow) => {
        const subtitle = debtSubtitle(item, debts, wording);
        const line = debts.payoff.get(item.id);
        const plan = payoffRowWording(item, line, currency, hidden, nowMs, wording);
        const paidOff = subtitle.text === null && plan !== null && "paidOff" in plan ? plan.paidOff : null;
        return (
            <DebtRow
                colors={colors}
                currency={currency}
                format={format}
                key={item.id}
                onOpen={open}
                plan={line && plan && "date" in plan ? { ...plan, line } : null}
                row={item}
                subtitle={paidOff ?? subtitle.text}
                subtitleColor={paidOff === null ? tones[subtitle.tone] : colors.income}
            />
        );
    };
    const cards = withoutInstallmentApps(
        debts.youOwe.filter((item) => item.kind === "liability"),
        debts.installments
    );
    const people = [...debts.youOwe.filter((item) => item.kind === "person"), ...debts.owedToYou];

    return (
        <>
            <PushedDebts currency={currency} />
            <Section header={<Eyebrow colors={colors}>{t("debts.title")}</Eyebrow>} modifiers={[rowGround]}>
                {cards.map(row)}
                <AddDebtRow colors={colors} />
            </Section>
            <InstallmentSection debts={debts} />
            {people.length > 0 ? (
                <Section
                    header={<Eyebrow colors={colors}>{t("accounts.section.people")}</Eyebrow>}
                    modifiers={[rowGround]}
                >
                    {people.map(row)}
                </Section>
            ) : null}
            {debts.settled.length > 0 ? (
                <Section modifiers={[rowGround]}>
                    <HStack
                        modifiers={[
                            hitArea(outline.rectangle()),
                            onTapGesture(() => setSettledOpen((current) => !current)),
                            accessibilityElement("combine"),
                            accessibilityAddTraits(["isButton"]),
                        ]}
                        spacing={12}
                    >
                        <SwiftText modifiers={[foregroundStyle(colors.muted)]}>
                            {t("debts.settled", { count: debts.settled.length })}
                        </SwiftText>
                        <Spacer />
                        <Image
                            color={colors.muted}
                            modifiers={[CHEVRON]}
                            systemName={settledOpen ? "chevron.down" : "chevron.right"}
                        />
                    </HStack>
                    {settledOpen ? debts.settled.map(row) : null}
                </Section>
            ) : null}
        </>
    );
}

function AddDebtRow({ colors }: { colors: ThemeColors }) {
    const t = useTranslation();
    const items = useNewDebtItems();

    return (
        <Menu
            label={
                <HStack modifiers={[hitArea(outline.rectangle())]} spacing={12}>
                    <Image
                        color={colors.tint}
                        modifiers={[
                            ADD_GLYPH,
                            frame({ height: PARENT_TILE, width: PARENT_TILE }),
                            background(
                                withAlpha(colors.tint, TILE_WASH_OPACITY),
                                outline.roundedRectangle({ cornerRadius: TILE_RADIUS })
                            ),
                        ]}
                        systemName="plus"
                    />
                    <VStack alignment="leading" spacing={1}>
                        <SwiftText modifiers={[PARENT_NAME, lineLimit(1), foregroundStyle(colors.tint)]}>
                            {t("debts.add.prompt")}
                        </SwiftText>
                        <SwiftText modifiers={[SUBTITLE, lineLimit(2), foregroundStyle(colors.muted)]}>
                            {t("debts.add.hint")}
                        </SwiftText>
                    </VStack>
                    <Spacer />
                </HStack>
            }
        >
            {items.map((item) => (
                <Button key={item.id} label={item.label} onPress={item.onPress} systemImage={item.icon} />
            ))}
        </Menu>
    );
}

interface DueRowProps {
    colors: ThemeColors;
    currency: string;
    due: NonNullable<DebtsScreenOverview["due"]>;
    format: (amount: number) => string;
    wording: ReturnType<typeof dueStripWording>;
}

function DueRow({ colors, currency, due, format, wording: { overdue, summary, title } }: DueRowProps) {
    return (
        <HStack
            modifiers={[
                accessibilityElement("combine"),
                accessibilityLabel(`${title}, ${summary}`),
                accessibilityValue(format(due.total)),
            ]}
            spacing={12}
        >
            <VStack alignment="leading" spacing={2}>
                <SwiftText modifiers={[TOTAL_LABEL, foregroundStyle(colors.muted)]}>{title}</SwiftText>
                <SwiftText modifiers={[SUBTITLE, lineLimit(2), foregroundStyle(overdue ? colors.expense : LABEL)]}>
                    {summary}
                </SwiftText>
            </VStack>
            <Spacer />
            {due.exact ? null : (
                <SwiftText modifiers={[APPROX, foregroundStyle(colors.subtle)]}>{`${currency}?`}</SwiftText>
            )}
            <SwiftText modifiers={[AMOUNT, monospacedDigit(), lineLimit(1), foregroundStyle(LABEL)]}>
                {format(due.total)}
            </SwiftText>
        </HStack>
    );
}

interface DebtRowProps {
    colors: ThemeColors;
    currency: string;
    format: (amount: number) => string;
    onOpen: (id: string) => void;
    plan: { a11y: string; date: string; line: PayoffLine; overdue: boolean } | null;
    row: DebtListRow;
    subtitle: string | null;
    subtitleColor: string;
}

function DebtRow({ colors, currency, format, onOpen, plan, row, subtitle, subtitleColor }: DebtRowProps) {
    const { account } = row;
    const selection = useListSelection();
    const selected = selection !== null && selection.selectedId === account.id;
    const stacked = useAccessibilityTextSize();
    const label = [account.name, plan?.a11y, subtitle].filter(Boolean).join(", ");
    const amount = (
        <>
            {row.exact ? null : (
                <SwiftText modifiers={[APPROX, foregroundStyle(colors.subtle)]}>{`${currency}?`}</SwiftText>
            )}
            <SwiftText modifiers={[AMOUNT, monospacedDigit(), lineLimit(1), fixedSize(), foregroundStyle(LABEL)]}>
                {format(Math.abs(row.amount))}
            </SwiftText>
        </>
    );

    return (
        <HStack
            modifiers={[
                hitArea(outline.rectangle()),
                ...(selected ? [listRowBackground(colors.surfaceSecondary)] : []),
                onTapGesture(() => (selection === null ? onOpen(account.id) : selection.select(account.id))),
                accessibilityElement("combine"),
                accessibilityAddTraits(selected ? ["isButton", "isSelected"] : ["isButton"]),
                accessibilityLabel(label),
                accessibilityValue(format(Math.abs(row.amount))),
            ]}
            spacing={12}
        >
            <RNHostView matchContents>
                <View style={{ height: PARENT_TILE, width: PARENT_TILE }}>
                    <AccountTile account={account} size={PARENT_TILE} />
                </View>
            </RNHostView>
            <VStack alignment="leading" spacing={1}>
                <SwiftText modifiers={[PARENT_NAME, ...(stacked ? [] : [lineLimit(2)]), foregroundStyle(LABEL)]}>
                    {account.name}
                </SwiftText>
                {stacked ? <HStack spacing={6}>{amount}</HStack> : null}
                {plan === null ? null : (
                    <HStack modifiers={[frame({ maxWidth: Number.POSITIVE_INFINITY })]} spacing={8}>
                        <RNHostView matchContents={{ vertical: true }}>
                            <View>
                                <PayoffBar line={plan.line} />
                            </View>
                        </RNHostView>
                        <SwiftText
                            modifiers={[
                                PLAN_DATE,
                                monospacedDigit(),
                                lineLimit(1),
                                foregroundStyle(plan.overdue ? colors.expense : colors.muted),
                            ]}
                        >
                            {plan.date}
                        </SwiftText>
                    </HStack>
                )}
                {subtitle === null ? null : (
                    <SwiftText modifiers={[SUBTITLE, lineLimit(2), foregroundStyle(subtitleColor)]}>
                        {subtitle}
                    </SwiftText>
                )}
            </VStack>
            <Spacer />
            {stacked ? null : amount}
            {selection === null ? (
                <Image color={colors.muted} modifiers={[CHEVRON]} systemName="chevron.right" />
            ) : null}
        </HStack>
    );
}
