import type { Locale } from "@outlayr/shared/i18n";
import { useLocale as useRequestLocale } from "astro-intlayer";
import { getIntlayer } from "intlayer";

import { template } from "./template";
import type { Template, Templated } from "./template";

export type CopyKey = Parameters<typeof getIntlayer>[0];
export type Copy<Key extends CopyKey> = Templated<ReturnType<typeof getIntlayer<Key>>>;

type Insert = (values: Readonly<Record<string, string>>) => string;
type Node<Leaf> =
    | string
    | number
    | boolean
    | null
    | Leaf
    | readonly Node<Leaf>[]
    | { readonly [key: string]: Node<Leaf> };
type Filled = Node<Template>;

const ECHO: Parameters<Insert>[0] = new Proxy({}, { get: (_, name) => `{{${String(name)}}}` });

function withTemplates(node: Node<Insert>): Filled {
    // oxlint-disable-next-line anti-slop/no-runtime-typeof -- an `insert()` entry is the one function in a dictionary
    if (typeof node === "function") {
        // Filled with its own field names, an `insert()` entry gives back its text.
        const text = node(ECHO);
        // A page prints it for its islands; intlayer.browser.ts turns { insert } back into a function.
        return Object.assign(template(text), { toJSON: () => ({ insert: text }) });
    }
    if (Array.isArray(node)) {
        return node.map(withTemplates);
    }
    return node instanceof Object
        ? Object.fromEntries(Object.entries(node).map(([key, child]) => [key, withTemplates(child)]))
        : node;
}

const copies = new Map<string, Filled>();

/** The site's copy for one dictionary; the browser's version is intlayer.browser.ts. */
export function copyFor<Key extends CopyKey>(key: Key, locale: Locale): Copy<Key> {
    const id = `${locale}:${key}`;
    if (!copies.has(id)) {
        // SAFETY: a built dictionary holds only text, numbers, flags, lists, maps and `insert()` entries.
        copies.set(id, withTemplates(getIntlayer(key, locale) as Node<Insert>));
    }
    // SAFETY: the map holds under this id what withTemplates made of this key's dictionary.
    return copies.get(id) as Copy<Key>;
}

export const useLocale = () => ({ locale: useRequestLocale().locale });

export const useIntlayer = <Key extends CopyKey>(key: Key): Copy<Key> => copyFor(key, useLocale().locale);
