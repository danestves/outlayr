import type { Ledger } from "./dashboard-series-ledger";
import { baseOf, draftOf, editedEntry, entryProblem, isFinanced } from "./entry-writes";
import type { Doc, EntryProblem, EntryValues } from "./entry-writes";
import type { CommitRow } from "./ledger-committer";
import type { RecordBooks } from "./ledger-db";
import { splitProblem } from "./record-writes";

const MINUTE_MS = 60_000;

/** What a bulk action asks of one entry's form, or null when it does not apply to that entry. */
export type BulkChange = (values: EntryValues) => Partial<EntryValues> | null;

export const toCategory =
    (categoryId: string, income: boolean): BulkChange =>
    (values) =>
        values.income === income ? { categoryId } : null;

/** The entry keeps its amount and currency: a new account changes where the money sat, not how much it was. */
export const toAccount =
    (accountId: string): BulkChange =>
    () => ({ accountId });

/** `day` is the ledger's yyyy-mm-dd. Each entry keeps its own time, so the day's order stays. */
export const toDay =
    (day: string): BulkChange =>
    ({ dateText }) => ({ dateText: `${day}${dateText.slice(day.length)}` });

/** `text` is typed in the entry's own currency; income or expense decides the sign, so it carries none. */
export const toAmount =
    (text: string): BulkChange =>
    () => ({ amountText: text });

/** Why one entry refused a change: a single-entry rule, or an entry these writes never touch. */
export type EditRefusal = EntryProblem | "locked" | "skipped";

/**
 * The live entry the drawer's rules let a change rewrite: not a transfer leg, a card fee or a plan's charge.
 * A plan's purchase is editable as on the phone, and its plan keeps the schedule it already has.
 */
export function editableDoc(books: Ledger["books"], id: string) {
    const doc = books.transactions.find((row) => row.localId === id && row.deletedAt === null);
    return doc && doc.feeForId == null && doc.transferId == null && doc.installmentId == null ? doc : undefined;
}

/**
 * The rows that apply one change to one entry through the single-entry rules, so a fee, frozen USD and a schedule
 * move as they do in the drawer. Transfers, card fees and plan charges are locked.
 */
export function entryEdit(
    ledger: Ledger,
    records: RecordBooks,
    id: string,
    change: BulkChange,
    feeNoteOf: (values: EntryValues) => string,
    at = Date.now()
): EditResult {
    const doc = editableDoc(ledger.books, id);
    return doc ? docEdit(ledger, records, doc, change, feeNoteOf, at) : { refusal: "locked" };
}

type EditResult = { refusal: EditRefusal } | { rows: CommitRow[] };

function docEdit(
    ledger: Ledger,
    records: RecordBooks,
    doc: Doc,
    change: BulkChange,
    feeNoteOf: (values: EntryValues) => string,
    at: number
): EditResult {
    const base = baseOf(ledger, doc);
    const patch = change(base.start);
    if (!patch) {
        return { refusal: "skipped" };
    }
    const values = { ...base.start, ...patch };
    const planned = draftOf(ledger, values, base, "");
    // The form's text stops at the minute, and entries logged in the same minute order by what is under it.
    const moved = values.dateText === base.start.dateText ? 0 : doc.date % MINUTE_MS;
    const draft = { ...planned, date: planned.date + moved, feeNote: feeNoteOf(values) };
    const problem =
        entryProblem(ledger, draft, doc, at) ??
        splitProblem(
            records,
            { amount: doc.amount, currency: doc.currency ?? ledger.currency, id: doc.localId },
            draft
        );
    return problem === null ? { rows: editedEntry(ledger, doc, draft, at) } : { refusal: problem };
}

/**
 * {@link entryEdit} over many entries. Anything refused stays as it is and counts as skipped, and so does a plan's
 * purchase: only an edit made to it alone may move what its plan was priced from.
 */
export function bulkEdited(
    ledger: Ledger,
    records: RecordBooks,
    ids: Iterable<string>,
    change: BulkChange,
    feeNoteOf: (values: EntryValues) => string,
    at = Date.now()
) {
    const rows: CommitRow[] = [];
    let count = 0;
    let skipped = 0;
    for (const id of ids) {
        const doc = editableDoc(ledger.books, id);
        const edit =
            doc && !isFinanced(ledger.books, doc)
                ? docEdit(ledger, records, doc, change, feeNoteOf, at)
                : { refusal: "locked" as const };
        if ("rows" in edit) {
            rows.push(...edit.rows);
            count += 1;
        } else {
            skipped += 1;
        }
    }
    return { count, rows, skipped };
}
