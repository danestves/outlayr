import * as Atom from "effect/reactivity/Atom";

/** Set by a form that saved a dated payment, so the ask waits until the person is on the tabs. */
export const paymentAlertsRequestAtom = Atom.make(false).pipe(Atom.keepAlive, Atom.withLabel("payment-alerts:request"));
