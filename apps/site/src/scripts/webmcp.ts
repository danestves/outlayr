import { analyticsStarted } from "@outlayr/shared/analytics";
import type { JsonObject } from "effect/Schema";
import { defaultLocale, getLocaleFromPath } from "intlayer";

import type { AgentSite, SitePage } from "@/lib/agent-tools";
import { CALCULATOR_SPECS } from "@/lib/calculator-specs";
import { fold } from "@/lib/fold";
import { publishedSitePaths } from "@/lib/site-paths";

const SPACES = /\s+/u;

const locale = getLocaleFromPath(location.pathname) ?? defaultLocale;

const loadCalculatorTools = () => import("@/lib/calculator-tools");

let site: Promise<AgentSite> | undefined;

async function fetchSite(): Promise<AgentSite> {
    const response = await fetch(`/agent-tools/${locale}.json`);
    return response.json();
}

function loadSite() {
    site ??= fetchSite();
    return site;
}

function searchPages(pages: readonly SitePage[], query: string) {
    const words = fold(query).split(SPACES).filter(Boolean);
    return pages.filter((page) => {
        const text = fold(`${page.title} ${page.description ?? ""}`);
        return words.every((word) => text.includes(word));
    });
}

function registerTools(modelContext: ModelContext) {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    registerCalculators(modelContext, options);
    void registerTool(
        modelContext,
        {
            annotations: { readOnlyHint: true },
            description:
                "Search tryoutlayr.com, the site for Outlayr, an expense tracker and budget app for iPhone, Android and the web. Covers the product overview, how-to guides, comparisons with other budget apps, free money calculators, support, and legal pages. Returns each match's title, description, path, and URL. Leave the query empty to list every page.",
            execute: async ({ query = "" }: { query?: string }) => {
                const { pages } = await loadSite();
                return searchPages(pages, query);
            },
            inputSchema: {
                properties: {
                    query: { description: "Words to look for, like 'receipt' or 'ynab'.", type: "string" },
                },
                type: "object",
            },
            name: "search_pages",
            title: "Search tryoutlayr.com",
        },
        options
    );
    void registerTool(
        modelContext,
        {
            description: "Open a page of tryoutlayr.com in this tab. Takes a path returned by search_pages.",
            execute: async ({ path }: { path: string }) => {
                const { pages } = await loadSite();
                const page = pages.find((candidate) => candidate.path === path);
                if (!page) {
                    return { error: `No page at ${path}. Call search_pages for the list of paths.` };
                }
                location.assign(new URL(page.url).pathname);
                return page;
            },
            inputSchema: {
                properties: {
                    path: {
                        description: "Site path, like /guides/budget-planner.",
                        enum: publishedSitePaths(locale),
                        type: "string",
                    },
                },
                required: ["path"],
                type: "object",
            },
            name: "open_page",
            title: "Open a page",
        },
        options
    );
    void registerTool(
        modelContext,
        {
            annotations: { readOnlyHint: true },
            description:
                "Answers to common questions about Outlayr: what it is, what is free and what Pro adds, platforms, languages, privacy, and how to restore or cancel Pro, get a refund, and export or delete data.",
            execute: async () => {
                const { answers } = await loadSite();
                return answers;
            },
            inputSchema: { properties: {}, type: "object" },
            name: "get_answers",
            title: "Outlayr answers",
        },
        options
    );
    return controller;
}

async function registerTool<Input>(
    modelContext: ModelContext,
    tool: ModelContextTool<Input>,
    options: { signal: AbortSignal }
) {
    try {
        await modelContext.registerTool(tool, options);
    } catch (error) {
        // Re-registering aborts the previous registrations, and any still pending reject.
        if (!options.signal.aborted) {
            throw error;
        }
    }
}

function registerCalculators(modelContext: ModelContext, options: { signal: AbortSignal }) {
    for (const spec of CALCULATOR_SPECS) {
        void registerTool(
            modelContext,
            {
                ...spec,
                annotations: { readOnlyHint: true },
                execute: async (input: JsonObject) => {
                    const { runCalculator } = await loadCalculatorTools();
                    return runCalculator(spec.name, input);
                },
            },
            options
        );
    }
}

const { modelContext } = document;
if (modelContext) {
    const controller = registerTools(modelContext);
    // posthog-js only captures tools registered after it starts.
    void analyticsStarted.then(() => {
        controller.abort();
        registerTools(modelContext);
    });
}
