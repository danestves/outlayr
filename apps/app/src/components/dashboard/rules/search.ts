import * as Schema from "effect/Schema";

import { Param, searchPatcher } from "@/components/dashboard/search-params";

const Search = Schema.Struct({
    from: Schema.optional(Param),
    rule: Schema.optional(Param),
    tab: Schema.optional(Param),
    view: Schema.optional(Param),
});

export const rulesSearch = Schema.toStandardSchemaV1(Search);

export type RulesSearch = typeof Search.Type;

export type RulesPatch = { [Key in keyof RulesSearch]?: string | null };

export const RULE_TABS = ["all", "suggested", "conflicts"] as const;

export type RuleTab = (typeof RULE_TABS)[number];

export const NEW_RULE = "new";

export const tabOf = (search: RulesSearch): RuleTab => RULE_TABS.find((tab) => tab === search.tab) ?? "all";

export const patched = searchPatcher<RulesSearch, RulesPatch>();

export type SetRulesSearch = (patch: RulesPatch, options?: { replace?: boolean }) => void;
