import type { DetailActionsProps } from "./detail-actions";

// Nothing on Android: a pushed account detail keeps the header toolbar, and Balances never splits there.
export function DetailActions(_props: DetailActionsProps) {
    return null;
}
