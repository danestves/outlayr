import { useTranslation } from "@/i18n/context";

import type { EntryForm } from "./form-values";
import type { SentenceVerb } from "./sentence/fact-glyphs";

interface EntryUnclearedOptions {
    form: EntryForm;
    hidden: boolean;
    uncleared: boolean;
}

/** A check written but not yet posted: only a plain expense or income can carry the flag. */
export function useEntryUncleared({ form, hidden, uncleared }: EntryUnclearedOptions) {
    const t = useTranslation();
    const verb: SentenceVerb = {
        accessibilityLabel: t("transaction.sentence.add.label", { fact: t("transaction.uncleared.label") }),
        active: uncleared,
        key: "uncleared",
        label: t("transaction.uncleared.label"),
        onPress: () => form.setFieldValue("uncleared", true),
        onRemove: () => form.setFieldValue("uncleared", false),
        removeAccessibilityLabel: t("transaction.uncleared.markCleared"),
    };
    return { verbs: hidden ? [] : [verb] };
}
