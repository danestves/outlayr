import { Host } from "@expo/ui";
import {
    Button,
    HStack,
    Image,
    List,
    RNHostView,
    Section,
    Spacer,
    Text as SwiftText,
    SwipeActions,
    VStack,
} from "@expo/ui/swift-ui";
import {
    accessibilityAddTraits,
    accessibilityElement,
    accessibilityInputLabels,
    accessibilityLabel,
    accessibilityValue,
    font,
    foregroundStyle,
    fixedSize,
    frame,
    lineLimit,
    listRowBackground,
    listRowInsets,
    listRowSeparator,
    listSectionMargins,
    monospacedDigit,
    onTapGesture,
    tint,
} from "@expo/ui/swift-ui/modifiers";
import { isMultiCurrency } from "@outlayr/money/account-overview";
import { Stack, useRouter } from "expo-router";
import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";

import { CategoryIconTile } from "@/components/category-icon-tile";
import { Eyebrow, PARENT_TILE } from "@/components/category-list-chrome";
import { LABEL, PARENT_NAME } from "@/components/category-list-swift";
import { EmptyState } from "@/components/empty-state";
import { Tile } from "@/components/empty-state-parts";
import { groupedList, groupedRows } from "@/components/native/styles";
import { useDisplaySettings } from "@/contexts/display-settings-context";
import { useAccountBalance } from "@/data/accounts";
import type { Account } from "@/data/accounts-core";
import { useNow } from "@/data/use-now";
import type { Database } from "@/db/client";
import { formatSignedAmount } from "@/domain/account-display";
import { useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";
import { useLanguage, useTranslation } from "@/i18n/context";
import { hitArea, outline } from "@/lib/swift-ui-geometry";
import { ListDetail, useListSelection } from "@/navigation/list-detail";
import { selectedOrFirst, useWideSplit } from "@/navigation/wide-split";
import { BalancesViewPicker, BalancesViewToggle } from "@/screens/balances/view-toggle";
import type { BalancesViewToggleProps } from "@/screens/balances/view-toggle";
import { useColors } from "@/theme/use-colors";
import type { ThemeColors } from "@/theme/use-colors";

import { useSortMenu } from "./add-menu";
import { listCheckedWording } from "./checked-wording";
import { DebtSections, LedgerTotals } from "./debt-sections";
import { AccountDetail } from "./detail";
import { GoalsSection } from "./goals-section";
import { withoutInstallmentApps } from "./installment-rows";
import { useAccountList } from "./use-account-list";

const SUBTITLE = font({
    design: "rounded",
    textStyle: "subheadline",
});
const AMOUNT = font({
    design: "rounded",
    textStyle: "subheadline",
    weight: "medium",
});
const APPROX = font({
    design: "rounded",
    textStyle: "caption",
    weight: "semibold",
});
const CHEVRON = font({
    design: "rounded",
    textStyle: "footnote",
    weight: "semibold",
});

const TOGGLE_MARGIN = listSectionMargins({ edges: "top", length: 0 });
const TOGGLE_ROW = [listRowInsets({ bottom: 0, leading: 0, top: 0, trailing: 0 }), listRowSeparator("hidden")];

interface AccountsProps {
    addMenu: ReactNode;
    onAddGoal: () => void;
    onSelect: (id: string) => void;
    selectedId: string | null;
    toggle: BalancesViewToggleProps;
}

/** The Accounts view of Balances: money held, owed and saved toward goals. */
export function Accounts({ addMenu, onAddGoal, onSelect, selectedId, toggle }: AccountsProps) {
    const router = useRouter();
    const t = useTranslation();
    const colors = useColors();
    const wide = useWideSplit();
    const {
        archivedCount,
        assets,
        census,
        currency,
        db,
        debts,
        deleteAccount,
        empty,
        goals,
        openDetail,
        openGoal,
        rows,
    } = useAccountList();
    const sortMenu = useSortMenu(rows.length);
    const rowGround = groupedRows(colors);
    // The order the list draws: assets, then the debt cards, then people. Everything else leads elsewhere.
    const selectableIds = [
        ...assets.map((account) => account.id),
        ...withoutInstallmentApps(
            debts.youOwe.filter((row) => row.kind === "liability"),
            debts.installments
        ).map((row) => row.account.id),
        ...debts.youOwe.filter((row) => row.kind === "person").map((row) => row.account.id),
        ...debts.owedToYou.map((row) => row.account.id),
        ...debts.settled.map((row) => row.account.id),
    ];
    const selected = wide ? selectedOrFirst(selectedId, selectableIds) : null;

    const list = (
        <>
            <Stack.Toolbar placement="right">
                {sortMenu}
                {addMenu}
            </Stack.Toolbar>
            {empty ? (
                <ScrollView
                    className="bg-background"
                    contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 20 }}
                    contentInsetAdjustmentBehavior="automatic"
                >
                    <BalancesViewToggle {...toggle} />
                    <EmptyState body={t("accounts.empty")} mark={<AccountsMark />} tier="takeover" />
                </ScrollView>
            ) : (
                <Host style={{ flex: 1 }} useViewportSizeMeasurement>
                    <List modifiers={groupedList(colors)}>
                        <Section modifiers={[listRowBackground(colors.groupedBackground), TOGGLE_MARGIN]}>
                            <HStack modifiers={TOGGLE_ROW}>
                                <BalancesViewPicker {...toggle} />
                            </HStack>
                        </Section>
                        <LedgerTotals currency={currency} debts={debts} />
                        {assets.length > 0 ? (
                            <Section header={<Eyebrow colors={colors}>{census}</Eyebrow>} modifiers={[rowGround]}>
                                {assets.map((account) => (
                                    <AccountRow
                                        account={account}
                                        colors={colors}
                                        db={db}
                                        key={account.id}
                                        onDelete={deleteAccount}
                                        onOpen={openDetail}
                                    />
                                ))}
                            </Section>
                        ) : null}
                        <DebtSections currency={currency} debts={debts} />
                        <GoalsSection currency={currency} goals={goals} onAdd={onAddGoal} onOpen={openGoal} />
                        {rows.length >= 2 ? (
                            <Section modifiers={[rowGround]}>
                                <HStack
                                    modifiers={[
                                        hitArea(outline.rectangle()),
                                        onTapGesture(() => router.push("/transactions/transfers/create")),
                                        accessibilityElement("combine"),
                                        accessibilityAddTraits(["isButton"]),
                                        accessibilityLabel(t("transfers.a11y.new")),
                                        accessibilityInputLabels([t("transfers.title"), t("transfers.a11y.new")]),
                                    ]}
                                    spacing={12}
                                >
                                    <Image color={colors.tint} size={18} systemName="arrow.left.arrow.right" />
                                    <SwiftText modifiers={[foregroundStyle(colors.tint)]}>
                                        {t("transfers.title")}
                                    </SwiftText>
                                    <Spacer />
                                </HStack>
                            </Section>
                        ) : null}
                        {archivedCount > 0 ? (
                            <Section modifiers={[rowGround]}>
                                <HStack
                                    modifiers={[
                                        hitArea(outline.rectangle()),
                                        onTapGesture(() => router.push("/accounts/archived")),
                                        accessibilityElement("combine"),
                                        accessibilityAddTraits(["isButton"]),
                                        accessibilityLabel(t("accounts.archived.title")),
                                        accessibilityValue(String(archivedCount)),
                                    ]}
                                    spacing={12}
                                >
                                    <Image color={colors.muted} size={18} systemName="archivebox" />
                                    <SwiftText modifiers={[foregroundStyle(LABEL)]}>
                                        {t("accounts.archived.title")}
                                    </SwiftText>
                                    <Spacer />
                                    <SwiftText modifiers={[AMOUNT, monospacedDigit(), foregroundStyle(colors.muted)]}>
                                        {String(archivedCount)}
                                    </SwiftText>
                                    <Image color={colors.muted} modifiers={[CHEVRON]} systemName="chevron.right" />
                                </HStack>
                            </Section>
                        ) : null}
                    </List>
                </Host>
            )}
        </>
    );

    if (selected === null) {
        return list;
    }
    return (
        <ListDetail
            detail={<AccountDetail id={selected} key={selected} />}
            list={list}
            selection={{ select: onSelect, selectedId: selected }}
        />
    );
}

