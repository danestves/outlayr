import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { currencyDisplayFor } from "@outlayr/money/currency";
import { Button } from "panelui-web/button";
import { useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Frame, HEADLINE, QUIET, focusOnMount } from "./chrome";
import { HeardFromRows, sendHeardFrom } from "./heard-from";
import type { HeardFrom } from "./heard-from";
import { LedgerBand, LedgerPanel } from "./ledger-panel";
import type { ReminderAnswer } from "./ledger-panel";

function Fact({ figure = true, label, value }: { figure?: boolean; label: ReactNode; value: ReactNode }) {
    return (
        <div className="border-app-rule flex min-h-10 items-center justify-between gap-3 border-t py-2 first:border-t-0">
            <dt className="text-app-label text-muted-foreground">{label}</dt>
            <dd className={figure ? "dash-figure" : undefined}>{value}</dd>
        </div>
    );
}

export function Done({
    asksSource,
    begun,
    currency,
    onOpen,
    reminder,
    reminderMinute,
}: {
    asksSource: boolean;
    begun: string;
    currency: string;
    onOpen: () => void;
    reminder: string | null;
    reminderMinute: ReminderAnswer;
}) {
    const { done } = useIntlayer("dashboard-onboarding");
    const [heardFrom, setHeardFrom] = useState<HeardFrom | null>(null);
    const open = () => {
        if (heardFrom) {
            sendHeardFrom(heardFrom);
        }
        onOpen();
    };
    return (
        <Frame
            band={<LedgerBand currency={currency} draft={null} step="done" />}
            footer={
                <div className="flex flex-col gap-2">
                    <Button className="w-full" onClick={open} ref={focusOnMount} size="lg">
                        {done.open}
                    </Button>
                    <p className={QUIET}>{done.footer}</p>
                </div>
            }
            panel={<LedgerPanel currency={currency} draft={null} reminder={reminderMinute} step="done" />}
            width="max-w-100"
        >
            <div className="text-app-income app-rise-in mb-3">
                <HugeiconsIcon icon={CheckmarkCircle02Icon} size={28} strokeWidth={1.8} />
            </div>
            <h1 className={`mb-6 ${HEADLINE}`}>{done.title}</h1>
            <dl className="border-app-ink border-t">
                <Fact label={done.begun} value={begun} />
                <Fact label={done.keptIn} value={`${currency} · ${currencyDisplayFor(currency).name}`} />
                <Fact figure={reminder !== null} label={done.writtenAt} value={reminder ?? done.noReminder} />
                {asksSource ? <HeardFromRows onChange={setHeardFrom} value={heardFrom} /> : null}
            </dl>
        </Frame>
    );
}
