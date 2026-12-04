import { CANONICAL_CATEGORY_NAMES } from "@outlayr/money/contract";
import { isMatchableKey, merchantKey } from "@outlayr/money/merchant-key";

import { DOMAIN_PATTERN, MAX_DOMAIN_LENGTH, MAX_TAG_LENGTH, MAX_TAGS, PICTOGRAPHIC } from "./sanitizeLimits";

const KNOWLEDGE_KEY_CURRENCY = /^[a-z]{3,4}$/;
const MAX_KNOWLEDGE_KEY_LENGTH = 64;

export function isKnowledgeKey(key: string): boolean {
    const [body = "", ...currencies] = key.split("|");
    return (
        [...body].length <= MAX_KNOWLEDGE_KEY_LENGTH &&
        merchantKey(body) === body &&
        isMatchableKey(body) &&
        currencies.length <= 1 &&
        currencies.every((currency) => KNOWLEDGE_KEY_CURRENCY.test(currency))
    );
}

const DAY_MS = 24 * 60 * 60 * 1000;
export const MODEL_TTL_MS = 30 * DAY_MS;
export const WEB_TTL_MS = 90 * DAY_MS;

export const CANONICAL_CATEGORIES: ReadonlySet<string> = new Set([
    ...CANONICAL_CATEGORY_NAMES.expense,
    ...CANONICAL_CATEGORY_NAMES.income,
]);

export interface KnowledgeCandidate {
    categoryName: string | null;
    domain: string | null;
    emoji: string | null;
    key: string;
    parentCategoryName: string | null;
    tags: readonly string[];
}

// Exact host or a subdomain, not a public-suffix parse: this may only ever reject, never widen.
export function corroborates(domain: string, sourceUrl: string): boolean {
    let host: string;
    try {
        host = new URL(sourceUrl).hostname.toLowerCase();
    } catch {
        return false;
    }
    const normalizedDomain = domain.toLowerCase();
    return host === normalizedDomain || host.endsWith(`.${normalizedDomain}`);
}

function isSanitizedDomain(domain: string): boolean {
    return domain.length <= MAX_DOMAIN_LENGTH && DOMAIN_PATTERN.test(domain);
}

function tagsAreSanitized(tags: readonly string[]): boolean {
    if (tags.length > MAX_TAGS) {
        return false;
    }
    return tags.every((tag) => tag.length > 0 && tag === tag.trim() && tag.length <= MAX_TAG_LENGTH);
}

function emojiIsSanitized(emoji: string | null): boolean {
    if (emoji === null) {
        return true;
    }
    const trimmed = emoji.trim();
    if (trimmed !== emoji || trimmed.length === 0 || [...trimmed].length > 3) {
        return false;
    }
    return PICTOGRAPHIC.test(trimmed);
}

// The privacy filter: every rule must hold or nothing is written globally. A corroborating source url is what keeps
// a personal string like "Rent for Maria's apartment" out, since no public source exists for it.
export function shouldPublish(candidate: KnowledgeCandidate, sources: readonly { url: string }[]): boolean {
    const { domain } = candidate;
    if (domain === null || !isSanitizedDomain(domain)) {
        return false;
    }
    if (!sources.some((source) => corroborates(domain, source.url))) {
        return false;
    }
    if (candidate.categoryName === null || !CANONICAL_CATEGORIES.has(candidate.categoryName)) {
        return false;
    }
    if (!isKnowledgeKey(candidate.key)) {
        return false;
    }
    if (!tagsAreSanitized(candidate.tags)) {
        return false;
    }
    if (!emojiIsSanitized(candidate.emoji)) {
        return false;
    }
    return true;
}
