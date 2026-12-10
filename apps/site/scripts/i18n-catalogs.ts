// `generate` writes the English catalogs GT translates from src/content; `check` fails when they drift from
// src/content or from gt-lock.json, when a translation's keys or placeholders differ from English, or when it breaks
// the punctuation rules in docs/internals/i18n-glossary.md. Needs no GT credentials.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";

import { ENGLISH } from "../src/content";

const SITE = path.join(import.meta.dirname, "..");
const ROOT = path.join(SITE, "src/i18n");
// Page copy fills {{name}}; the app-ui and og strings fill {name}.
const PLACEHOLDER = /\{\{?\s*\w+\s*\}?\}/gu;
// Limits like FREE_CAPTURES come from code, so a translation must follow English when they change.
const NUMBER = /^\d+$/u;
const PUNCTUATION = [
    ["—", "an em dash"],
    [" – ", "a spaced en dash"],
    ["!", "an exclamation mark"],
    ["¡", "an exclamation mark"],
    ["...", "three dots instead of …"],
] as const;
const { locales } = JSON.parse(readFileSync(path.join(SITE, "gt.config.json"), "utf-8")) as {
    locales: readonly string[];
};
const lock = JSON.parse(readFileSync(path.join(SITE, "gt-lock.json"), "utf-8")) as {
    entries: readonly { fileId: string; versionId: string }[];
};

type Json = string | number | boolean | null | readonly Json[] | { readonly [key: string]: Json };

const fileOf = (locale: string, name: string) => path.join(ROOT, locale, `${name}.json`);
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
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
        .map(([match]) => match.replaceAll(/\s/gu, ""))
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
        } else if (translated.trim() === "" && value.trim() !== "") {
            problems.push(`${at}: empty`);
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
            problems.push(`${at}: placeholders ${placeholders(translated) || "none"} should be ${placeholders(value)}`);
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

// GT keys its lock by the English file's path and hashes its exact text, so an edit it hasn't translated shows here.
function untranslated(name: string): boolean {
    const file = `src/i18n/en/${name}.json`;
    const entry = lock.entries.find(({ fileId }) => fileId === sha256(file));
    return entry?.versionId !== sha256(readFileSync(path.join(SITE, file), "utf-8"));
}

function check() {
    const names = new Set(english.map(([name]) => name));
    const problems = english
        .filter(([name, copy]) => !isDeepStrictEqual(readCatalog(fileOf("en", name)), copy))
        .map(([name]) => `en/${name}.json: out of date with src/content`);
    if (problems.length === 0) {
        problems.push(
            ...english
                .filter(([name]) => untranslated(name))
                .map(([name]) => `en/${name}.json: changed since the last gt translate`)
        );
    }
    const known = new Set(["en", ...locales]);
    // The runtime reads any language folder, so one gt.config.json doesn't list would ship unchecked.
    for (const locale of readdirSync(ROOT).filter((entry) => !known.has(entry))) {
        problems.push(`${locale}: not a locale in gt.config.json`);
    }
    for (const locale of known) {
        const files = existsSync(path.join(ROOT, locale)) ? readdirSync(path.join(ROOT, locale)) : [];
        problems.push(
            ...files
                .filter((file) => file.endsWith(".json") && !names.has(path.basename(file, ".json")))
                .map((file) => `${locale}/${file}: no English source`)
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
            "\nRun `vp run i18n:translate` in apps/site, which regenerates English and translates what changed."
        );
        process.exitCode = 1;
    } else {
        console.log(`${english.length} catalogs match English and gt-lock.json in ${locales.join(", ")}.`);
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
