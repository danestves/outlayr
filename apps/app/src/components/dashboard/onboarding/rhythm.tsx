import { Button } from "panelui-web/button";
import { useId, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { SettingsCard } from "@/components/dashboard/settings/parts";
import { LogoMark } from "@/components/logo-mark";
import { TimeField } from "@/components/ui/time-field";
import { clockOf } from "@/lib/ledger";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { DEFAULT_REMINDER_MINUTE } from "@/lib/onboarding";
import type { OnboardingStep } from "@/lib/onboarding";
import { pushAccess } from "@/lib/web-push";

import { Plate, PlateFoot, PlateHead, QUIET, Staged } from "./chrome";

function Nudge({ line, when }: { line: ReactNode; when: ReactNode }) {
    return (
        <li className="border-border flex gap-2.5 border-t px-4 py-3 first:border-t-0">
            <LogoMark className="text-app-tint mt-0.5 ml-1 size-6 shrink-0" />
            <span className="text-app-label min-w-0 flex-1">
                <span className="flex justify-between gap-3 font-medium">
                    Outlayr
                    <span className="dash-figure text-muted-foreground font-normal">{when}</span>
                </span>
                <span className="text-muted-foreground block">{line}</span>
            </span>
        </li>
    );
}

export function Rhythm({
    onAnswer,
    onStep,
    saved,
}: {
    onAnswer: (minute: number | null) => void;
    onStep: (step: OnboardingStep) => void;
    saved: number | null;
}) {
    const { rhythm } = useIntlayer("dashboard-onboarding");
    const { clockTime } = useDisplayFormat();
    const [minute, setMinute] = useState(saved ?? DEFAULT_REMINDER_MINUTE);
    const [invalid, setInvalid] = useState(false);
    const [access] = useState(pushAccess);
    const fieldId = useId();
    const time = clockTime(clockOf(minute));
    const reachable = access === "allowed" || access === "prompt";
    return (
        <Staged current="rhythm" layout="xl:grid-cols-[520px_minmax(0,1fr)]" onPick={onStep}>
            <Plate>
                <PlateHead body={rhythm.body} title={rhythm.title} />
                <div className="px-4 pt-4 pb-4">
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
                </div>
                <PlateFoot>
                    <Button className="mr-auto" onClick={() => onAnswer(null)} size="sm" variant="outline">
                        {rhythm.none}
                    </Button>
                    <Button disabled={!reachable || invalid} onClick={() => onAnswer(minute)}>
                        {invalid ? rhythm.remindPlain : rhythm.remind({ time })}
                    </Button>
                </PlateFoot>
            </Plate>
            <SettingsCard title={rhythm.notifications}>
                <ul>
                    <Nudge line={rhythm.today} when={time} />
                    <Nudge line={rhythm.yesterdayLine} when={rhythm.yesterday} />
                </ul>
            </SettingsCard>
        </Staged>
    );
}
