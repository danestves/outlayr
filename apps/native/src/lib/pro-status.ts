import type { HeldPlan } from "@outlayr/money/pro-catalog";
import * as Effect from "effect/Effect";
import * as Atom from "effect/reactivity/Atom";
import type { Store } from "react-native-purchases";

import type { HeldProduct } from "@/domain/held-products";
import type { ProStatus } from "@/domain/pro-status";
import { onCustomerInfoUpdated, proTerm } from "@/lib/revenuecat";

interface ProTermView {
    /** Bank sync, from the add-on or a plan that includes it. */
    readonly banking: boolean;
    /** The add-on's own term, whose next charge is the one a lifetime owner sees. */
    readonly bankingStatus: ProStatus | null;
    readonly held: readonly HeldProduct[];
    readonly manageUrl: string | null;
    readonly paidProductId: string | null;
    /** The product behind the Pro entitlement, trial included. */
    readonly productId: string | null;
    readonly plan: HeldPlan | null;
    /** The latest purchase or renewal, so a trial counts its days from its own start. */
    readonly periodStart: Date | null;
    /** When this entitlement was first bought, whatever the renewals since. */
    readonly since: Date | null;
    readonly status: ProStatus | null;
    /** Where the Pro entitlement was bought; only that store can replace it. */
    readonly store: Store | null;
}

export const UNKNOWN_PRO_TERM: ProTermView = {
    banking: false,
    bankingStatus: null,
    held: [],
    manageUrl: null,
    paidProductId: null,
    productId: null,
    plan: null,
    periodStart: null,
    since: null,
    status: null,
    store: null,
};

export const proTermAtom = Atom.family((configured: boolean) =>
    Atom.make((get) => {
        if (!configured) {
            return Effect.succeed(UNKNOWN_PRO_TERM);
        }
        get.addFinalizer(
            onCustomerInfoUpdated(() => {
                get.refreshSelf();
            })
        );
        return proTerm().pipe(Effect.orElseSucceed(() => UNKNOWN_PRO_TERM));
    }).pipe(Atom.withLabel("revenuecat:pro-term"))
);
