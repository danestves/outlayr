import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import ArrowUp01Icon from "@hugeicons/core-free-icons/ArrowUp01Icon";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import { useEventListener } from "@outlayr/shared/lifecycle";
import { Button } from "panelui-web/button";
import { Sheet } from "panelui-web/sheet";
import { useState } from "react";
import type { ReactNode, Ref, RefObject } from "react";
import { useIntlayer } from "react-intlayer";

import { Glyph } from "../accounts/glyph";

/** A panel opened after the first paint slides in; one open on the first paint must not. */
export function useDockOpening(id: string | null) {
    const [dock, setDock] = useState({ animate: false, id });
    if (dock.id !== id) {
        setDock({ animate: true, id });
    }
    return dock.animate;
}

const IME_KEY_CODE = 229;

// Keys typed into these belong to the control, not to the panel around it.
const CONTROL_TARGETS = "input, textarea, select, [contenteditable=true], [role=listbox], [role=menu]";

/** The panel is no dialog, so it only takes keys while focus is inside it, on a row that opens it, or on the body. */
export function useDockedKeys({
    active,
    onClose,
    onStep,
    surface,
}: {
    active: boolean;
    onClose: () => void;
    onStep: ((by: 1 | -1) => void) | null;
    surface: RefObject<HTMLElement | null>;
}) {
    useEventListener(
        (listener) => {
            document.addEventListener("keydown", listener);
            return () => document.removeEventListener("keydown", listener);
        },
        (event: KeyboardEvent) => {
            if (
                !active ||
                event.defaultPrevented ||
                event.isComposing ||
                event.keyCode === IME_KEY_CODE ||
                event.metaKey ||
                event.ctrlKey ||
                event.altKey
            ) {
                return;
            }
            const { target } = event;
            const inPanel = target instanceof Node && surface.current?.contains(target) === true;
            const onBody = target === document.body || target === document.documentElement || target === document;
            const onOpener = target instanceof Element && target.closest("[data-recurring-opener]") !== null;
            if (!(inPanel || onBody || onOpener)) {
                return;
            }
            if (target instanceof Element) {
                if (target.closest(CONTROL_TARGETS) !== null) {
                    return;
                }
                // A dialog on top owns the keys; the sheet's own dialog also holds this panel.
                const dialog = target.closest("[role=dialog], [role=alertdialog]");
                if (dialog !== null && !(surface.current !== null && dialog.contains(surface.current))) {
                    return;
                }
            }
            if (event.key === "Escape") {
                event.preventDefault();
                onClose();
            } else if (onStep !== null && (event.key === "j" || event.key === "k")) {
                onStep(event.key === "j" ? 1 : -1);
            }
        }
    );
}

const ASIDE =
    "bg-card border-border rounded-app-xl sticky top-4 flex h-[calc(100dvh-2rem)] w-[392px] shrink-0 flex-col self-start overflow-hidden border max-xl:hidden";

export function PanelAside({
    animate,
    children,
    slotRef,
}: {
    animate: boolean;
    children: ReactNode;
    slotRef?: Ref<HTMLElement>;
}) {
    return (
        <aside className={`${ASIDE} ${animate ? "app-dock-in" : ""}`} ref={slotRef}>
            {/* 390 is the card's content box: 392 less the two 1px borders. */}
            <div className="flex h-full w-[390px] shrink-0 flex-col">{children}</div>
        </aside>
    );
}

export function PanelBar({
    docked,
    more,
    onClose,
    onStep,
    position,
    title,
}: {
    docked: boolean;
    more?: ReactNode;
    onClose: () => void;
    onStep: ((by: 1 | -1) => void) | null;
    position: ReactNode;
    title: ReactNode;
}) {
    const copy = useIntlayer("dashboard-recurring");
    const line = "border-border flex h-12 shrink-0 flex-row items-center gap-1 border-b px-4";
    const body = (
        <>
            <span className="text-muted-foreground text-app-caption min-w-0 truncate tabular-nums">{position}</span>
            <span className="ms-auto flex items-center gap-1">
                {onStep ? (
                    <>
                        <Button
                            aria-label={copy.drawer.previousItem.value}
                            onClick={() => onStep(-1)}
                            size="icon-sm"
                            variant="ghost"
                        >
                            <Glyph icon={ArrowUp01Icon} size={17} />
                        </Button>
                        <Button
                            aria-label={copy.drawer.nextItem.value}
                            onClick={() => onStep(1)}
                            size="icon-sm"
                            variant="ghost"
                        >
                            <Glyph icon={ArrowDown01Icon} size={17} />
                        </Button>
                    </>
                ) : null}
                {more}
                <Button aria-label={copy.close.value} onClick={onClose} size="icon-sm" variant="ghost">
                    <Glyph icon={Cancel01Icon} size={17} />
                </Button>
            </span>
        </>
    );
    if (docked) {
        return <div className={line}>{body}</div>;
    }
    return (
        <Sheet.Header className={line}>
            <Sheet.Title className="sr-only">{title}</Sheet.Title>
            {body}
        </Sheet.Header>
    );
}
