import * as Cause from "effect/Cause";
import { useRef, useState } from "react";

import type { CategoryWithChildren } from "@/data/categories-core";
import { useNow } from "@/data/use-now";
import type { Database } from "@/db/client";
import { firstEntryCategory } from "@/domain/first-entry-category";
import { minorUnitsFor, roundToMinorUnits } from "@/domain/money";
import { numberToNumpad, numpadToNumber } from "@/domain/numpad";
import { useHaptics } from "@/lib/use-haptics";
import { SILENT } from "@/state/atom-command";
import { saveFirstEntryCommand } from "@/state/onboarding-commands";
import { useAtomAction } from "@/state/use-atom-action";

export interface FirstEntryDraftSeed {
    amount?: string;
    categoryId?: string;
    merchant?: string;
}

interface FirstEntryDraftOptions {
    categories: readonly CategoryWithChildren[];
    currency: string;
    db: Database;
    /** Onboarding leaves for its next step; the Log just lets the new row replace the empty state. */
    onSaved?: () => void;
    seed?: FirstEntryDraftSeed;
    source: "onboarding" | "form";
}

export function useFirstEntryDraft({ categories, currency, db, onSaved, seed, source }: FirstEntryDraftOptions) {
    const haptics = useHaptics();
    const nowMs = useNow();
    const [amount, setAmount] = useState(() =>
        numberToNumpad(numpadToNumber(seed?.amount ?? ""), minorUnitsFor(currency))
    );
    const [pickedId, setPickedId] = useState<string | null>(seed?.categoryId ?? null);
    const [saving, setSaving] = useState(false);
    const savingRef = useRef(false);
    const [failed, setFailed] = useState(false);

    const picked = categories.flatMap((parent) => [parent, ...parent.children]).find((row) => row.id === pickedId);
    const category = picked ?? firstEntryCategory(categories, new Date(nowMs).getHours());
    const figure = numpadToNumber(amount);
    const rounded = roundToMinorUnits(figure, currency);
    const ready = rounded > 0 && category !== null;

    // Pin the hour-based suggestion once typing starts, so a clock tick can't swap it mid-draft.
    const typeAmount = (next: string) => {
        if (pickedId === null && category !== null) {
            setPickedId(category.id);
        }
        setAmount(next);
    };

    const saveFirstEntry = useAtomAction(
        saveFirstEntryCommand,
        {
            onFailure: (cause) => {
                console.error("Saving the first entry failed", Cause.squash(cause));
                savingRef.current = false;
                haptics("error");
                setFailed(true);
            },
            onSettled: () => setSaving(false),
            onSuccess: (written) => {
                savingRef.current = written;
                haptics(written ? "success" : "error");
                setFailed(!written);
                if (written) {
                    onSaved?.();
                }
            },
        },
        SILENT
    );

    const save = () => {
        if (!ready || category === null || savingRef.current) {
            return;
        }
        savingRef.current = true;
        setSaving(true);
        setFailed(false);
        saveFirstEntry({
            db,
            draft: {
                accountId: null,
                amount: rounded,
                categoryId: category.id,
                currency: null,
                details: null,
                income: false,
                merchant: seed?.merchant ?? "",
                schedule: null,
            },
            source,
        });
    };

    return {
        amount,
        category,
        clearFailure: () => setFailed(false),
        failed,
        figure,
        ready,
        save,
        saving,
        setAmount: typeAmount,
        setPickedId,
    };
}
