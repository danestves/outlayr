import { AsyncLocalStorage } from "node:async_hooks";

import { DEFAULT_LOCALE } from "@outlayr/shared/i18n";
import type { SiteLocale } from "@outlayr/shared/i18n";

import { ENGLISH } from "@/content";

import { template } from "./template";
import type { Template } from "./template";

type English = typeof ENGLISH;
export type CopyKey = keyof English;

type Fields<Text extends string> = Text extends `${string}{{${infer Field}}}${infer Rest}`
    ? Field | Fields<Rest>
    : never;

/** A catalog as pages read it: text with `{{field}}` placeholders becomes a template filled at the call site. */
export type Templated<T> = T extends string
    ? [Fields<T>] extends [never]
        ? string
        : Template<Fields<T>>
    : T extends object
      ? { readonly [Key in keyof T]: Templated<T[Key]> }
      : T;

export type Copy<Key extends CopyKey> = Templated<English[Key]>;

const PLACEHOLDER = /\{\{\s*\w+\s*\}\}/u;

// Only English is typed; vp run i18n:check keeps every other catalog's keys and placeholders equal to it.
type Catalog = string | number | boolean | null | readonly Catalog[] | { readonly [key: string]: Catalog };
type Filled = string | number | boolean | null | Template | readonly Filled[] | { readonly [key: string]: Filled };

const CATALOGS = import.meta.glob<Catalog>("../i18n/*/*.json", { eager: true, import: "default" });

function withTemplates(node: Catalog): Filled {
    // oxlint-disable-next-line anti-slop/no-runtime-typeof -- catalogs are JSON, so a leaf's type is only known at runtime
    if (typeof node === "string") {
        // A page prints it for its islands; copy.browser.ts turns { insert } back into a template.
        return PLACEHOLDER.test(node) ? Object.assign(template(node), { toJSON: () => ({ insert: node }) }) : node;
    }
    if (Array.isArray(node)) {
        return node.map(withTemplates);
    }
    return node instanceof Object
        ? Object.fromEntries(Object.entries(node).map(([key, child]) => [key, withTemplates(child)]))
        : node;
}

const copies = new Map<string, Filled>();

/** One catalog in one language; a language with no catalog of its own reads English. Browser side: copy.browser.ts. */
export function copyFor<Key extends CopyKey>(key: Key, locale: SiteLocale): Copy<Key> {
    const id = `${locale}:${key}`;
    if (!copies.has(id)) {
        copies.set(id, withTemplates(CATALOGS[`../i18n/${locale}/${key}.json`] ?? ENGLISH[key]));
    }
    // SAFETY: English types the catalog, and i18n:check holds every translation to English's keys and placeholders.
    return copies.get(id) as Copy<Key>;
}

const requestLocale = new AsyncLocalStorage<SiteLocale>();

/** Renders a request in one language, so code below it reads that language without being handed it. */
export const inLocale = <Result>(locale: SiteLocale, render: () => Result): Result => requestLocale.run(locale, render);

export const useLocale = () => ({ locale: requestLocale.getStore() ?? DEFAULT_LOCALE });

export const useCopy = <Key extends CopyKey>(key: Key): Copy<Key> => copyFor(key, useLocale().locale);
