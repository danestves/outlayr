import { createContext, use } from "react";

import { SwipeableTransactionRow } from "./swipeable-transaction-row";
import type { SwipeableTransactionRowProps } from "./swipeable-transaction-row";

/** The entry the three-column detail shows, highlighted in every list on screen. */
export const LogSelectedIdContext = createContext<string | null>(null);

export function useLogSelectedId(): string | null {
    return use(LogSelectedIdContext);
}

/** A day-list row that marks itself while the detail beside the list shows it. */
export function LogListRow(props: Omit<SwipeableTransactionRowProps, "selected">) {
    const selectedId = useLogSelectedId();
    return <SwipeableTransactionRow {...props} selected={selectedId === props.transaction.id} />;
}
