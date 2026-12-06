import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { isDeclaredLocale } from "intlayer";

import { OG_ACCENTS, OG_FIGURE_LIMIT, OG_SUBTITLE_LIMIT, OG_TITLE_LIMIT, OG_WHEN_LIMIT, ogCard } from "@/lib/og";
import type { OgCard } from "@/lib/og";

const SPACE = 0x20;
const DELETE = 0x7f;
const printable = (value: string) =>
    [...value].every((char) => {
        const code = char.codePointAt(0) ?? 0;
        return code >= SPACE && code !== DELETE;
    });

const text = (limit: number) =>
    Schema.String.check(
        Schema.isMinCodePoints(1),
        Schema.isMaxCodePoints(limit),
        Schema.makeFilter(printable, { expected: "text without control characters" })
    );

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/u;
const COUNTRY = /^[A-Z]{2}$/u;
const MAX_MINUTES = 120;

const day = Schema.String.check(
    Schema.isPattern(ISO_DAY),
    Schema.makeFilter(
        (value: string) => {
            const parsed = new Date(`${value}T00:00:00Z`);
            return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
        },
        { expected: "a real day" }
    )
);

const base = {
    accent: Schema.optionalKey(Schema.Literals(OG_ACCENTS)),
    locale: Schema.String.pipe(Schema.refine(isDeclaredLocale)),
    subtitle: Schema.optionalKey(text(OG_SUBTITLE_LIMIT)),
    title: text(OG_TITLE_LIMIT),
};

const OgSearch = Schema.Union([
    Schema.Struct({
        ...base,
        day: Schema.optionalKey(day),
        kind: Schema.Literal("blog"),
        minutes: Schema.optionalKey(
            Schema.NumberFromString.check(Schema.isInt(), Schema.isBetween({ maximum: MAX_MINUTES, minimum: 1 }))
        ),
    }),
    Schema.Struct({
        ...base,
        country: Schema.optionalKey(Schema.String.check(Schema.isPattern(COUNTRY))),
        kind: Schema.Literal("country"),
    }),
    Schema.Struct({ ...base, day, kind: Schema.Literal("legal") }),
    Schema.Struct({
        ...base,
        kind: Schema.Literal("pricing"),
        monthly: text(OG_FIGURE_LIMIT),
        yearly: text(OG_FIGURE_LIMIT),
    }),
    Schema.Struct({
        ...base,
        figure: Schema.optionalKey(text(OG_FIGURE_LIMIT)),
        kind: Schema.Literal("tool"),
        when: Schema.optionalKey(text(OG_WHEN_LIMIT)),
    }),
    Schema.Struct({ ...base, kind: Schema.Literals(["compare", "guide", "help", "home", "page"]) }),
]);

const decodeOgSearch = Schema.decodeUnknownOption(OgSearch);

/** Reads /og.png's query. Anything off the template's limits is undefined, and the caller serves the static card. */
export function parseOgSearch(search: URLSearchParams): OgCard | undefined {
    return Option.getOrUndefined(
        Option.map(decodeOgSearch(Object.fromEntries(search)), ({ subtitle, title, ...options }) =>
            ogCard(title, subtitle ?? "", options)
        )
    );
}
