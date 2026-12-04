import ArrowUpRight01Icon from "@hugeicons/core-free-icons/ArrowUpRight01Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { FREE_CAPTURES } from "@outlayr/money/capture-allowance";
import { Button } from "panelui-web/button";
import { Dialog } from "panelui-web/dialog";
import { Table } from "panelui-web/table";
import { useIntlayer } from "react-intlayer";

import { DialogContent } from "@/components/ui/dialog-content";
import { FREE_AUTO_LOG, FREE_LIMITS } from "@/lib/free-limits";

import { Figure, useFormat, usePortal } from "./plan-parts";

function ConfirmCancelBody({ expiresAtMs, onClose }: { expiresAtMs: number; onClose: () => void }) {
    const { confirm, keepPro, opening, use } = useIntlayer("plan");
    const { date } = useFormat();
    const portal = usePortal();
    const combined = FREE_AUTO_LOG === FREE_CAPTURES;
    const allowances = combined
        ? [{ free: FREE_AUTO_LOG, label: confirm.autoLog }]
        : [
              { free: FREE_AUTO_LOG, label: use.autoLog },
              { free: FREE_CAPTURES, label: use.captures },
          ];
    return (
        <div className="bg-app-band ring-app-ring rounded-[32px] p-2 ring-1">
            <div className="bg-app-group rounded-[24px] px-6 pt-6 pb-3">
                <Dialog.Title className="text-app-heading">{confirm.title}</Dialog.Title>
                <Dialog.Description className="text-app-body text-muted-foreground mt-2">
                    {confirm.body({
                        date: <span className="text-foreground font-mono font-medium">{date(expiresAtMs)}</span>,
                    })}
                </Dialog.Description>
                <Table className="mt-4" density="compact" framed>
                    <Table.Header>
                        <Table.Row>
                            <Table.Head aria-hidden="true" />
                            <Table.Head align="end">{confirm.now}</Table.Head>
                            <Table.Head align="end">{confirm.onFree}</Table.Head>
                        </Table.Row>
                    </Table.Header>
                    <Table.Body>
                        <Table.Row className="h-10">
                            <Table.Cell className="text-app-muted">{confirm.sync}</Table.Cell>
                            <Table.Cell align="end">{confirm.on}</Table.Cell>
                            <Table.Cell align="end">{confirm.off}</Table.Cell>
                        </Table.Row>
                        {allowances.map(({ free, label }) => (
                            <Table.Row className="h-10" key={label.value}>
                                <Table.Cell className="text-app-muted">{label}</Table.Cell>
                                <Table.Cell align="end">{confirm.unlimited}</Table.Cell>
                                <Table.Cell align="end">
                                    <Figure>{free}</Figure>
                                </Table.Cell>
                            </Table.Row>
                        ))}
                        <Table.Row className="h-10">
                            <Table.Cell className="text-app-muted">{confirm.budgets}</Table.Cell>
                            <Table.Cell align="end">{confirm.unlimited}</Table.Cell>
                            <Table.Cell align="end">
                                <Figure>{FREE_LIMITS.budgets}</Figure>
                            </Table.Cell>
                        </Table.Row>
                    </Table.Body>
                </Table>
                <div className="mt-5 grid grid-cols-2 gap-3">
                    <Button autoFocus className="rounded-full" onClick={onClose} size="lg">
                        {keepPro}
                    </Button>
                    <Button
                        aria-busy={portal.isPending}
                        className="bg-foreground text-background hover:bg-foreground/90 rounded-full"
                        disabled={portal.isPending}
                        onClick={() => portal.mutate()}
                        size="lg"
                    >
                        {portal.isPending ? opening : confirm.toStripe}
                        {portal.isPending ? null : (
                            <HugeiconsIcon icon={ArrowUpRight01Icon} size={16} strokeWidth={2} />
                        )}
                    </Button>
                </div>
            </div>
        </div>
    );
}

export function ConfirmCancel({
    expiresAtMs,
    onClose,
    open,
}: {
    expiresAtMs: number | null;
    onClose: () => void;
    open: boolean;
}) {
    return (
        <Dialog onOpenChange={(next) => next || onClose()} open={open && expiresAtMs !== null}>
            <DialogContent
                className="max-w-[448px] border-0 bg-transparent p-0 shadow-none ring-0"
                role="alertdialog"
                showClose={false}
                variant="plain"
            >
                {expiresAtMs === null ? null : <ConfirmCancelBody expiresAtMs={expiresAtMs} onClose={onClose} />}
            </DialogContent>
        </Dialog>
    );
}
