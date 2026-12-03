import type { AccountTarget, MmAccountGroup, MmAccountView, MmChoices } from "@outlayr/money/money-manager/types";
import { Button } from "panelui-web/button";
import { Table } from "panelui-web/table";
import { useIntlayer } from "react-intlayer";

import { Cell, DataTable } from "@/components/dashboard/accounts/accounts-screen";
import { LookTile } from "@/components/ledger/tiles";
import { useDisplayFormat } from "@/lib/ledger-settings";

import { Card, ImportPage } from "../parts";
import { accountOf, fill, IMPORT_APP_NAMES } from "./model";
import type { Draft } from "./model";
import { MmBar, Pick } from "./parts";
import type { PickGroup } from "./parts";

const GROUPS: readonly MmAccountGroup[] = ["open", "hidden", "deleted"];

const TU_CAJA_CURRENCIES = ["VES", "USD", "EUR", "COP"] as const;

interface Props {
    draft: Draft;
    onAccountDestination: (uid: string, currency: string | null, target: AccountTarget) => void;
    onBack: () => void;
    onChoices: (choices: MmChoices) => void;
}

export function Accounts({ draft, onAccountDestination, onBack, onChoices }: Props) {
    const { money } = useDisplayFormat();
    const { accounts: copy, bar } = useIntlayer("dashboard-import-mm");
    const app = IMPORT_APP_NAMES[draft.app];
    const groupTitle = { deleted: copy.groupDeleted, hidden: copy.groupHidden, open: copy.groupOpen };

    const labelOf = (target: AccountTarget | undefined) => {
        switch (target?.kind) {
            case "new": {
                return target.accountKind === "liability" ? copy.newCard.value : copy.newAccount.value;
            }
            case "existing": {
                const name = draft.ledger.accounts.find((account) => account.id === target.accountId)?.name ?? "";
                return copy.into.value.replace("{name}", name);
            }
            case "merge": {
                return copy.into.value.replace("{name}", accountOf(draft, target.intoUid)?.title ?? "");
            }
            default: {
                return copy.left.value;
            }
        }
    };

    const moneyManagerGroups = (view: MmAccountView): PickGroup[] => {
        const target = draft.choices.accounts[view.uid];
        const set = (next: AccountTarget) =>
            onChoices({ ...draft.choices, accounts: { ...draft.choices.accounts, [view.uid]: next } });
        const sameCurrency = draft.ledger.accounts.filter((account) => account.currency === view.currency);
        const others = draft.analysis.accounts.filter(
            (other) =>
                other.uid !== view.uid &&
                other.currency === view.currency &&
                draft.choices.accounts[other.uid]?.kind === "new"
        );
        return [
            {
                options: [
                    {
                        current: target?.kind === "new" && target.accountKind !== "liability",
                        key: "asset",
                        label: copy.asNew,
                        onPick: () => set({ accountKind: "asset", kind: "new" }),
                    },
                    {
                        current: target?.kind === "new" && target.accountKind === "liability",
                        key: "liability",
                        label: copy.asCard,
                        onPick: () => set({ accountKind: "liability", kind: "new" }),
                    },
                ],
                title: copy.bring,
            },
            ...(sameCurrency.length > 0
                ? [
                      {
                          options: sameCurrency.map((account) => ({
                              current: target?.kind === "existing" && target.accountId === account.id,
                              key: account.id,
                              label: account.name,
                              onPick: () => set({ accountId: account.id, kind: "existing" }),
                          })),
                          title: copy.already,
                      },
                  ]
                : []),
            ...(others.length > 0
                ? [
                      {
                          options: others.map((other) => ({
                              current: target?.kind === "merge" && target.intoUid === other.uid,
                              key: other.uid,
                              label: other.title,
                              onPick: () => set({ intoUid: other.uid, kind: "merge" }),
                          })),
                          title: copy.join,
                      },
                  ]
                : []),
            {
                options: [
                    {
                        current: target?.kind === "skip",
                        key: "skip",
                        label: copy.leave,
                        onPick: () => set({ kind: "skip" }),
                    },
                ],
            },
        ];
    };

    const tuCajaGroups = (view: MmAccountView): PickGroup[] => {
        const target = draft.choices.accounts[view.uid];
        const resolved = !draft.unresolvedAccounts.includes(view.uid);
        return [
            ...(draft.ledger.accounts.length > 0
                ? [
                      {
                          options: draft.ledger.accounts.map((account) => ({
                              current: resolved && target?.kind === "existing" && target.accountId === account.id,
                              detail: account.currency,
                              key: account.id,
                              label: account.name,
                              onPick: () =>
                                  onAccountDestination(view.uid, account.currency, {
                                      accountId: account.id,
                                      kind: "existing",
                                  }),
                          })),
                          title: copy.already,
                      },
                  ]
                : []),
            {
                options: TU_CAJA_CURRENCIES.map((currency) => ({
                    current:
                        resolved &&
                        target?.kind === "new" &&
                        target.accountKind === "asset" &&
                        view.currency === currency,
                    detail: currency,
                    key: currency,
                    label: copy.currency[currency],
                    onPick: () => onAccountDestination(view.uid, currency, { accountKind: "asset", kind: "new" }),
                })),
                title: copy.newIn,
            },
            // Left out, an account's entries still come in, so they need its currency first.
            ...(resolved
                ? [
                      {
                          options: [
                              {
                                  current: target?.kind === "new" && target.accountKind === "liability",
                                  key: "liability",
                                  label: copy.asCard,
                                  onPick: () =>
                                      onAccountDestination(view.uid, null, { accountKind: "liability", kind: "new" }),
                              },
                              {
                                  current: target?.kind === "skip",
                                  key: "skip",
                                  label: copy.leave,
                                  onPick: () => onAccountDestination(view.uid, null, { kind: "skip" }),
                              },
                          ],
                          title: copy.other,
                      },
                  ]
                : []),
        ];
    };

    return (
        <ImportPage>
            <MmBar onBack={onBack} title={copy.title}>
                <Button onClick={onBack}>{bar.done}</Button>
            </MmBar>
            <div className="flex flex-col gap-4">
                {GROUPS.map((group) => {
                    const rows = draft.analysis.accounts.filter((account) => account.group === group);
                    return rows.length === 0 ? null : (
                        <Card key={group} title={fill(groupTitle[group].value, { app })}>
                            <DataTable
                                head={[copy.title, copy.entries, fill(copy.inMm.value, { app }), copy.goesTo]}
                                phoneHidden={[2, 3]}
                            >
                                {rows.map((view) => {
                                    const unresolved = draft.unresolvedAccounts.includes(view.uid);
                                    return (
                                        <Table.Row key={view.uid}>
                                            <Cell className="w-full max-w-0">
                                                <span className="flex items-center gap-2.5">
                                                    <LookTile
                                                        look={{ color: view.color, emoji: null, icon: view.icon }}
                                                    />
                                                    <span className="truncate">{view.title}</span>
                                                </span>
                                            </Cell>
                                            <Cell className="text-muted-foreground w-32" figure>
                                                {view.entryCount.toLocaleString()}
                                            </Cell>
                                            <Cell className="w-44" figure>
                                                {unresolved || view.balance === null
                                                    ? ""
                                                    : money(view.balance, view.currency)}
                                            </Cell>
                                            <Cell className="sm:w-56">
                                                <Pick
                                                    groups={
                                                        draft.app === "tuCaja"
                                                            ? tuCajaGroups(view)
                                                            : moneyManagerGroups(view)
                                                    }
                                                    label={
                                                        unresolved ? (
                                                            <span className="text-app-warn">
                                                                {copy.chooseDestination}
                                                            </span>
                                                        ) : (
                                                            labelOf(draft.choices.accounts[view.uid])
                                                        )
                                                    }
                                                />
                                            </Cell>
                                        </Table.Row>
                                    );
                                })}
                            </DataTable>
                        </Card>
                    );
                })}
                <p className="text-muted-foreground text-app-label leading-5">
                    {draft.app === "tuCaja" ? copy.noteTuCaja : fill(copy.note.value, { app })}
                </p>
            </div>
        </ImportPage>
    );
}
