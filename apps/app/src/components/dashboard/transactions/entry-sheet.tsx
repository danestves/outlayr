import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import ArrowUp01Icon from "@hugeicons/core-free-icons/ArrowUp01Icon";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import Copy01Icon from "@hugeicons/core-free-icons/Copy01Icon";
import Delete02Icon from "@hugeicons/core-free-icons/Delete02Icon";
import Link01Icon from "@hugeicons/core-free-icons/Link01Icon";
import MoreVerticalIcon from "@hugeicons/core-free-icons/MoreVerticalIcon";
import Store01Icon from "@hugeicons/core-free-icons/Store01Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { accountLook } from "@outlayr/money/ledger-log";
import { useEventListener, useOnMount, useTimers } from "@outlayr/shared/lifecycle";
import { Link } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { Menu } from "panelui-web/menu";
import { Sheet } from "panelui-web/sheet";
import { useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";
import { useIntlayer } from "react-intlayer";

import { useAccountFlows } from "@/components/dashboard/accounts/flows";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { AccountTile, FeeTile, MerchantTile } from "@/components/ledger/tiles";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { MenuContent } from "@/components/ui/menu-content";
import { editableDoc as editableEntry } from "@/lib/bulk-writes";
import type { Ledger } from "@/lib/dashboard-series-ledger";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { photoSrc } from "@/lib/photo-src";

import { useCatalog } from "../home/catalog";
import { timeOfDay, useCategoryName, useDateFormat } from "../home/format";
import { figureOf } from "../home/rows";
import type { FoldedRow } from "../home/rows";
import { useWide } from "../insights/use-wide";
import { PanelAside } from "../panel-aside";
import { EntryEditor, useRepeatNames } from "./entry-form";
import { EntryRecord } from "./entry-record";
import { installmentTags, transferMoves } from "./model";
import { IME_KEY_CODE } from "./tag-picker";
import { TransferEditor } from "./transfer-editor";
import { useWeekday } from "./use-day-title";

const ISO_CURRENCY = /^[A-Z]{3}$/u;
const HUSHED_TARGETS = "input, textarea, select, [contenteditable=true], [role=listbox], [role=menu], .dash-po";

function Line({ children, label, onPress }: { children: ReactNode; label: ReactNode; onPress?: () => void }) {
    const body = (
        <>
            <span className="text-muted-foreground w-24 shrink-0 text-left">{label}</span>
            <span className="flex min-w-0 flex-1 items-center justify-end gap-2 text-right">{children}</span>
            {onPress ? (
                <HugeiconsIcon icon={ArrowRight01Icon} className="text-muted-foreground shrink-0" size={18} />
            ) : null}
        </>
    );
    const line = "border-border text-app-body flex min-h-11 w-full items-center gap-3 border-b py-2";
    return onPress ? (
        <button className={line} onClick={onPress} type="button">
            {body}
        </button>
    ) : (
        <div className={line}>{body}</div>
    );
}

function Kbd({ children }: { children: ReactNode }) {
    return <kbd className="bg-muted text-app-micro rounded-app-xs px-1.5 py-0.5 font-mono font-medium">{children}</kbd>;
}

function StepButtons({ onStep }: { onStep: (by: 1 | -1) => void }) {
    const { detail } = useIntlayer("dashboard-transactions");
    return (
        <>
            <Button aria-label={detail.previous.value} onClick={() => onStep(-1)} size="icon-sm" variant="ghost">
                <HugeiconsIcon icon={ArrowUp01Icon} size={18} />
            </Button>
            <Button aria-label={detail.next.value} onClick={() => onStep(1)} size="icon-sm" variant="ghost">
                <HugeiconsIcon icon={ArrowDown01Icon} size={18} />
            </Button>
        </>
    );
}

/** The docked panel's bar, held outside the keyed body so stepping keeps the focused button mounted. */
function DockBar({
    more,
    onClose,
    onStep,
    position,
}: {
    more: ReactNode;
    onClose: () => void;
    onStep: (by: 1 | -1) => void;
    position?: ReactNode;
}) {
    const { detail } = useIntlayer("dashboard-transactions");
    return (
        <div className="border-border flex h-12 shrink-0 items-center gap-1 border-b px-4">
            <span className="text-muted-foreground text-app-caption min-w-0 truncate font-mono tabular-nums">
                {position}
            </span>
            <span className="ms-auto flex items-center gap-1">
                <StepButtons onStep={onStep} />
                {more}
                <Button aria-label={detail.hints.close.value} onClick={onClose} size="icon-sm" variant="ghost">
                    <HugeiconsIcon icon={Cancel01Icon} size={18} />
                </Button>
            </span>
        </div>
    );
}

/** The entry frame, in the sheet or docked beside the list: the bar, the body and the hints. */
function Chrome({
    body,
    categoryHint,
    foot,
    frame,
    more,
    onStep,
    step,
    title,
}: {
    body: ReactNode;
    categoryHint: boolean;
    foot?: ReactNode;
    frame: "docked" | "sheet";
    more: ReactNode;
    onStep: (by: 1 | -1) => void;
    step?: "next" | "prev";
    title: ReactNode;
}) {
    const wide = useWide();
    const { detail } = useIntlayer("dashboard-transactions");
    const hints = (
        <>
            <span className="flex items-center gap-1">
                <Kbd>J</Kbd>
                <Kbd>K</Kbd>
                {detail.hints.move}
            </span>
            {categoryHint ? (
                <span className="flex items-center gap-1">
                    <Kbd>C</Kbd>
                    {detail.hints.category}
                </span>
            ) : null}
            <span className="flex items-center gap-1">
                <Kbd>⌫</Kbd>
                {detail.hints.delete}
            </span>
            <span className="flex items-center gap-1">
                <Kbd>Esc</Kbd>
                {detail.hints.close}
            </span>
        </>
    );
    if (frame === "docked") {
        return (
            <div className="flex min-h-0 flex-1 flex-col">
                <div
                    className={`min-h-0 flex-1 [scrollbar-width:none] overflow-y-auto px-4 pt-2 [&::-webkit-scrollbar]:hidden ${step ? "app-step-in" : ""}`}
                    data-step={step}
                >
                    {body}
                </div>
                {foot ? <div className="px-4 pb-4">{foot}</div> : null}
                <div className="text-muted-foreground border-border text-app-caption flex flex-wrap items-center gap-x-3 gap-y-1 border-t px-4 py-3 pointer-coarse:hidden">
                    {hints}
                </div>
            </div>
        );
    }
    return (
        <>
            {wide ? (
                <>
                    <Sheet.Close aria-label={detail.hints.close.value} className="absolute end-4 top-4 z-10" />
                    <Sheet.Header className="pe-14" title={title} />
                </>
            ) : (
                <Sheet.Header>
                    <Sheet.Close aria-label={detail.hints.close.value} />
                    <Sheet.Title>{title}</Sheet.Title>
                </Sheet.Header>
            )}
            <div className={`absolute top-4 z-10 flex items-center gap-1 ${wide ? "end-14" : "end-4"}`}>
                {wide ? <StepButtons onStep={onStep} /> : null}
                {more}
            </div>
            <Sheet.Body className="pt-2">{body}</Sheet.Body>
            {foot ? <Sheet.Footer>{foot}</Sheet.Footer> : null}
            {wide ? (
                <Sheet.Footer className="text-muted-foreground border-border text-app-caption flex-row flex-wrap items-center gap-x-3 gap-y-1 border-t py-3 pointer-coarse:hidden">
                    {hints}
                </Sheet.Footer>
            ) : null}
        </>
    );
}

interface MoreMenuProps {
    id: string;
    onDelete: () => void;
    onEditMerchant?: () => void;
    onLogAgain?: () => void;
}

function MoreMenu({ id, onDelete, onEditMerchant, onLogAgain }: MoreMenuProps) {
    const { bulk, detail, form } = useIntlayer("dashboard-transactions");
    const merchant = useIntlayer("dashboard-merchant");
    const { toast } = useAccountFlows();
    const copyLink = async () => {
        await navigator.clipboard.writeText(`${window.location.origin}/transactions?entry=${id}`);
        toast({ text: detail.copied.value });
    };
    return (
        <Menu>
            <Menu.Trigger aria-label={detail.more.value} render={<Button size="icon-sm" variant="ghost" />}>
                <HugeiconsIcon icon={MoreVerticalIcon} size={18} />
            </Menu.Trigger>
            <MenuContent className="z-60" sideOffset={6}>
                <Menu.Item onClick={copyLink}>
                    <HugeiconsIcon icon={Link01Icon} size={15} />
                    {detail.copyLink}
                </Menu.Item>
                {onLogAgain ? (
                    <Menu.Item onClick={onLogAgain}>
                        <HugeiconsIcon icon={Copy01Icon} size={15} />
                        {form.logAgain}
                    </Menu.Item>
                ) : null}
                {onEditMerchant ? (
                    <Menu.Item onClick={onEditMerchant}>
                        <HugeiconsIcon icon={Store01Icon} size={15} />
                        {merchant.edit}
                    </Menu.Item>
                ) : null}
                <Menu.Separator />
                <Menu.Item onClick={onDelete} variant="destructive">
                    <HugeiconsIcon icon={Delete02Icon} size={15} />
                    {bulk.delete}
                </Menu.Item>
            </MenuContent>
        </Menu>
    );
}

export type EntryStart = "account" | "category" | "edit";

interface EntrySheetProps {
    docked?: boolean;
    onClose: () => void;
    onDelete: (row: FoldedRow) => void;
    onEditMerchant?: (id: string) => void;
    position?: ReactNode;
    /** Bumped when something outside the editor rewrote the entry, so the editor drops what it read before. */
    revision?: number;
    onStep: (by: 1 | -1) => void;
    row: FoldedRow | null;
    start?: EntryStart;
    step?: "next" | "prev";
}

/** One entry or transfer. On a phone it takes the whole screen, and an entry reads first with Edit below. */
export function EntrySheet({
    docked = false,
    onClose,
    onDelete,
    onEditMerchant,
    onStep,
    position,
    revision,
    row,
    start,
    step,
}: EntrySheetProps) {
    const wide = useWide();
    const { ledger } = useDashboard();
    const { open } = useAccountFlows();
    const surface = useRef<HTMLDivElement | null>(null);
    // The sheet slides out after row clears, and it should carry the entry with it.
    const [shown, setShown] = useState(row);
    // A panel already open on the first paint must not slide in; every later open does.
    const [dock, setDock] = useState({ animate: false, id: row?.id ?? null });
    const [doomed, setDoomed] = useState<FoldedRow | null>(null);
    if (row && row !== shown) {
        setShown(row);
    }
    if (dock.id !== (row?.id ?? null)) {
        setDock({ animate: true, id: row?.id ?? null });
    }
    const closeToOpener = () => {
        const id = row?.id ?? shown?.id;
        onClose();
        const opener =
            id === undefined
                ? undefined
                : [...document.querySelectorAll<HTMLElement>("[data-entry-opener]")].find(
                      (each) => each.dataset.entryOpener === id
                  );
        opener?.focus();
    };
    const more = (() => {
        if (!row) {
            return null;
        }
        const remove = () => setDoomed(row);
        if ("fromId" in row) {
            return <MoreMenu id={row.id} onDelete={remove} />;
        }
        const doc = editableDoc(ledger, row);
        const logAgain = doc
            ? () => {
                  onClose();
                  open({ from: row.id, kind: "entry" });
              }
            : undefined;
        const editMerchant = row.feeFor === null && onEditMerchant ? () => onEditMerchant(row.id) : undefined;
        return <MoreMenu id={row.id} onDelete={remove} onEditMerchant={editMerchant} onLogAgain={logAgain} />;
    })();
    const body = shown ? (
        <EntryBody
            active={row !== null}
            confirming={doomed !== null}
            frame={docked ? "docked" : "sheet"}
            key={shown.id}
            onClose={onClose}
            onCloseFocused={closeToOpener}
            onDelete={setDoomed}
            onEditMerchant={onEditMerchant}
            onStep={onStep}
            revision={revision}
            row={shown}
            start={start}
            step={step}
            surface={surface}
        />
    ) : null;
    let panel: ReactNode = null;
    if (docked) {
        if (row !== null) {
            panel = (
                <PanelAside animate={dock.animate} slotRef={surface}>
                    <DockBar more={more} onClose={closeToOpener} onStep={onStep} position={position} />
                    {body}
                </PanelAside>
            );
        }
    } else {
        panel = (
            <Sheet
                onOpenChange={(isOpen) => (isOpen ? undefined : onClose())}
                open={row !== null}
                side={wide ? "right" : "bottom"}
            >
                <Sheet.Content
                    className="app-shell ph-no-capture"
                    ref={surface}
                    showGrabber={false}
                    size={wide ? "auto" : "full"}
                >
                    {body}
                </Sheet.Content>
            </Sheet>
        );
    }
    return (
        <>
            <DeleteDialog
                onClose={() => setDoomed(null)}
                onDelete={() => {
                    if (doomed) {
                        onDelete(doomed);
                    }
                }}
                row={doomed}
            />
            {panel}
        </>
    );
}

function DeleteDialog({
    onClose,
    onDelete,
    row,
}: {
    onClose: () => void;
    onDelete: () => void;
    row: FoldedRow | null;
}) {
    const { ledger } = useDashboard();
    const { confirm: copy } = useIntlayer("dashboard-shell");
    const categoryName = useCategoryName();
    const date = useDateFormat();
    const { money } = useDisplayFormat();
    const [shown, setShown] = useState(row);
    if (row && row !== shown) {
        setShown(row);
    }
    const body = () => {
        if (!shown) {
            return null;
        }
        const { amount } = figureOf(ledger, shown);
        if ("fromId" in shown) {
            const name = `${ledger.accounts.get(shown.fromId)?.name ?? ""} → ${ledger.accounts.get(shown.toId)?.name ?? ""}`;
            return `${copy.summary({ amount: money(amount, ledger.currency), date: date.day(shown.day), name }).value} ${copy.transfer.value}`;
        }
        const category = ledger.categories.get(shown.topId);
        const name = shown.note.trim() || (category ? categoryName(category) : "");
        const summary = copy.summary({
            amount: money(shown.income ? amount : -amount, ledger.currency, "always"),
            date: date.day(shown.day),
            name,
        }).value;
        const account = shown.accountId === null ? undefined : ledger.accounts.get(shown.accountId)?.name;
        if (account === undefined || shown.at > ledger.now) {
            return summary;
        }
        const balance = shown.income ? copy.balanceDown({ account }) : copy.balanceUp({ account });
        return `${summary} ${balance.value}`;
    };
    return (
        <ConfirmDialog
            action={copy.delete}
            body={body()}
            cancel={copy.cancel}
            onAction={onDelete}
            onOpenChange={(open) => (open ? undefined : onClose())}
            open={row !== null}
            title={copy.title}
            tone="destructive"
        />
    );
}

export const editableDoc = (ledger: Ledger, row: Exclude<FoldedRow, { fromId: string }>) =>
    editableEntry(ledger.books, row.id);

/** The live plan an entry belongs to, as one of its charges or as the purchase it pays off. */
function planOf(ledger: Ledger, rowId: string, installmentId: string | null | undefined) {
    const charged = installmentId
        ? ledger.books.installments.find((row) => row.localId === installmentId)?.planId
        : undefined;
    const live = (id: string | undefined) =>
        ledger.books.installmentPlans.find((plan) => plan.deletedAt === null && plan.localId === id)?.localId;
    return (
        live(charged) ??
        ledger.books.installmentPlans.find((plan) => plan.deletedAt === null && plan.transactionId === rowId)?.localId
    );
}

function ReadTop({
    imageUrl,
    merchant,
    row,
    total,
    when,
}: {
    imageUrl: string | undefined;
    merchant: string;
    row: Exclude<FoldedRow, { fromId: string }>;
    total: string;
    when: string;
}) {
    const { ledger } = useDashboard();
    const { detail } = useIntlayer("dashboard-transactions");
    const { money } = useDisplayFormat();
    const standsAlone = row.feeFor !== null;
    const feeTotal = row.fees.reduce((sum, fee) => sum + fee.amount, 0);
    return (
        <>
            <div className="flex items-center gap-3">
                {standsAlone ? <FeeTile /> : <MerchantTile imageUrl={imageUrl} name={merchant} size="xl" />}
                <span className="min-w-0">
                    <span className="text-app-title block truncate font-semibold">{merchant}</span>
                    <span className="text-muted-foreground text-app-label block truncate">{when}</span>
                </span>
            </div>
            <div
                className={`text-app-figure mt-4 font-mono font-semibold tabular-nums ${row.income ? "text-app-income" : ""}`}
            >
                {total}
            </div>
            {feeTotal > 0 ? (
                <div className="text-muted-foreground text-app-caption mt-1 font-mono tabular-nums">
                    {detail.feeOf({
                        amount: money(figureOf(ledger, row).amount - feeTotal, ledger.currency),
                        fee: money(feeTotal, ledger.currency),
                    })}
                </div>
            ) : null}
        </>
    );
}

function RecurringLink({ id }: { id: string }) {
    const { drawer } = useIntlayer("dashboard-ledger");
    return (
        <Link
            className="border-border text-app-body text-app-tint flex min-h-11 items-center justify-end border-b py-2 font-medium"
            search={{ item: id, tab: "all" }}
            to="/recurring"
        >
            {drawer.openRecurring}
        </Link>
    );
}

/** `plannedOnly` leaves out an entry outside any plan, where the read view says it has none. */
function InstallmentLine({
    installmentId,
    plannedOnly = false,
    rowId,
}: {
    installmentId: string | null | undefined;
    plannedOnly?: boolean;
    rowId: string;
}) {
    const { ledger } = useDashboard();
    const { detail, installmentOf } = useIntlayer("dashboard-transactions");
    const { drawer } = useIntlayer("dashboard-ledger");
    const planId = planOf(ledger, rowId, installmentId);
    if (plannedOnly && !planId) {
        return null;
    }
    const tag = installmentId ? installmentTags(ledger.books).get(installmentId) : undefined;
    return (
        <Line label={detail.installments}>
            <span className="text-muted-foreground">
                {tag ? installmentOf({ at: String(tag.at), of: String(tag.of) }) : null}
                {!tag && !planId ? detail.off : null}
            </span>
            {planId ? (
                <Link className="text-app-tint font-medium" params={{ planId }} to="/installments/$planId">
                    {drawer.openPlan}
                </Link>
            ) : null}
        </Line>
    );
}

function ReadEntry({
    imageUrl,
    onDelete,
    onEdit,
    onLogAgain,
    raw,
    row,
    total,
    when,
}: {
    imageUrl: string | undefined;
    onDelete: () => void;
    onEdit?: () => void;
    onLogAgain?: () => void;
    raw: ReturnType<ReturnType<typeof useCatalog>["transaction"]>;
    row: Exclude<FoldedRow, { fromId: string }>;
    total: string;
    when: string;
}) {
    const { ledger } = useDashboard();
    const { transactions: copy } = useIntlayer("dashboard-home");
    const words = useIntlayer("dashboard-transactions");
    const { bulk, detail, form } = words;
    const categoryName = useCategoryName();
    const { money } = useDisplayFormat();
    const repeatNames = useRepeatNames();
    const top = ledger.categories.get(row.topId);
    const category = row.categoryId
        ? ledger.books.categories.find((each) => each.localId === row.categoryId)
        : undefined;
    const name = top ? categoryName(top) : "";
    const merchant = row.note.trim() || name;
    const standsAlone = row.feeFor !== null;
    const account = ledger.books.accounts.find((each) => each.localId === row.accountId);
    const foreign =
        raw?.currency && raw.currency !== ledger.currency && ISO_CURRENCY.test(raw.currency) ? raw.currency : null;
    const repeat = raw?.recurringType ?? 0;
    return (
        <>
            <ReadTop imageUrl={imageUrl} merchant={merchant} row={row} total={total} when={when} />
            <div className="mt-3">
                <Line label={copy.columns.category} onPress={onEdit}>
                    {standsAlone ? (
                        <span className="text-muted-foreground">{raw?.feeForId ? copy.cardFee : copy.transferFee}</span>
                    ) : (
                        <>
                            <span
                                aria-hidden
                                className="size-2 shrink-0 rounded-full"
                                style={{ backgroundColor: top?.color }}
                            />
                            <span className="truncate font-medium">
                                {name}
                                {category?.name && category.localId !== top?.id
                                    ? ` · ${categoryName({ id: category.localId, name: category.name })}`
                                    : ""}
                            </span>
                        </>
                    )}
                </Line>
                <Line label={copy.columns.account} onPress={onEdit}>
                    {account ? <AccountTile account={accountLook(account)} size="sm" /> : null}
                    <span className="truncate font-medium">{account?.name ?? copy.noAccount}</span>
                </Line>
                <Line label={form.currency} onPress={onEdit}>
                    <span className="font-medium">{raw?.currency ?? ledger.currency}</span>
                </Line>
                {foreign && raw ? (
                    <Line label={detail.charged}>
                        <span className="font-mono tabular-nums">{money(raw.amount, foreign)}</span>
                    </Line>
                ) : null}
                <Line label={form.repeat} onPress={onEdit}>
                    <span className="text-muted-foreground">
                        {Object.entries(repeatNames).find(([type]) => Number(type) === repeat)?.[1] ?? repeatNames[0]}
                    </span>
                </Line>
                {repeat > 0 ? <RecurringLink id={row.id} /> : null}
                <InstallmentLine installmentId={raw?.installmentId} rowId={row.id} />
                {raw?.details?.trim() ? (
                    <Line label={detail.note}>
                        <span className="text-muted-foreground">{raw.details}</span>
                    </Line>
                ) : null}
            </div>
            {raw ? <EntryRecord editable={onEdit !== undefined} entry={raw} merchant={merchant} /> : null}
            <div className="mt-5 flex flex-col gap-2 pb-4">
                <div className="flex gap-2 *:flex-1">
                    {onLogAgain ? (
                        <Button onClick={onLogAgain} variant="outline">
                            <HugeiconsIcon icon={Copy01Icon} size={15} />
                            {form.logAgain}
                        </Button>
                    ) : null}
                    <Button onClick={onDelete} variant="outline">
                        <HugeiconsIcon icon={Delete02Icon} size={15} />
                        {bulk.delete}
                    </Button>
                </div>
                {onEdit ? (
                    <Button onClick={onEdit} size="lg">
                        {detail.edit}
                    </Button>
                ) : (
                    <p className="text-muted-foreground text-app-label">{detail.editOnPhone}</p>
                )}
            </div>
        </>
    );
}

function useSheetKeys(
    onClose: () => void,
    onDelete: () => void,
    onStep: (by: 1 | -1) => void,
    categoryTrigger: RefObject<HTMLButtonElement | null>,
    surface: RefObject<HTMLElement | null>,
    active: boolean,
    confirming: boolean
) {
    useEventListener(
        (listener) => {
            document.addEventListener("keydown", listener);
            return () => document.removeEventListener("keydown", listener);
        },
        (event: KeyboardEvent) => {
            // The docked panel is no dialog, so Esc from its own fields has to close it here.
            const fieldEscape =
                event.key === "Escape" &&
                event.target instanceof Element &&
                event.target.matches("input, textarea, select") &&
                surface.current?.contains(event.target) === true;
            if (
                !active ||
                confirming ||
                event.defaultPrevented ||
                event.isComposing ||
                event.keyCode === IME_KEY_CODE ||
                event.metaKey ||
                event.ctrlKey ||
                event.altKey ||
                (!fieldEscape && event.target instanceof Element && event.target.closest(HUSHED_TARGETS))
            ) {
                return;
            }
            if (event.target instanceof Element) {
                // A confirm or picker on top owns the keys; the sheet's own dialog also holds this panel.
                const dialog = event.target.closest("[role=dialog], [role=alertdialog]");
                if (dialog !== null && !(surface.current !== null && dialog.contains(surface.current))) {
                    return;
                }
            }
            if (event.key === "Escape") {
                event.preventDefault();
                onClose();
            } else if (event.key === "Delete" || event.key === "Backspace") {
                onDelete();
            } else if (event.key === "c") {
                event.preventDefault();
                categoryTrigger.current?.click();
            } else if (event.key === "j" || event.key === "k") {
                onStep(event.key === "j" ? 1 : -1);
            }
        }
    );
}

function useOpenedPicker(trigger: RefObject<HTMLButtonElement | null> | null) {
    const timers = useTimers();
    // A picker measured mid-slide lands off its trigger.
    useOnMount(() => {
        let live = true;
        const open = async () => {
            const animations = trigger?.current?.closest("[role=dialog]")?.getAnimations() ?? [];
            await Promise.allSettled(animations.map((animation) => animation.finished));
            if (live) {
                trigger?.current?.click();
            }
        };
        timers.frame(() => {
            timers.frame(() => {
                void open();
            });
        });
        return () => {
            live = false;
        };
    });
}

function EntryBody({
    active,
    confirming,
    frame,
    onClose,
    onCloseFocused,
    onDelete,
    onEditMerchant,
    onStep,
    revision = 0,
    row,
    start,
    step,
    surface,
}: Omit<EntrySheetProps, "docked" | "position" | "row"> & {
    active: boolean;
    confirming: boolean;
    frame: "docked" | "sheet";
    onCloseFocused: () => void;
    row: FoldedRow;
    surface: RefObject<HTMLElement | null>;
}) {
    const { ledger } = useDashboard();
    const { open } = useAccountFlows();
    const { transactions: copy } = useIntlayer("dashboard-home");
    const { detail, form } = useIntlayer("dashboard-transactions");
    const wide = useWide();
    const weekday = useWeekday();
    const { clockTime, money } = useDisplayFormat();
    const categoryName = useCategoryName();
    const catalog = useCatalog(ledger);
    const raw = "fromId" in row ? undefined : catalog.transaction(row.id);
    const figure = figureOf(ledger, row);
    const accountTrigger = useRef<HTMLButtonElement>(null);
    const categoryTrigger = useRef<HTMLButtonElement>(null);
    const [editing, setEditing] = useState(start !== undefined);
    const remove = () => onDelete(row);
    useSheetKeys(onCloseFocused, remove, onStep, categoryTrigger, surface, active, confirming);
    const pickers = { account: accountTrigger, category: categoryTrigger };
    useOpenedPicker(start === undefined || start === "edit" ? null : pickers[start]);
    const time = clockTime(timeOfDay(row.at, ledger.offsetAt(row.at)));
    const when = `${weekday(row.day)}, ${time}`;
    if ("fromId" in row) {
        return (
            <Chrome
                body={<TransferBody onDelete={remove} row={row} />}
                categoryHint={false}
                frame={frame}
                more={<MoreMenu id={row.id} onDelete={remove} />}
                onStep={onStep}
                step={step}
                title={copy.transfer}
            />
        );
    }
    const doc = editableDoc(ledger, row);
    const imageUrl = photoSrc(raw?.imageKey);
    const top = ledger.categories.get(row.topId);
    const merchantName = row.note.trim() || (top ? categoryName(top) : "");
    const total = money(row.income ? figure.amount : -figure.amount, ledger.currency, "always");
    const logAgain = doc
        ? () => {
              onClose();
              open({ from: row.id, kind: "entry" });
          }
        : undefined;
    const editMerchant = row.feeFor === null && onEditMerchant ? () => onEditMerchant(row.id) : undefined;
    const more = <MoreMenu id={row.id} onDelete={remove} onEditMerchant={editMerchant} onLogAgain={logAgain} />;
    // Wide screens open straight into the editor, so only an explicit Edit should grab the keyboard.
    const asked = start === "edit" || (start === undefined && !wide);
    if (doc && (wide || editing)) {
        return (
            <Chrome
                body={
                    <>
                        <EntryEditor
                            accountTrigger={accountTrigger}
                            autoAmountFocus={frame === "sheet" && asked}
                            categoryTrigger={categoryTrigger}
                            doc={doc}
                            imageUrl={imageUrl}
                            key={`${doc.localId}:${revision}`}
                            onDelete={remove}
                            onEditMerchant={editMerchant}
                            onLogAgain={() => logAgain?.()}
                            total={total}
                        >
                            <EntryRecord editable entry={doc} merchant={merchantName} />
                        </EntryEditor>
                        {(raw?.recurringType ?? 0) > 0 ? <RecurringLink id={row.id} /> : null}
                        <InstallmentLine installmentId={raw?.installmentId} plannedOnly rowId={row.id} />
                    </>
                }
                categoryHint
                foot={
                    wide ? undefined : (
                        <Button onClick={() => setEditing(false)} size="lg">
                            {detail.done}
                        </Button>
                    )
                }
                frame={frame}
                more={more}
                onStep={onStep}
                step={step}
                title={form.title}
            />
        );
    }
    return (
        <Chrome
            body={
                <ReadEntry
                    imageUrl={imageUrl}
                    onDelete={remove}
                    onEdit={doc ? () => setEditing(true) : undefined}
                    onLogAgain={logAgain}
                    raw={raw}
                    row={row}
                    total={total}
                    when={when}
                />
            }
            categoryHint={false}
            frame={frame}
            more={more}
            onStep={onStep}
            step={step}
            title={form.title}
        />
    );
}

function TransferBody({ onDelete, row }: { onDelete: () => void; row: Extract<FoldedRow, { fromId: string }> }) {
    const { ledger } = useDashboard();
    const { detail } = useIntlayer("dashboard-transactions");
    const { money } = useDisplayFormat();
    const catalog = useCatalog(ledger);
    const doc = ledger.books.transfers.find((each) => each.localId === row.id);
    if (!doc) {
        return null;
    }
    const moves = transferMoves(row, ledger.currency);
    const side = (id: string | null) => {
        const look = id === null ? null : catalog.account(id);
        return (
            <span className="text-foreground flex items-center gap-2 font-medium whitespace-nowrap">
                {look ? <AccountTile account={look} size="md" /> : null}
                {id === null ? "" : ledger.accounts.get(id)?.name}
            </span>
        );
    };
    return (
        <TransferEditor doc={doc} key={doc.localId} onDelete={onDelete}>
            <div className="text-muted-foreground text-app-caption mt-6 mb-1 font-medium">{detail.moves}</div>
            <div className="border-border border-t">
                <Line label={side(row.fromId)}>
                    <span className="font-mono tabular-nums">{money(-moves.sent, row.sentCurrency, "always")}</span>
                </Line>
                <Line label={side(row.toId)}>
                    <span className="font-mono tabular-nums">{money(row.arrived, row.arrivedCurrency, "always")}</span>
                </Line>
                {moves.apart.map((fee) => (
                    <Line key={fee.id} label={detail.fee}>
                        <span className="font-mono tabular-nums">{money(-fee.amount, ledger.currency, "always")}</span>
                    </Line>
                ))}
            </div>
        </TransferEditor>
    );
}
