import { useTimers } from "@outlayr/shared/lifecycle";
import { useState } from "react";

import { Icon } from "@/components/icon";
import { track } from "@/lib/track";

const COPIED_MS = 2000;

function selectCode() {
    const shown = document.querySelector("[data-invite-code]");
    if (shown) {
        window.getSelection()?.selectAllChildren(shown);
    }
}

export function CopyCode({ code, copied, copy }: { code: string; copied: string; copy: string }) {
    const timers = useTimers();
    const [done, setDone] = useState(false);
    const onCopied = () => {
        void track("invite_code_copied");
        setDone(true);
        timers.after(COPIED_MS, () => setDone(false));
    };
    return (
        <button
            aria-live="polite"
            className="fluid bg-surface hover:bg-foreground/5 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold active:scale-[0.98]"
            onClick={() =>
                navigator.clipboard
                    ? navigator.clipboard.writeText(code).then(onCopied).catch(selectCode)
                    : selectCode()
            }
            type="button"
        >
            <Icon name={done ? "check-circle" : "copy"} />
            {done ? copied : copy}
        </button>
    );
}
