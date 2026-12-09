export interface SettingsSearchCandidate {
    /** Names not shown as the row title: the section, the page trail and the synonyms. */
    context: string;
    id: string;
    title: string;
}

interface Ranked {
    id: string;
    order: number;
    score: number;
}

const TITLE_WORD = 0;
const TITLE = 1;
const CONTEXT = 2;

function fold(value: string): string {
    return value
        .normalize("NFD")
        .replaceAll(/\p{Diacritic}/gu, "")
        .toLowerCase();
}

/**
 * Every word must appear in the title or the context, as a device's Settings search does. Results rank a title word
 * that starts with the first word above a title that merely contains it, and both above a context-only match.
 */
export function matchSettings(candidates: readonly SettingsSearchCandidate[], query: string): string[] {
    const words = fold(query).trim().split(/\s+/).filter(Boolean);
    const [first] = words;
    if (first === undefined) {
        return [];
    }
    const ranked: Ranked[] = [];
    for (const [order, candidate] of candidates.entries()) {
        const title = fold(candidate.title);
        const context = fold(candidate.context);
        if (!words.every((word) => title.includes(word) || context.includes(word))) {
            continue;
        }
        let score = CONTEXT;
        if (title.includes(first)) {
            score = title.split(/\s+/).some((word) => word.startsWith(first)) ? TITLE_WORD : TITLE;
        }
        ranked.push({ id: candidate.id, order, score });
    }
    ranked.sort((a, b) => a.score - b.score || a.order - b.order);
    return ranked.map((entry) => entry.id);
}
