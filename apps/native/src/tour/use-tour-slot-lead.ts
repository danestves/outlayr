import { useMirror } from "@/lib/lifecycle";

import { useTour } from "./tour-context";
import type { TourSlotId } from "./tour-geometry";

/** For a toolbar whose items come and go: how many iPhone Duo's column stacks above the slot's item. */
export function useTourSlotLead(slot: TourSlotId, itemsAbove: number): void {
    const { setSlotLead } = useTour();
    useMirror([slot, itemsAbove], () => {
        setSlotLead(slot, itemsAbove);
        return () => setSlotLead(slot, 0);
    });
}
