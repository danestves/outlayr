import { pageCopy, pageLocale } from "@/lib/intlayer.browser";
import { readingOf } from "@/lib/try-reading";
import type { Reading } from "@/lib/try-reading";

function icon({ glyph, logo }: Reading, size: number) {
    if (!logo) {
        return glyph;
    }
    const image = new Image(size, size);
    image.alt = "";
    image.src = `/media/logos/${logo}.webp`;
    return image;
}

function field({ label, value }: Reading["fields"][number]) {
    const item = document.createElement("li");
    const name = document.createElement("span");
    const text = document.createElement("b");
    name.textContent = label;
    text.textContent = value;
    item.append(name, text);
    return item;
}

/** Reads the sentence in `input` as it is typed. */
export function startClose(section: HTMLElement, input: HTMLInputElement) {
    const copy = pageCopy("landing-close");
    const locale = pageLocale();
    const parts = (name: string) => section.querySelectorAll<HTMLElement>(`[data-try="${name}"]`);

    const show = (reading: Reading) => {
        for (const name of ["amount", "name", "sub"] as const) {
            for (const part of parts(name)) {
                part.textContent = reading[name];
            }
        }
        for (const part of parts("icon")) {
            part.replaceChildren(icon(reading, Number(part.dataset.size)));
        }
        for (const part of parts("fields")) {
            part.replaceChildren(...reading.fields.map(field));
        }
    };
    const read = () => {
        const sentence = input.value;
        const empty = sentence.trim() === "";
        for (const card of parts("card")) {
            card.hidden = empty;
        }
        if (!empty) {
            show(readingOf(sentence, copy, section.dataset.currency ?? "USD", locale));
        }
    };
    input.addEventListener("input", read);
    read();
}
