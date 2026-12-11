import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { useQuery } from "@tanstack/react-query";
import { Table } from "panelui-web/table";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Tooltip, TooltipContent } from "@/components/ui/tooltip";
import { limitsQuery } from "@/lib/account-state";
import { FREE_AUTO_LOG, FREE_LIMITS } from "@/lib/free-limits";
import { useLedgerBooks } from "@/lib/ledger-db";
import type { PaywallTrigger } from "@/lib/paywall-trigger";
import { cn } from "@/lib/utils";

import { SettingsCard } from "./parts";
import { usageRowOf } from "./plan-reason";
import type { UsageRow } from "./plan-reason";
import { planCounts } from "./plan-usage";

export function UsageTable({ endsSoon = false, reason }: { endsSoon?: boolean; reason?: PaywallTrigger }) {
    const copy = useIntlayer("plan");
    const { use } = copy;
    const counts = planCounts(useLedgerBooks(), useQuery(limitsQuery).data);
    const stopped = usageRowOf(reason);
    const rows = [
        { free: FREE_LIMITS.accounts, key: "accounts", label: use.accounts, using: counts.accounts },
        { free: FREE_LIMITS.budgets, key: "budgets", label: use.budgets, using: counts.budgets },
        { free: FREE_LIMITS.captures, key: "captures", label: use.captures, using: counts.captures },
        {
            free: FREE_AUTO_LOG,
            hint: use.autoLogOnPhone,
            key: "autoLog",
            label: use.autoLog,
            using: null,
        },
        { free: FREE_LIMITS.currencies, key: "currencies", label: use.currencies, using: counts.currencies },
        {
            free: FREE_LIMITS.installmentApps,
            key: "installmentApps",
            label: use.installmentApps,
            using: counts.installmentApps,
        },
        { free: FREE_LIMITS.payoffPlans, key: "payoffPlans", label: use.payoffPlans, using: counts.payoffPlans },
    ] satisfies readonly {
        free: number;
        hint?: ReactNode;
        key: UsageRow | "autoLog";
        label: ReactNode;
        using: number | null;
    }[];
    return (
        <SettingsCard
            footer={<span className="text-app-muted text-app-label">{use.offOnFree}</span>}
            title={endsSoon ? use.onFree : use.title}
        >
            <Table framed>
                <Table.Header>
                    <Table.Row>
                        <Table.Head aria-hidden="true" />
                        <Table.Head align="end" className="w-30 max-sm:w-20">
                            {use.using}
                        </Table.Head>
                        <Table.Head align="end" className="w-30 max-sm:w-20">
                            {use.limit}
                        </Table.Head>
                    </Table.Row>
                </Table.Header>
                <Table.Body>
                    {rows.map(({ free, hint, key, label, using }) => {
                        const over = using !== null && using > free;
                        const here = key === stopped;
                        return (
                            <Table.Row aria-selected={here || undefined} key={label.value}>
                                <Table.Cell>
                                    <span className="inline-flex items-center gap-1.5">
                                        {label}
                                        {hint ? (
                                            <Tooltip>
                                                <Tooltip.Trigger
                                                    aria-label={hint.value}
                                                    className="text-app-muted hover:text-app-ink rounded-app-xs inline-flex size-5 items-center justify-center align-middle"
                                                >
                                                    <HugeiconsIcon icon={InformationCircleIcon} size={14} />
                                                </Tooltip.Trigger>
                                                <TooltipContent className="max-w-60 whitespace-normal">
                                                    {hint}
                                                </TooltipContent>
                                            </Tooltip>
                                        ) : null}
                                    </span>
                                    {here ? (
                                        <span className="text-app-muted text-app-caption block">
                                            {copy.stoppedHere}
                                        </span>
                                    ) : null}
                                </Table.Cell>
                                <Table.Cell
                                    align="end"
                                    className={cn("font-mono tabular-nums", over && "text-app-warn font-medium")}
                                >
                                    {using ?? ""}
                                </Table.Cell>
                                <Table.Cell align="end">
                                    <span className="text-app-muted text-app-label font-mono tabular-nums">{free}</span>
                                </Table.Cell>
                            </Table.Row>
                        );
                    })}
                </Table.Body>
            </Table>
        </SettingsCard>
    );
}
