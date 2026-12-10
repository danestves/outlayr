import { useState } from "react";

interface Field {
    echoes: readonly string[];
    seen: string;
    text: string;
}

// React puts a controlled input back to its value right after onChange, and a URL value only changes once the
// router commits, so fast typing lost keys. The field keeps its own text and ignores the URL echoing its writes;
// the router can skip a superseded write, so the newest match clears every older echo with it.
export function useUrlText(value: string, write: (next: string) => void) {
    const [field, setField] = useState<Field>({ echoes: [], seen: value, text: value });
    if (value !== field.seen) {
        const echo = field.echoes.lastIndexOf(value);
        setField(
            echo === -1
                ? { echoes: [], seen: value, text: value }
                : { echoes: field.echoes.slice(echo + 1), seen: value, text: field.text }
        );
    }
    const change = (next: string) => {
        setField((current) => ({ ...current, echoes: [...current.echoes, next], text: next }));
        write(next);
    };
    return [field.text, change] as const;
}
