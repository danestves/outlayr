import { THEMES } from "@outlayr/shared/theme";

import { useIntlayer } from "@/lib/intlayer";

import { Icon } from "./icon";
import { SELECT } from "./select";

export function ThemeSwitch() {
    const { theme: labels } = useIntlayer("site");
    return (
        <label className="relative">
            <span className="sr-only">{labels.label}</span>
            <select autoComplete="off" className={SELECT} data-theme-select>
                {THEMES.map((option) => (
                    <option key={option} value={option}>
                        {labels[option]}
                    </option>
                ))}
            </select>
        </label>
    );
}

// Both icons render and CSS picks one, so the markup fits whatever theme the inline script painted.
export function ThemeToggle({ className }: { className?: string }) {
    const { theme: labels } = useIntlayer("site");
    return (
        <button aria-label={labels.label} className={className} data-theme-toggle title={labels.label} type="button">
            <Icon className="light-only text-xl" name="moon" />
            <Icon className="dark-only text-xl" name="sun" />
        </button>
    );
}
