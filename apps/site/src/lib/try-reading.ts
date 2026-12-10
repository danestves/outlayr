import type { SiteLocale } from "@outlayr/shared/i18n";

import { formatAmount } from "@/components/app-ui/money";

import type { Copy } from "./copy";
import { readSentence } from "./try-sentence";

export type TryCopy = Pick<
    Copy<"landing-close">,
    "categories" | "chips" | "expense" | "inTwo" | "monthly" | "today" | "withName" | "yesterday" | "yourHalf"
>;

export type Reading = ReturnType<typeof readingOf>;

/** What the app would log from a sentence, in the words the closing section shows. */
export function readingOf(sentence: string, copy: TryCopy, currency: string, locale: SiteLocale) {
    const entry = readSentence(sentence);
    const money = (amount: number) => formatAmount(amount, entry.currency ?? currency, locale);
    const category = copy.categories[entry.category ?? "other"];
    const name = entry.name || (entry.category ? category : copy.expense);
    const day = entry.day === "yesterday" ? copy.yesterday : copy.today;
    const share = entry.amount !== null && entry.split ? entry.amount / 2 : entry.amount;
    const splitWith = entry.splitWith ? copy.withName({ name: entry.splitWith }) : copy.inTwo;
    const fields = [
        { label: copy.chips.amount, value: entry.amount === null ? "" : money(entry.amount) },
        { label: copy.chips.merchant, value: entry.name },
        { label: copy.chips.category, value: category },
        { label: copy.chips.date, value: day },
        { label: copy.chips.repeats, value: entry.repeats ? copy.monthly : "" },
        { label: copy.chips.split, value: entry.split ? splitWith : "" },
    ];
    return {
        amount: share === null ? "" : `−${money(share)}`,
        fields: fields.filter(({ value }) => value !== ""),
        glyph: name.charAt(0).toLocaleUpperCase(),
        logo: entry.logo,
        name,
        sub: [category, day, entry.repeats ? copy.monthly : "", entry.split ? copy.yourHalf : ""]
            .filter((part) => part !== "")
            .join(" · "),
    };
}
