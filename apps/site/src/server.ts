import { htmlToMarkdown } from "@mdream/js";
import type { ElementNode } from "@mdream/js";
import { clean } from "@mdream/js/clean";
import { negotiateContent } from "@mdream/js/negotiate";
import { createPlugin, filterPlugin, frontmatterPlugin, isolateMainPlugin } from "@mdream/js/plugins";
import { isPublished, pageUrl } from "@outlayr/shared/i18n";
import type { Locale } from "@outlayr/shared/i18n";
import { SITE_URL } from "@outlayr/shared/urls";
import handler, { createServerEntry } from "@tanstack/react-start/server-entry";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { defaultLocale, localeDetector, locales } from "intlayer";

import llms from "../public/llms.txt?raw";
import {
    SEARCH_PATH,
    buildIndex,
    formatResults,
    queryTerms,
    search,
    splitSections,
    withAgentFrontMatter,
} from "./lib/agent-search";
import type { SearchIndex } from "./lib/agent-search";
import { sitePages } from "./lib/site-pages";

const HIDDEN = [
    "aside",
    "embed",
    "fieldset",
    "footer",
    "iframe",
    "input",
    "nav",
    "object",
    "select",
    "textarea",
    '[aria-hidden="true"]',
    "[data-fields]",
    "[data-kicker]",
    ".dark-only",
    ".ss-phone__status",
];

const LAYOUT = /(?:^|\s)(?:[a-z0-9]+:)*(?:inline-)?(?:flex|grid)(?=\s|$)/u;
const INLINE = new Set([
    "a",
    "abbr",
    "b",
    "code",
    "data",
    "em",
    "i",
    "kbd",
    "label",
    "mark",
    "s",
    "small",
    "span",
    "strong",
    "sub",
    "sup",
    "time",
    "u",
]);
const MARKED = new Set(["a", "b", "code", "del", "em", "i", "kbd", "mark", "s", "strong", "sub", "sup"]);
const OPENS_WITH_GAP = /^[\s.,;:!?)]/u;
const ENDS_WITH_GAP = /\s$/u;

function isLayout(element: ElementNode | null | undefined) {
    return LAYOUT.test(element?.attributes.class ?? "");
}

// A flex or grid container lays out "<span>Accounts</span><span>3</span>" as two cells, but markdown would join them.
// Text inside a link, code or emphasis is left alone because the space would land inside its markdown syntax.
const layoutGaps = createPlugin(() => {
    const pending = new WeakSet<ElementNode>();
    const holdsText = new WeakSet<ElementNode>();
    let last = "";
    return {
        processAttributes(node) {
            if (node.index > 0 && INLINE.has(node.name) && isLayout(node.parent)) {
                pending.add(node);
            }
        },
        processTextNode(node) {
            let item: ElementNode | undefined;
            let marked = false;
            for (let element = node.parent; element && !item; element = element.parent) {
                marked ||= MARKED.has(element.name);
                if (pending.delete(element)) {
                    item = element;
                }
            }
            const gap =
                item?.parent != null &&
                !marked &&
                holdsText.has(item.parent) &&
                !ENDS_WITH_GAP.test(last) &&
                !OPENS_WITH_GAP.test(node.value);
            let inline = true;
            for (let element = node.parent; element && inline; element = element.parent) {
                if (isLayout(element)) {
                    holdsText.add(element);
                }
                inline = INLINE.has(element.name);
            }
            if (node.value !== "") {
                last = node.value;
            }
            return gap ? { content: ` ${node.value}`, skip: false } : undefined;
        },
    };
});

const DEFINITION_LIST: readonly (readonly [RegExp, string])[] = [
    [/<\/?dl\b[^>]*>/gu, ""],
    [/<dt\b[^>]*>/gu, "<p><strong>"],
    [/<\/dt>/gu, "</strong></p>"],
    [/<dd\b[^>]*>/gu, "<p>"],
    [/<\/dd>/gu, "</p>"],
];

function flattenDefinitions(html: string): string {
    return DEFINITION_LIST.reduce((out, [pattern, replacement]) => out.replace(pattern, replacement), html);
}

