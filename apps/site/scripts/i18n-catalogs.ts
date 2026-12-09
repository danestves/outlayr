// `generate` writes the English catalogs GT translates from src/content; `check` fails when they drift from
// src/content, when a translation's keys or placeholders differ from English, or when it breaks the punctuation
// rules in docs/internals/i18n-glossary.md. Needs no GT credentials.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";

import { ENGLISH } from "../src/content";

const ROOT = path.join(import.meta.dirname, "../src/i18n");
const PLACEHOLDER = /\{\{\s*(\w+)\s*\}\}/gu;
// Limits like FREE_CAPTURES come from code, so a translation must follow English when they change.
const NUMBER = /^\d+$/u;
const PUNCTUATION = [
    ["—", "an em dash"],
    [" – ", "a spaced en dash"],
    ["!", "an exclamation mark"],
    ["¡", "an exclamation mark"],
    ["...", "three dots instead of …"],
] as const;
const { locales } = JSON.parse(readFileSync(path.join(import.meta.dirname, "../gt.config.json"), "utf-8")) as {
    locales: readonly string[];
};

type Json = string | number | boolean | null | readonly Json[] | { readonly [key: string]: Json };

const fileOf = (locale: string, name: string) => path.join(ROOT, locale, `${name}.json`);
const english: readonly (readonly [string, Json])[] = Object.entries(ENGLISH);

function readCatalog(file: string): Json | undefined {
    try {
        return JSON.parse(readFileSync(file, "utf-8")) as Json;
    } catch {
        return undefined;
    }
}

function* leaves(node: Json, at: string): Generator<readonly [string, Json]> {
    if (node instanceof Object) {
        for (const [key, child] of Object.entries(node)) {
            yield* leaves(child, `${at}.${key}`);
        }
    } else {
        yield [at, node];
    }
}

// Copy joined into sentences, like site.colon, needs its edge spaces; translators tend to trim them.
const dropsEdgeSpace = (source: string, translated: string) =>
    (/^\s/u.test(source) && !/^\s/u.test(translated)) || (/\s$/u.test(source) && !/\s$/u.test(translated));

const placeholders = (text: string) =>
    [...text.matchAll(PLACEHOLDER)]
        .map(([, name]) => name)
        .toSorted()
        .join(",");

function compare(source: Json, translation: Json, catalog: string): string[] {
    const expected = new Map(leaves(source, catalog));
    const actual = new Map(leaves(translation, catalog));
    const problems = [...actual.keys()].filter((at) => !expected.has(at)).map((at) => `${at}: not in English`);
    for (const [at, value] of expected) {
        const translated = actual.get(at);
        if (translated === undefined) {
            problems.push(`${at}: missing`);
        } else if (value instanceof Object || translated instanceof Object) {
            problems.push(`${at}: shape differs from English`);
        } else if (typeof value !== "string" || typeof translated !== "string") {
            if (value !== translated) {
                problems.push(`${at}: ${JSON.stringify(translated)} should stay ${JSON.stringify(value)}`);
            }
        } else if (NUMBER.test(value) && value !== translated) {
            problems.push(`${at}: ${JSON.stringify(translated)} should stay ${JSON.stringify(value)}`);
        } else if (dropsEdgeSpace(value, translated)) {
            problems.push(`${at}: drops a leading or trailing space English has`);
        } else if (placeholders(value) === placeholders(translated)) {
            problems.push(
                ...PUNCTUATION.filter(([mark]) => translated.includes(mark) && !value.includes(mark)).map(
                    ([, name]) => `${at}: has ${name}`
                )
            );
        } else {
            problems.push(`${at}: placeholders {{${placeholders(translated)}}} should be {{${placeholders(value)}}}`);
        }
    }
    return problems;
}

function generate() {
    mkdirSync(path.join(ROOT, "en"), { recursive: true });
    for (const [name, copy] of english) {
        writeFileSync(fileOf("en", name), JSON.stringify(copy, null, 2));
    }
    console.log(`Wrote ${english.length} English catalogs to src/i18n/en.`);
}

function check() {
    const names = new Set(english.map(([name]) => name));
    const problems = english
        .filter(([name, copy]) => !isDeepStrictEqual(readCatalog(fileOf("en", name)), copy))
        .map(([name]) => `en/${name}.json: out of date with src/content`);
    for (const locale of ["en", ...locales]) {
        const files = readdirSync(path.join(ROOT, locale)).map((file) => path.basename(file, ".json"));
        problems.push(
            ...files.filter((name) => !names.has(name)).map((name) => `${locale}/${name}.json: no English source`)
        );
    }
    for (const locale of locales) {
        for (const [name, copy] of english) {
            const translation = readCatalog(fileOf(locale, name));
            problems.push(
                ...(translation === undefined
                    ? [`${locale}/${name}.json: missing`]
                    : compare(copy, translation, name).map((problem) => `${locale}/${problem}`))
            );
        }
    }
    if (problems.length > 0) {
        console.error(problems.join("\n"));
        console.error(
            "\nRun `vp run i18n:generate` in apps/site, then translate the new copy with `vp run i18n:translate` or by hand."
        );
        process.exitCode = 1;
    } else {
        console.log(`${english.length} catalogs match English in ${locales.join(", ")}.`);
    }
}

const [command] = process.argv.slice(2);
if (command === "generate") {
    generate();
} else if (command === "check") {
    check();
} else {
    console.error("Usage: vpx scripts/i18n-catalogs.ts generate|check");
    process.exitCode = 1;
}
