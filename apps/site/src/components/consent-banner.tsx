import { useIntlayer } from "@/lib/intlayer";

import { LocalizedLink } from "./localized-link";
import { SELECT } from "./select";

/** Hidden until scripts/site.ts learns that this visitor has to be asked. */
export function ConsentBanner() {
    const { consent: labels } = useIntlayer("site");
    return (
        <section
            aria-label={labels.label}
            className="glass fixed bottom-4 left-4 z-40 w-[min(24rem,calc(100vw-2rem))] rounded-3xl p-6 print:hidden"
            data-consent="banner"
            hidden
        >
            <div className="flex items-baseline justify-between gap-4">
                <h2 className="text-sm font-semibold">{labels.label}</h2>
                <LocalizedLink
                    className="fluid text-muted hover:text-foreground text-sm underline underline-offset-4"
                    hash={labels.anchor}
                    to="/privacy"
                >
                    {labels.privacy}
                </LocalizedLink>
            </div>
            <p className="text-muted mt-2 text-sm">{labels.body}</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                    className="fluid border-border hover:bg-foreground/5 rounded-full border px-3 py-2 text-sm font-semibold active:scale-[0.98]"
                    data-consent-choice="denied"
                    type="button"
                >
                    {labels.decline}
                </button>
                <button
                    className="fluid bg-foreground text-background rounded-full px-3 py-2 text-sm font-semibold hover:opacity-90 active:scale-[0.98]"
                    data-consent-choice="granted"
                    type="button"
                >
                    {labels.allow}
                </button>
            </div>
        </section>
    );
}

export function ConsentSwitch() {
    const { consent: labels } = useIntlayer("site");
    return (
        <label className="relative" data-consent="switch" hidden>
            <span className="sr-only">{labels.label}</span>
            <select autoComplete="off" className={SELECT} data-consent-select>
                <option value="granted">
                    {labels.label} · {labels.allow}
                </option>
                <option value="denied">
                    {labels.label} · {labels.decline}
                </option>
            </select>
        </label>
    );
}
