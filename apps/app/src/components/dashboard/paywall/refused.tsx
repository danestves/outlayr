import { useQuery } from "@tanstack/react-query";
import { Button } from "panelui-web/button";
import { Dialog } from "panelui-web/dialog";
import { useIntlayer } from "react-intlayer";

import { Meter } from "@/components/dashboard/accounts/parts";
import { capOf, countOf } from "@/components/dashboard/settings/plan-reason";
import { planCounts } from "@/components/dashboard/settings/plan-usage";
import { DialogContent } from "@/components/ui/dialog-content";
import { limitsQuery } from "@/lib/account-state";
import { useLedgerBooks } from "@/lib/ledger-db";
import type { PaywallTrigger } from "@/lib/paywall-trigger";

import { BuyPanel } from "./buy-panel";
import { RefusedStatus } from "./cap-copy";

function CapTitle({ trigger }: { trigger: PaywallTrigger }) {
    const { use, pro } = useIntlayer("plan");
    const profiles = useIntlayer("profiles");
    switch (trigger) {
        case "accounts":
        case "people": {
            return use.accounts;
        }
        case "budgets": {
            return use.budgets;
        }
        case "captures": {
            return use.captures;
        }
        case "currencies": {
            return use.currencies;
        }
        case "installment_apps": {
            return use.installmentApps;
        }
        case "payoff_plans": {
            return use.payoffPlans;
        }
        case "profiles": {
            return profiles.title;
        }
        default: {
            return pro;
        }
    }
}

/** A refused push: the write rolled back, so the cap and the way past it sit over the page it came from. */
export function RefusedPaywall({ onClose, trigger }: { onClose: () => void; trigger: PaywallTrigger }) {
    const copy = useIntlayer("paywall");
    const books = useLedgerBooks();
    const counts = planCounts(books, useQuery(limitsQuery).data);
    const cap = capOf(trigger);
    const count = countOf(trigger, counts);
    return (
        <Dialog
            onOpenChange={(next) => {
                if (!next) {
                    onClose();
                }
            }}
            open
        >
            <DialogContent size="md">
                <Dialog.Header>
                    <Dialog.Title className="flex items-baseline justify-between gap-3">
                        <CapTitle trigger={trigger} />
                        {cap === null || count === null ? null : (
                            <span className="text-app-muted text-app-label font-mono font-normal tabular-nums">
                                {count} / {cap}
                            </span>
                        )}
                    </Dialog.Title>
                </Dialog.Header>
                <Dialog.Body>
                    {cap === null || count === null ? null : <Meter max={cap} value={Math.min(count, cap)} />}
                    <RefusedStatus trigger={trigger} />
                    <BuyPanel />
                </Dialog.Body>
                <Dialog.Footer>
                    <Button onClick={onClose} variant="secondary">
                        {copy.notNow}
                    </Button>
                </Dialog.Footer>
            </DialogContent>
        </Dialog>
    );
}
