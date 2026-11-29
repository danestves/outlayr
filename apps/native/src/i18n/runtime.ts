import { CATALOGS, EN } from "./catalog";
import type { TranslatableKey } from "./catalog";
import { DEFAULT_LANGUAGE } from "./languages";
import type { Language } from "./languages";
import { translate } from "./translate";
import type { TranslationParams } from "./translate";

let current: Language = DEFAULT_LANGUAGE;

const languageListeners = new Set<() => void>();

// Notified only on a change: the provider calls this on every render, and background work needs one signal per switch.
export function setRuntimeLanguage(language: Language): void {
    if (language === current) {
        return;
    }
    current = language;
    for (const listener of languageListeners) {
        listener();
    }
}

export function subscribeRuntimeLanguage(listener: () => void): () => void {
    languageListeners.add(listener);
    return () => {
        languageListeners.delete(listener);
    };
}

export function runtimeLanguage(): Language {
    return current;
}

/**
 * For code hooks cannot reach: the root error boundary, which renders in place of the provider tree, and background
 * work. It does not re-render on a language change; components use `useTranslation`.
 */
export function translateNow(key: TranslatableKey, params?: TranslationParams): string {
    return translateIn(current, key, params);
}

export function translateIn(language: Language, key: TranslatableKey, params?: TranslationParams): string {
    return translate(key, {
        catalog: CATALOGS[language] ?? EN,
        fallback: EN,
        params,
    });
}