const LD_JSON = /<script\b[^>]*type="application\/ld\+json"[^>]*>([^<]*)<\/script>/gu;

const LinkedNode = Schema.Struct({
    "@id": Schema.optional(Schema.String),
    author: Schema.optional(Schema.Struct({ "@id": Schema.String })),
    dateModified: Schema.optional(Schema.String),
    name: Schema.optional(Schema.String),
});

const decodeLinkedData = Schema.decodeUnknownOption(
    Schema.fromJsonString(Schema.Union([Schema.Struct({ "@graph": Schema.Array(LinkedNode) }), LinkedNode]))
);

// The byline and date render in the body, which the front matter never sees, so read them from the page's JSON-LD.
function bylineFields(html: string) {
    const nodes = [...html.matchAll(LD_JSON)]
        .flatMap(([, json]) => Option.toArray(decodeLinkedData(json)))
        .flatMap((block) => ("@graph" in block ? block["@graph"] : [block]));
    const authorId = nodes.find((node) => node.author)?.author?.["@id"];
    const author = authorId === undefined ? undefined : nodes.find((node) => node["@id"] === authorId)?.name;
    const updated = nodes.find((node) => node.dateModified)?.dateModified;
    const fields: Record<string, string> = {};
    if (author !== undefined) {
        fields.author = author;
    }
    if (updated !== undefined) {
        fields.updated = updated;
    }
    return fields;
}

function toMarkdown(html: string, onExtract?: (frontmatter: Record<string, string>) => void): string {
    return htmlToMarkdown(flattenDefinitions(html), {
        clean: clean(),
        origin: SITE_URL,
        plugins: [
            frontmatterPlugin({ additionalFields: bylineFields(html), onExtract }),
            isolateMainPlugin(),
            filterPlugin({ exclude: HIDDEN }),
            layoutGaps,
        ],
    });
}

type ServerEntryFetch = typeof handler.fetch;
type FetchOptions = Parameters<ServerEntryFetch>[1];

const FRONT_MATTER = /^---\n[\s\S]*?\n---\n+/u;
const PAGE_HEADING = /^# +(.+)$/mu;
const SEARCH_LIMIT = 10;
const SEARCH_RENDERS = 4;
const INDEX_TTL = "1 hour";

const pageSections = Effect.fn("Server.pageSections")(function* pageSections(url: string, opts: FetchOptions) {
    const response = yield* Effect.promise(async () =>
        handler.fetch(new Request(url, { headers: { accept: "text/html" } }), opts)
    );
    if (!response.ok || !response.headers.get("content-type")?.startsWith("text/html")) {
        return [];
    }
    const html = yield* Effect.promise(() => response.text());
    let title = "";
    const body = toMarkdown(html, (frontmatter) => {
        title = frontmatter.title ?? "";
    }).replace(FRONT_MATTER, "");
    return splitSections(url, PAGE_HEADING.exec(body)?.[1]?.trim() ?? title, body);
});

const buildLocaleIndex = Effect.fn("Server.buildLocaleIndex")(function* buildLocaleIndex(
    locale: Locale,
    opts: FetchOptions
) {
    const paths = sitePages().flatMap(([path]) => (isPublished(path, locale) ? [path] : []));
    const pages = yield* Effect.all(
        paths.map((path) => pageSections(pageUrl(path, locale), opts)),
        { concurrency: SEARCH_RENDERS }
    );
    const facts = locale === defaultLocale ? splitSections(`${SITE_URL}/llms.txt`, "Outlayr", llms) : [];
    return buildIndex([...facts, ...pages.flat()]);
});

const indexes = new Map<Locale, Effect.Effect<SearchIndex>>();

// Rebuilt hourly because the rate tools render live quotes; everything else only changes with a deploy.
const localeIndex = Effect.fn("Server.localeIndex")(function* localeIndex(locale: Locale, opts: FetchOptions) {
    const cached = indexes.get(locale);
    if (cached) {
        return yield* cached;
    }
    const index = yield* Effect.cachedWithTTL(buildLocaleIndex(locale, opts), (exit) =>
        Exit.isSuccess(exit) ? INDEX_TTL : 0
    );
    indexes.set(locale, index);
    return yield* index;
});

