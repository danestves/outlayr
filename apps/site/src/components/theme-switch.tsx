import { THEMES, chooseTheme, readTheme, subscribeTheme } from "@outlayr/shared/theme";
import { useSyncExternalStore } from "react";
import { useIntlayer } from "react-intlayer";

import { Icon } from "./icon";
import { SELECT } from "./select";

export function ThemeSwitch() {
    const { theme: labels } = useIntlayer("site");
    const theme = useSyncExternalStore(subscribeTheme, readTheme, () => "system");

    return (
        <label className="relative">
            <span className="sr-only">{labels.label}</span>
            <select
                className={SELECT}
                onChange={(event) => {
                    const choice = THEMES.find((option) => option === event.target.value);
                    if (choice) {
                        chooseTheme(choice);
                    }
                }}
                value={theme}
            >
                {THEMES.map((option) => (
                    <option key={option} value={option}>
                        {labels[option].value}
                    </option>
                ))}
            </select>
        </label>
    );
}

function flipTheme() {
    chooseTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
}

// Both icons render and CSS picks one, so the server markup matches whatever theme the inline script painted.
export function ThemeToggle({ className }: { className?: string }) {
    const { theme: labels } = useIntlayer("site");
    return (
        <button
            aria-label={labels.label.value}
            className={className}
            onClick={flipTheme}
            title={labels.label.value}
            type="button"
        >
            <Icon className="light-only text-xl" name="moon" />
            <Icon className="dark-only text-xl" name="sun" />
        </button>
    );
}
