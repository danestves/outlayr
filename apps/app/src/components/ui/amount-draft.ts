import { useEventListener } from "@outlayr/shared/lifecycle";
import { useRef, useState } from "react";
import type { RefObject } from "react";

/** True while any of a form's amount fields still holds a draft. */
export const anyPendingDraft = (...drafts: { pending: boolean }[]) => drafts.some((draft) => draft.pending);

/** A form's amount field: the ref answers a submit, the state repaints the warn. */
export function useAmountDraft() {
    const held = useRef(false);
    const [pending, setPending] = useState(false);
    const report = (next: boolean) => {
        held.current = next;
        setPending((last) => (last === next ? last : next));
    };
    return { held, pending, report };
}

/**
 * A pending draft refuses the form's own submit. Listening on the document in capture runs before React's
 * root-dispatched onSubmit, and finds the form at submit time since the field can mount before its input does.
 */
export function useSubmitGuard(
    input: RefObject<HTMLInputElement | null>,
    held: RefObject<boolean>,
    warn: () => void
): void {
    useEventListener(
        (guard: (event: SubmitEvent) => void) => {
            document.addEventListener("submit", guard, true);
            return () => document.removeEventListener("submit", guard, true);
        },
        (event: SubmitEvent) => {
            const form = input.current?.form;
            if (!held.current || !form || event.target !== form) {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            warn();
        }
    );
}