const MARK_TILE = 34;
const MARK_GAP = 11;

function AccountsMark() {
    return (
        <View className="flex-row items-center" style={{ gap: MARK_GAP }}>
            <Tile opacity={1} size={MARK_TILE} />
            <Tile opacity={0.6} size={MARK_TILE} />
            <Tile opacity={0.28} size={MARK_TILE} />
        </View>
    );
}

interface AccountRowProps {
    account: Account;
    colors: ThemeColors;
    db: Database;
    onDelete: (account: Account) => void;
    onOpen: (id: string) => void;
}

function AccountRow({ account, colors, db, onDelete, onOpen }: AccountRowProps) {
    const t = useTranslation();
    const { language } = useLanguage();
    const { showCents } = useDisplaySettings().state;
    const nowMs = useNow();
    const selection = useListSelection();
    const selected = selection !== null && selection.selectedId === account.id;
    const balance = useAccountBalance(db, account, nowMs);
    const stacked = useAccessibilityTextSize();
    const currency = isMultiCurrency(balance.composition, account.currency)
        ? t("accounts.multiCurrency")
        : account.currency;
    const checked = listCheckedWording(t, account.checkedAt, nowMs);
    const subtitle = checked === null ? currency : `${currency} · ${checked.text}`;
    const subtitleColor = checked?.stale ? colors.tint : colors.muted;
    const tileColor = account.imageColor ?? account.customColor ?? colors.foreground;
    const subtitleText = (
        <SwiftText modifiers={[SUBTITLE, lineLimit(2), foregroundStyle(subtitleColor)]}>{subtitle}</SwiftText>
    );
    const balanceTexts = (
        <>
            {balance.exact ? null : (
                <SwiftText modifiers={[APPROX, foregroundStyle(colors.subtle)]}>{`${account.currency}?`}</SwiftText>
            )}
            <SwiftText modifiers={[AMOUNT, monospacedDigit(), lineLimit(1), fixedSize(), foregroundStyle(LABEL)]}>
                {formatSignedAmount(balance.total, account.currency, showCents, language)}
            </SwiftText>
        </>
    );

    return (
        <SwipeActions>
            <HStack
                modifiers={[
                    hitArea(outline.rectangle()),
                    ...(selected ? [listRowBackground(colors.surfaceSecondary)] : []),
                    onTapGesture(() => (selection === null ? onOpen(account.id) : selection.select(account.id))),
                    // An `onTapGesture` is invisible to VoiceOver: without these the row cannot be opened.
                    accessibilityElement("combine"),
                    accessibilityAddTraits(selected ? ["isButton", "isSelected"] : ["isButton"]),
                    accessibilityLabel(account.name),
                    accessibilityValue(
                        `${subtitle}, ${formatSignedAmount(balance.total, account.currency, showCents, language)}`
                    ),
                ]}
                spacing={12}
            >
                <RNHostView matchContents>
                    <View style={{ height: PARENT_TILE, width: PARENT_TILE }}>
                        <CategoryIconTile
                            color={tileColor}
                            emoji={account.emoji}
                            icon={account.icon}
                            imageUri={account.imageUri}
                            size={PARENT_TILE}
                            type="solid"
                        />
                    </View>
                </RNHostView>
                {stacked ? (
                    <VStack alignment="leading" spacing={1}>
                        <SwiftText modifiers={[PARENT_NAME, foregroundStyle(LABEL)]}>
                            {`${account.name} `}
                            <SwiftText modifiers={[SUBTITLE, foregroundStyle(subtitleColor)]}>{subtitle}</SwiftText>
                        </SwiftText>
                        <HStack spacing={6}>{balanceTexts}</HStack>
                    </VStack>
                ) : (
                    <>
                        <VStack
                            alignment="leading"
                            modifiers={[frame({ alignment: "leading", maxWidth: Number.POSITIVE_INFINITY })]}
                            spacing={1}
                        >
                            <SwiftText modifiers={[PARENT_NAME, lineLimit(2), foregroundStyle(LABEL)]}>
                                {account.name}
                            </SwiftText>
                            {subtitleText}
                        </VStack>
                        {balanceTexts}
                    </>
                )}
                {stacked ? <Spacer /> : null}
                {selection === null ? (
                    <Image color={colors.muted} modifiers={[CHEVRON]} systemName="chevron.right" />
                ) : null}
            </HStack>
            <SwipeActions.Actions edge="trailing">
                {/* A `destructive` role animates the row out before the confirmation is answered, and
                    cancelling never puts it back. The tint buys the same red without that. */}
                <Button
                    label={t("common.delete")}
                    modifiers={[tint(colors.danger)]}
                    onPress={() => onDelete(account)}
                    systemImage="trash"
                />
            </SwipeActions.Actions>
        </SwipeActions>
    );
}
