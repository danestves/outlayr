import type { Locale } from "@outlayr/shared/i18n";

import type { Copy, CopyKey } from "./intlayer";
import { template } from "./template";

export const COPY_ID = "copy";

let page: { copy: { readonly [Key in CopyKey]?: Copy<Key> }; locale: Locale } | undefined;

function readPage() {
    page ??= JSON.parse(document.querySelector(`#${COPY_ID}`)?.textContent ?? "{}", (_, node) =>
        node?.insert === undefined ? node : template(node.insert)
    );
    return page;
}

export const pageLocale = (): Locale => readPage()?.locale ?? "en";

/** The copy the page printed for its islands; see island-copy.astro. */
export function pageCopy<Key extends CopyKey>(key: Key): Copy<Key> {
    const copy = readPage()?.copy[key];
    if (copy === undefined) {
        throw new Error(`This page prints no "${key}" copy for its islands`);
    }
    return copy;
}

/** A page has one locale, so the browser ignores the one it is given. */
export const copyFor: typeof import("./intlayer").copyFor = (key) => pageCopy(key);

export const useIntlayer = pageCopy;

export const useLocale = () => ({ locale: pageLocale() });
