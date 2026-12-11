import type { MenuComponentRef } from "@expo/ui/community/menu";
import Archive02Icon from "@hugeicons-pro/core-stroke-rounded/Archive02Icon";
import ArrowDataTransferHorizontalIcon from "@hugeicons-pro/core-stroke-rounded/ArrowDataTransferHorizontalIcon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { isMultiCurrency } from "@outlayr/money/account-overview";
import { Stack, useRouter } from "expo-router";
import { useRef } from "react";
import type { ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { ActionMenuItem } from "@/components/action-menu";
import { CategoryIconTile } from "@/components/category-icon-tile";
import { Eyebrow, PARENT_TILE } from "@/components/category-list-chrome";
import { EmptyState } from "@/components/empty-state";
import { Tile } from "@/components/empty-state-parts";
import { RowMenu } from "@/components/row-menu";
import { SwipeToDelete } from "@/components/swipe-to-delete";
import { Text } from "@/components/text";
import { cn } from "@/components/tw";
import { useDisplaySettings } from "@/contexts/display-settings-context";
import { useAccountBalance } from "@/data/accounts";
import type { Account } from "@/data/accounts-core";
import { useNow } from "@/data/use-now";
import type { Database } from "@/db/client";
import { formatSignedAmount } from "@/domain/account-display";
import { useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";
import { useLanguage, useTranslation } from "@/i18n/context";
import { ListDetail, useListSelection } from "@/navigation/list-detail";
import { selectedOrFirst, useWideSplit } from "@/navigation/wide-split";
import { BalancesViewToggle } from "@/screens/balances/view-toggle";
import type { BalancesViewToggleProps } from "@/screens/balances/view-toggle";
import { SavingsGoalsSection } from "@/screens/budgets/components/savings-goals-section";
import { withAlpha } from "@/theme/shade";
import type { ThemeColors } from "@/theme/use-colors";
import { useColors } from "@/theme/use-colors";
import { useMaterialColors } from "@/theme/use-material-colors";

import { useSortMenu } from "./add-menu";
import { listCheckedWording } from "./checked-wording";
import { DebtSections, LedgerTotals } from "./debt-sections";
import { AccountDetail } from "./detail";
import { withoutInstallmentApps } from "./installment-rows";
import { useAccountList } from "./use-account-list";

/** Where the row's text starts, which is where its menu drops down from. */
const TEXT_LEADING = 16 + PARENT_TILE + 16;

/** The selected row's fill, matching the Categories split's selected budget. */
const SELECTED_ROW = "bg-surface-secondary";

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
    const insets = useSafeAreaInsets();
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

    const openEditor = (id: string) => {
        router.push({
            params: { accountId: id },
            pathname: "/accounts/[accountId]/edit",
        });
    };

    const list = (
        <View className="bg-m3-surface flex-1">
            <Stack.Toolbar placement="right">
                {sortMenu}
                {addMenu}
            </Stack.Toolbar>
            <View className="px-4 pt-2 pb-2">
                <BalancesViewToggle {...toggle} />
            </View>
            {empty ? (
                <EmptyState body={t("accounts.empty")} mark={<AccountsMark />} tier="takeover" />
            ) : (
                <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
                    <LedgerTotals currency={currency} debts={debts} />
                    {assets.length > 0 ? (
                        <View className="px-4 pt-4 pb-2">
                            <Eyebrow colors={colors}>{census}</Eyebrow>
                        </View>
                    ) : null}
                    {assets.map((account) => (
                        <AccountRow
                            account={account}
                            colors={colors}
                            db={db}
                            key={account.id}
                            onDelete={deleteAccount}
                            onEdit={openEditor}
                            onOpen={openDetail}
                        />
                    ))}
                    <DebtSections currency={currency} debts={debts} />
                    <View className="px-4">
                        <SavingsGoalsSection currency={currency} goals={goals} onAdd={onAddGoal} onPress={openGoal} />
                    </View>
                    {rows.length >= 2 ? <TransfersRow /> : null}
                    {archivedCount > 0 ? <ArchivedRow count={archivedCount} /> : null}
                </ScrollView>
            )}
        </View>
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

function TransfersRow() {
    const router = useRouter();
    const t = useTranslation();
    const m3 = useMaterialColors();
    return (
        <Pressable
            accessibilityLabel={t("transfers.a11y.new")}
            accessibilityRole="button"
            android_ripple={{ color: withAlpha(m3.onSurface, 0.1) }}
            className="bg-m3-surface mt-4 min-h-14 flex-row items-center gap-4 px-4"
            onPress={() => router.push("/transactions/transfers/create")}
        >
            <View className="items-center" style={{ width: PARENT_TILE }}>
                <HugeiconsIcon color={m3.primary} icon={ArrowDataTransferHorizontalIcon} size={22} />
            </View>
            <Text className="font-sans-medium text-body text-m3-primary">{t("transfers.title")}</Text>
        </Pressable>
    );
}

function ArchivedRow({ count }: { count: number }) {
    const router = useRouter();
    const t = useTranslation();
    const m3 = useMaterialColors();
    return (
        <Pressable
            accessibilityLabel={t("accounts.archived.title")}
            accessibilityRole="button"
            accessibilityValue={{ text: String(count) }}
            android_ripple={{ color: withAlpha(m3.onSurface, 0.1) }}
            className="bg-m3-surface min-h-14 flex-row items-center gap-4 px-4"
            onPress={() => router.push("/accounts/archived")}
        >
            <View className="items-center" style={{ width: PARENT_TILE }}>
                <HugeiconsIcon color={m3.onSurfaceVariant} icon={Archive02Icon} size={22} />
            </View>
            <Text className="text-body text-m3-on-surface flex-1">{t("accounts.archived.title")}</Text>
            <Text className="text-caption text-m3-on-surface-variant tabular-nums">{count}</Text>
        </Pressable>
    );
}

interface AccountRowProps {
    account: Account;
    colors: ThemeColors;
    db: Database;
    onDelete: (account: Account) => void;
    onEdit: (id: string) => void;
    onOpen: (id: string) => void;
}

function AccountRow({ account, colors, db, onDelete, onEdit, onOpen }: AccountRowProps) {
    const t = useTranslation();
    const { language } = useLanguage();
    const { showCents } = useDisplaySettings().state;
    const nowMs = useNow();
    const selection = useListSelection();
    const selected = selection !== null && selection.selectedId === account.id;
    const balance = useAccountBalance(db, account, nowMs);
    const m3 = useMaterialColors();
    const menu = useRef<MenuComponentRef>(null);
    const currency = isMultiCurrency(balance.composition, account.currency)
        ? t("accounts.multiCurrency")
        : account.currency;
    const checked = listCheckedWording(t, account.checkedAt, nowMs);
    const subtitle = checked === null ? currency : `${currency} · ${checked.text}`;
    const subtitleTone = checked?.stale ? "text-m3-error" : "text-m3-on-surface-variant";
    const amount = formatSignedAmount(balance.total, account.currency, showCents, language);
    const tileColor = account.imageColor ?? account.customColor ?? colors.foreground;
    const stacked = useAccessibilityTextSize();
    const balanceTexts = (
        <>
            {balance.exact ? null : (
                <Text className="font-sans-semibold text-label text-m3-on-surface-variant">{`${account.currency}?`}</Text>
            )}
            <Text className="font-sans-medium text-body text-m3-on-surface tabular-nums" numberOfLines={1}>
                {amount}
            </Text>
        </>
    );

    const menuItems: ActionMenuItem[] = [
        { id: "edit", label: t("accounts.a11y.edit"), onPress: () => onEdit(account.id) },
        { destructive: true, id: "delete", label: t("common.delete"), onPress: () => onDelete(account) },
    ];

    return (
        <SwipeToDelete onDelete={() => onDelete(account)}>
            <Pressable
                accessibilityLabel={account.name}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityValue={{ text: `${subtitle}, ${amount}` }}
                android_ripple={{ color: withAlpha(m3.onSurface, 0.1) }}
                className={cn(
                    "border-m3-outline-variant bg-m3-surface min-h-18 flex-row items-center gap-4 border-b px-4 py-2",
                    selected && SELECTED_ROW
                )}
                onLongPress={() => menu.current?.show()}
                onPress={() => (selection === null ? onOpen(account.id) : selection.select(account.id))}
            >
                <CategoryIconTile
                    color={tileColor}
                    emoji={account.emoji}
                    icon={account.icon}
                    imageUri={account.imageUri}
                    size={PARENT_TILE}
                    type="solid"
                />
                {stacked ? (
                    <View className="flex-1">
                        <Text className="text-body text-m3-on-surface">
                            {`${account.name} `}
                            <Text className={`text-caption ${subtitleTone}`}>{subtitle}</Text>
                        </Text>
                        <View className="flex-row items-center gap-2">{balanceTexts}</View>
                    </View>
                ) : (
                    <>
                        <View className="flex-1">
                            <Text className="text-body text-m3-on-surface" numberOfLines={1}>
                                {account.name}
                            </Text>
                            <Text className={`text-caption ${subtitleTone}`} numberOfLines={2}>
                                {subtitle}
                            </Text>
                        </View>
                        {balanceTexts}
                    </>
                )}
                <RowMenu items={menuItems} leading={TEXT_LEADING} ref={menu} />
            </Pressable>
        </SwipeToDelete>
    );
}
