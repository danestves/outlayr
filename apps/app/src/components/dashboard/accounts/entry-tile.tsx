import ArrowDataTransferHorizontalIcon from "@hugeicons/core-free-icons/ArrowDataTransferHorizontalIcon";
import BalanceScaleIcon from "@hugeicons/core-free-icons/BalanceScaleIcon";
import { entryLook } from "@outlayr/money/ledger-log";

import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { LookTile, MerchantTile } from "@/components/ledger/tiles";

import { ICON_TILE } from "./accounts-ui";
import { Glyph } from "./glyph";
import type { AccountEntry } from "./model";

export function EntryTile({ entry, imageUrl }: { entry: AccountEntry; imageUrl?: string }) {
    const { ledger } = useDashboard();
    if (entry.kind !== "entry") {
        return (
            <span className={ICON_TILE}>
                <Glyph icon={entry.adjustment ? BalanceScaleIcon : ArrowDataTransferHorizontalIcon} size={14} />
            </span>
        );
    }
    const source = ledger.books.transactions.find((row) => row.localId === entry.rowId);
    const category = ledger.books.categories.find((row) => row.localId === source?.categoryId);
    const look = source ? entryLook(source, category) : null;
    if (imageUrl || !(look?.icon || look?.emoji)) {
        return <MerchantTile imageUrl={imageUrl} name={entry.title || "?"} size="lg" />;
    }
    return <LookTile look={look} plain size="lg" />;
}
