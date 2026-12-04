import type { PickOption } from "@/components/ui/pick";

/** Case, accents and combining marks drop out so "alimentacion" finds "Alimentación". */
export const foldPickText = (text: string) => text.normalize("NFD").replaceAll(/\p{M}/gu, "").toLowerCase();

const haystack = (option: PickOption) => [option.label, option.secondary, option.short, option.balance];

export const pickMatches = (option: PickOption, query: string) => {
    const needle = foldPickText(query.trim());
    if (needle === "") {
        return true;
    }
    return haystack(option).some((part) => part !== undefined && foldPickText(part).includes(needle));
};

/** The slice of the original label the folded query covers, so the mark keeps the typed accents. */
export function pickMarkRange(label: string, query: string) {
    const needle = foldPickText(query.trim());
    if (needle === "") {
        return null;
    }
    let folded = "";
    const origin: number[] = [];
    for (let index = 0; index < label.length; index += 1) {
        const part = foldPickText(label[index] ?? "");
        for (const mark of part) {
            folded += mark;
            origin.push(index);
        }
    }
    const at = folded.indexOf(needle);
    if (at === -1) {
        return null;
    }
    return { end: (origin[at + needle.length - 1] ?? at) + 1, start: origin[at] ?? at };
}
