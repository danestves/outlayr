import type { MoneyGoal } from "@/domain/money-goal";
import type { TranslationKey } from "@/i18n/catalog";
import type { TranslationParams } from "@/i18n/translate";

export interface BandCopyChoice {
    heading: TranslationKey;
    headingParams?: TranslationParams;
    sub: TranslationKey;
    subParams?: TranslationParams;
}

/** The band's copy for a goal, with the figures the plan already printed. No amount keeps the plain line. */
export function personalizedBandCopy(
    goal: MoneyGoal,
    figures: { daily: string | null; monthly: string | null }
): BandCopyChoice {
    const { daily, monthly } = figures;
    const hasAmount = daily !== null && monthly !== null;
    if (goal === "spendLess") {
        return hasAmount
            ? {
                  heading: "pro.v2.personal.spendLess.amountTitle",
                  headingParams: { monthly },
                  sub: "pro.v2.personal.spendLess.sub",
                  subParams: { daily },
              }
            : { heading: "pro.v2.personal.spendLess.title", sub: "pro.v2.personal.spendLess.subPlain" };
    }
    if (goal === "save") {
        return hasAmount
            ? { heading: "pro.v2.personal.save.title", sub: "pro.v2.personal.save.sub", subParams: { daily } }
            : { heading: "pro.v2.personal.save.title", sub: "pro.v2.personal.save.subPlain" };
    }
    if (goal === "payDebt") {
        return { heading: "pro.v2.personal.payDebt.title", sub: "pro.v2.personal.payDebt.sub" };
    }
    return { heading: "pro.v2.personal.track.title", sub: "pro.v2.personal.track.sub" };
}

export interface KeepRowTitle {
    key: TranslationKey;
    params: TranslationParams;
}

/** One pick keeps its name, two keep both, and the rest count the ones left out. */
export function keepRowTitle(labels: readonly string[]): KeepRowTitle | null {
    const [first, second] = labels;
    if (first === undefined) {
        return null;
    }
    if (second === undefined) {
        return { key: "pro.v2.personal.keep.one", params: { a: first } };
    }
    if (labels.length === 2) {
        return { key: "pro.v2.personal.keep.two", params: { a: first, b: second } };
    }
    return { key: "pro.v2.personal.keep.many", params: { a: first, b: second, count: labels.length - 2 } };
}
