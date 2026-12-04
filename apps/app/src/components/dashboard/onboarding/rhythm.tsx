import { Button } from "panelui-web/button";
import { useId, useState } from "react";
import { useIntlayer } from "react-intlayer";

import { TimeField } from "@/components/ui/time-field";
import { clockOf } from "@/lib/ledger";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { DEFAULT_REMINDER_MINUTE } from "@/lib/onboarding";
import { pushAccess } from "@/lib/web-push";

import { Frame, HEADLINE, QUIET } from "./chrome";
import { LedgerBand, LedgerPanel } from "./ledger-panel";

export function Rhythm({
    currency,
    onAnswer,
    onBack,
    saved,
}: {
    currency: string;
    onAnswer: (minute: number | null) => void;
    onBack: () => void;
    saved: number | null;
}) {
    const { back, rhythm } = useIntlayer("dashboard-onboarding");
    const { clockTime } = useDisplayFormat();
    const [minute, setMinute] = useState<number | null>(saved);
    const [invalid, setInvalid] = useState(false);
    const [access] = useState(pushAccess);
    const fieldId = useId();
    const time = minute === null ? "" : clockTime(clockOf(minute));
    const reachable = access === "allowed" || access === "prompt";
    return (
        <Frame
            band={<LedgerBand currency={currency} draft={null} step="rhythm" />}
            current="rhythm"
            footer={
                <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
                    <div className="flex items-center gap-2 lg:contents">
                        <Button onClick={onBack} size="sm" variant="ghost">
                            {back}
                        </Button>
                        <Button className="ml-auto" onClick={() => onAnswer(null)} size="lg" variant="ghost">
                            {rhythm.none}
                        </Button>
                    </div>
                    <Button
                        className="w-full lg:w-auto"
                        disabled={!reachable || invalid || minute === null}
                        onClick={() => onAnswer(minute)}
                        size="lg"
                    >
                        {invalid || minute === null ? rhythm.remindPlain : rhythm.remind({ time })}
                    </Button>
                </div>
            }
            panel={<LedgerPanel currency={currency} draft={null} reminder={minute} step="rhythm" />}
        >
            <h1 className={`mb-1.5 ${HEADLINE}`}>{rhythm.title}</h1>
            <p className={`mb-6 ${QUIET}`}>{rhythm.body}</p>
            <label className="text-app-body mb-2 block w-fit font-medium" htmlFor={fieldId}>
                {rhythm.time}
            </label>
            <TimeField
                disabled={!reachable}
                id={fieldId}
                onInvalid={setInvalid}
                onValue={(next) => setMinute(next ?? DEFAULT_REMINDER_MINUTE)}
                value={minute}
                zone={new Intl.DateTimeFormat().resolvedOptions().timeZone}
            />
            {reachable ? null : <p className={`mt-2 ${QUIET}`}>{rhythm.unsupported}</p>}
        </Frame>
    );
}
