import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import { accountLook } from "@outlayr/money/ledger-log";
import { isoDay } from "@outlayr/money/ledger-zone";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Glyph } from "@/components/dashboard/accounts/glyph";
import { useCategoryLook, useShortDay } from "@/components/dashboard/rules/parts";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { Pick, useCategoryOptions } from "@/components/dashboard/transactions/entry-form";
import { AccountTile } from "@/components/ledger/tiles";
import type { CategoryChoice } from "@/lib/import-plan";
import { transferAccounts } from "@/lib/transfer-create";

export const NONE = "none";

interface PickOption {
    icon?: ReactNode;
    label: string;
    value: string;
}
const NO_EXTRA: readonly PickOption[] = [];

/** An instant as the ledger's own short day, "Oct 28". */
export function useEntryDay() {
    const { ledger } = useDashboard();
    const short = useShortDay();
    return (at: number) => short(isoDay(at, ledger.offsetAt(at)));
}

export function useAccountOptions() {
    const { ledger } = useDashboard();
    return transferAccounts(ledger.books).map((row) => ({
        currency: row.currency,
        icon: <AccountTile account={accountLook(row)} size="sm" />,
        label: row.name,
        value: row.localId,
    }));
}

export function AccountPick({
    disabled = false,
    extra = NO_EXTRA,
    onPick,
    placeholder,
    value,
    withCode = false,
}: {
    disabled?: boolean;
    extra?: readonly PickOption[];
    onPick: (value: string) => void;
    placeholder?: string;
    value: string | null;
    /** Names the currency after the account, for the line where the destination is chosen. */
    withCode?: boolean;
}) {
    const options = useAccountOptions();
    const named = options.map((option) => ({
        ...option,
        label: withCode ? `${option.label} · ${option.currency}` : option.label,
    }));
    return (
        <Pick
            disabled={disabled}
            onPick={onPick}
            options={[...named, ...extra]}
            placeholder={placeholder}
            quiet={false}
            value={value}
        />
    );
}

const CHIP =
    "inline-flex h-6 max-w-full items-center gap-1.5 rounded-app-xs border px-2 text-app-caption font-medium whitespace-nowrap";

const NEW = "new:";

/** A category picker with search and groups, the same field review and resolve share. */
export function CategoryPick({
    choice,
    disabled = false,
    income,
    newName,
    onPick,
}: {
    choice: CategoryChoice;
    disabled?: boolean;
    income: boolean;
    /** What a new category would be called, offered when no existing one fits. */
    newName: string | null;
    onPick: (choice: CategoryChoice) => void;
}) {
    const { flow, resolve } = useIntlayer("dashboard-import");
    const { ledger } = useDashboard();
    const options = useCategoryOptions(ledger, income);
    // A pending new category stays offered even once the ledger has one by that name, so the trigger shows it.
    const pending = choice.kind === "new" ? choice.name : null;
    const candidate = pending ?? newName;
    const offered =
        candidate !== null &&
        (pending !== null || !options.some((option) => option.label.toLowerCase() === candidate.toLowerCase()));
    const rows: typeof options = [...options];
    if (offered) {
        rows.unshift({
            icon: undefined,
            label: `${flow.createCategory.value} ${candidate}`,
            value: `${NEW}${candidate}`,
        });
    }
    rows.push({ icon: undefined, label: resolve.noCategory.value, value: NONE });
    let value = NONE;
    if (choice.kind === "existing") {
        value = choice.id;
    } else if (choice.kind === "new") {
        value = `${NEW}${choice.name}`;
    }
    return (
        <Pick
            className="h-7"
            disabled={disabled}
            onPick={(next) => {
                if (next === NONE) {
                    onPick({ kind: "none" });
                    return;
                }
                if (next.startsWith(NEW)) {
                    onPick({ kind: "new", name: next.slice(NEW.length) });
                    return;
                }
                onPick({ id: next, kind: "existing" });
            }}
            options={rows}
            placeholder={resolve.pickCategory.value}
            value={value}
        />
    );
}

/** A finished import's category, read only: the same chip without the menu. */
export function CategoryShown({ id }: { id: string | null }) {
    const { importing } = useIntlayer("dashboard-import");
    const look = useCategoryLook();
    const found = id === null ? null : look(id);
    if (!found) {
        return <span className={`${CHIP} border-primary/30 text-primary`}>{importing.noCategory}</span>;
    }
    return (
        <span className={CHIP}>
            <i className="size-1.5 flex-none rounded-full" style={{ backgroundColor: found.color }} />
            {found.name}
        </span>
    );
}

export function Pager({
    label,
    onNext,
    onPrevious,
    page,
    pages,
}: {
    label: ReactNode;
    onNext: () => void;
    onPrevious: () => void;
    page: number;
    pages: number;
}) {
    const { review } = useIntlayer("dashboard-import");
    return (
        <>
            <span className="text-muted-foreground">{label}</span>
            {pages > 1 ? (
                <span className="flex gap-1.5">
                    <button
                        aria-label={review.previous.value}
                        className="hover:bg-app-fill rounded-app-sm flex size-8 items-center justify-center border disabled:opacity-40"
                        disabled={page === 0}
                        onClick={onPrevious}
                        type="button"
                    >
                        <Glyph className="rotate-90" icon={ArrowDown01Icon} size={14} />
                    </button>
                    <button
                        aria-label={review.next.value}
                        className="hover:bg-app-fill rounded-app-sm flex size-8 items-center justify-center border disabled:opacity-40"
                        disabled={page >= pages - 1}
                        onClick={onNext}
                        type="button"
                    >
                        <Glyph className="-rotate-90" icon={ArrowDown01Icon} size={14} />
                    </button>
                </span>
            ) : null}
        </>
    );
}
