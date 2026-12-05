import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { isDeclaredLocale } from "intlayer";

import { OG_ACCENTS, OG_KINDS, OG_SUBTITLE_LIMIT, OG_TITLE_LIMIT, ogCard } from "@/lib/og";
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

const OgSearch = Schema.Struct({
    accent: Schema.optionalKey(Schema.Literals(OG_ACCENTS)),
    kind: Schema.Literals(OG_KINDS),
    locale: Schema.String.pipe(Schema.refine(isDeclaredLocale)),
    subtitle: Schema.optionalKey(text(OG_SUBTITLE_LIMIT)),
    title: text(OG_TITLE_LIMIT),
});

const decodeOgSearch = Schema.decodeUnknownOption(OgSearch);

/** Reads /og.png's query. Anything off the template's limits is undefined, and the caller serves the static card. */
export function parseOgSearch(search: URLSearchParams): OgCard | undefined {
    return Option.getOrUndefined(
        Option.map(decodeOgSearch(Object.fromEntries(search)), ({ accent, kind, locale, subtitle, title }) =>
            ogCard(title, subtitle ?? "", { accent, kind, locale })
        )
    );
}