const QueryBody = Schema.fromJsonString(Schema.Struct({ q: Schema.String }));
const decodeQueryBody = Schema.decodeUnknownOption(QueryBody);
const MARKDOWN = "text/markdown; charset=utf-8";
const ACCEPT_QUERY = "text/plain, application/json";

const readQuery = Effect.fn("Server.readQuery")(function* readQuery(request: Request) {
    if (request.method !== "QUERY") {
        return new URL(request.url).searchParams.get("q") ?? "";
    }
    const body = yield* Effect.promise(() => request.text());
    if (!request.headers.get("content-type")?.startsWith("application/json")) {
        return body;
    }
    return Option.match(decodeQueryBody(body), { onNone: () => "", onSome: ({ q }) => q });
});

const answerSearch = Effect.fn("Server.answerSearch")(function* answerSearch(request: Request, opts: FetchOptions) {
    if (!["GET", "HEAD", "QUERY"].includes(request.method)) {
        return new Response("Use GET with ?q=, or QUERY with the search text as the body.\n", {
            headers: { allow: "GET, HEAD, QUERY", "accept-query": ACCEPT_QUERY },
            status: 405,
        });
    }
    const query = (yield* readQuery(request)).trim();
    if (queryTerms(query).length === 0) {
        return new Response(`Pass the search text in q, as in ${SITE_URL}${SEARCH_PATH}?q=budget\n`, {
            headers: { "accept-query": ACCEPT_QUERY, "content-type": "text/plain; charset=utf-8" },
            status: 400,
        });
    }
    const pages = sitePages();
    const locale = localeDetector(
        { "accept-language": request.headers.get("accept-language") ?? undefined },
        locales.filter((candidate) => pages.some(([path]) => isPublished(path, candidate))),
        defaultLocale
    );
    const index = yield* localeIndex(locale, opts);
    return new Response(formatResults(query, search(index, query, SEARCH_LIMIT)), {
        headers: {
            "accept-query": ACCEPT_QUERY,
            "access-control-allow-origin": "*",
            "cache-control": "private, max-age=3600",
            "content-language": locale,
            "content-type": MARKDOWN,
            vary: "Accept-Language",
        },
    });
});

const respond = Effect.fn("Server.respond")(function* respond(request: Request, opts: FetchOptions) {
    if (new URL(request.url).pathname === SEARCH_PATH) {
        return yield* answerSearch(request, opts);
    }
    const wanted = negotiateContent(request.headers.get("accept") ?? undefined);
    const bodiless = request.method === "GET" || request.method === "HEAD";
    if (wanted !== "markdown" || !bodiless) {
        const response = yield* Effect.promise(async () => handler.fetch(request, opts));
        if (!response.headers.get("content-type")?.startsWith("text/html") || response.headers.has("cache-control")) {
            return response;
        }
        const headers = new Headers(response.headers);
        headers.set("cache-control", "private, no-cache");
        return new Response(response.body, { headers, status: response.status, statusText: response.statusText });
    }
    const htmlHeaders = new Headers(request.headers);
    htmlHeaders.set("accept", "text/html");
    const htmlRequest = new Request(request.url, {
        headers: htmlHeaders,
        method: request.method,
        signal: request.signal,
    });
    const response = yield* Effect.promise(async () => handler.fetch(htmlRequest, opts));
    if (!response.headers.get("content-type")?.startsWith("text/html")) {
        return response;
    }
    const headers = new Headers(response.headers);
    headers.set("content-type", MARKDOWN);
    headers.delete("content-length");
    headers.append("vary", "Accept");
    const html = yield* Effect.promise(() => response.text());
    return new Response(withAgentFrontMatter(toMarkdown(html)), { headers, status: response.status });
});

export default createServerEntry({
    fetch: (request, opts) => Effect.runPromise(respond(request, opts)),
});
