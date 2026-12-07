import type { Allocation } from "@outlayr/money/split";
import * as Effect from "effect/Effect";
import { useState } from "react";

import type { Account } from "@/data/accounts-core";
import { useMeta } from "@/data/app-meta";
import type { Category } from "@/data/categories-core";
import { readMoveContext } from "@/data/entry-move";
import type { MoveContext, MoveTargetProfile } from "@/data/entry-move";
import { useProfiles } from "@/data/profiles";
import type { Transaction } from "@/data/transactions-core";
import type { Database } from "@/db/client";
import { moveBlock, remapCategories } from "@/domain/entry-move";
import type { MoveBlock } from "@/domain/entry-move";
import { useTranslation } from "@/i18n/context";
import { activeProfileId } from "@/lib/active-profile";
import { useJoinedProfiles } from "@/lib/joined-profiles";
import { useMirror, useWhen } from "@/lib/lifecycle";
import { voidAppFlowCommand } from "@/state/entry-commands";
import { useAtomCommand } from "@/state/use-atom-command";

const NO_TARGETS: readonly MoveTargetProfile[] = [];

export interface MoveSelection {
    readonly account: Account;
    readonly profileId: string | undefined;
    readonly profileName: string;
    readonly shared: boolean;
}

export interface MoveTargetChoice {
    readonly accounts: readonly Account[];
    readonly name: string;
    readonly profileId: string | undefined;
    readonly shared: boolean;
}

interface EntryMoveArgs {
    readonly allocations: readonly Allocation[];
    readonly categories: readonly Category[];
    readonly category: Category | null;
    readonly db: Database;
    readonly initial: Transaction | undefined;
    readonly installmentDrafting: boolean;
    readonly isCreate: boolean;
    readonly isSubscription: boolean;
}

/** Loads the write targets once per editor, then maps the chosen one into the copy the save path writes. */
export function useEntryMove({
    allocations,
    categories,
    category,
    db,
    initial,
    installmentDrafting,
    isCreate,
    isSubscription,
}: EntryMoveArgs) {
    const t = useTranslation();
    const runFlow = useAtomCommand(voidAppFlowCommand);
    const profiles = useProfiles();
    const joinedProfiles = useJoinedProfiles();
    const sourceSyncEnabled = useMeta(db, "syncEnabled");
    const activeId = activeProfileId();
    const [selection, setSelection] = useState<MoveSelection | null>(null);
    const [context, setContext] = useState<MoveContext | null>(null);

    useWhen(!isCreate && initial !== undefined, () => {
        const descriptors = [
            ...(activeId === undefined ? [] : [{ name: t("profiles.personal"), profileId: undefined, shared: false }]),
            ...profiles
                .filter((profile) => profile.id !== activeId)
                .map((profile) => ({ name: profile.name, profileId: profile.id, shared: false })),
            ...joinedProfiles
                .filter((profile) => profile.profileId !== activeId)
                .map((profile) => ({ name: profile.look.name, profileId: profile.profileId, shared: true })),
        ];
        if (initial === undefined) {
            return;
        }
        void runFlow(
            readMoveContext(db, initial.id, descriptors).pipe(
                Effect.tap((next) => Effect.sync(() => setContext(next))),
                Effect.ignore
            )
        );
    });

    const block = moveBlock({
        creating: isCreate,
        draftInstalls: installmentDrafting,
        draftRepeats: isSubscription,
        feeChildren: context?.flags.feeChildren ?? false,
        feeForId: initial?.feeForId ?? null,
        installmentId: initial?.installmentId ?? null,
        installmentPurchase: context?.flags.installmentPurchase ?? false,
        loans: context?.flags.loans ?? false,
        recurringType: initial?.recurringType ?? 0,
        transferId: initial?.transferId ?? null,
    });
    useMirror([block], () => {
        if (block !== null) {
            setSelection(null);
        }
    });

    // A target with sync off would trap the moved row in an outbox nothing drains; a joined replica always needs it on.
    const targets = (context?.targets ?? NO_TARGETS).filter(
        (target) => target.syncEnabled || (!sourceSyncEnabled && !target.shared)
    );
    const profile = selection === null ? null : (targets.find((one) => one.profileId === selection.profileId) ?? null);
    const categoryById = new Map(categories.map((row) => [row.id, row] as const));
    const missing =
        profile === null
            ? []
            : remapCategories({
                  allocations: allocations.map((allocation) => {
                      const source =
                          allocation.categoryId === null ? null : (categoryById.get(allocation.categoryId) ?? null);
                      return {
                          amount: allocation.amount,
                          category:
                              source === null
                                  ? null
                                  : { income: source.income, name: source.name, preset: source.preset },
                      };
                  }),
                  main:
                      category === null
                          ? null
                          : { income: category.income, name: category.name, preset: category.preset },
                  targets: profile.categories,
              }).missing;
    const note =
        selection === null
            ? undefined
            : [
                  t("transaction.move.notice", { profile: selection.profileName }),
                  ...missing.map((name) => t("transaction.move.missingCategory", { category: name })),
                  ...(selection.shared ? [t("transaction.move.shared")] : []),
              ].join(" · ");

    return {
        block: block satisfies MoveBlock,
        clear: () => setSelection(null),
        note,
        pick: (target: MoveTargetChoice, account: Account) =>
            setSelection({
                account,
                profileId: target.profileId,
                profileName: target.name,
                shared: target.shared,
            }),
        profile,
        selection,
        targets,
    };
}
