import { Field } from "@base-ui/react/field";
import type { OffsetAt } from "@outlayr/money/ledger-zone";
import { useMirror } from "@outlayr/shared/lifecycle";
import { useRef } from "react";

import { timeOfDay } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { DateField } from "@/components/ui/date-field";
import { useFieldWords } from "@/components/ui/field-words";
import { TimeField } from "@/components/ui/time-field";
import { clockOf, missingWallTime } from "@/lib/ledger";

const minuteOf = (clock: string | undefined) => {
    if (clock === undefined) {
        return null;
    }
    const [hours, minutes] = clock.split(":").map(Number);
    return hours === undefined || minutes === undefined || Number.isNaN(hours + minutes) ? null : hours * 60 + minutes;
};

const gapIn = (text: string, offsetAt: OffsetAt) => {
    const [day = "", clock] = text.split("T");
    return missingWallTime(day, minuteOf(clock), offsetAt);
};

export function DateTimeField({
    onDayInvalid,
    onInvalid,
    onValue,
    quiet,
    value,
}: {
    onDayInvalid?: (invalid: boolean) => void;
    onInvalid?: (invalid: boolean) => void;
    onValue: (value: string) => void;
    quiet: boolean;
    value: string;
}) {
    const { ledger } = useDashboard();
    const words = useFieldWords();
    const timeTextInvalid = useRef(false);
    // The value just handed to the parent, so a time field's follow-up onInvalid reads it, not the last render.
    const committed = useRef(value);
    useMirror([value], ([next]) => {
        committed.current = next;
    });
    const [typedDay, time] = value.split("T");
    const day = typedDay ?? ledger.today;
    const minute = minuteOf(time);
    const missing = missingWallTime(day, minute, ledger.offsetAt);
    const change = (next: string) => {
        committed.current = next;
        // The parent's onValue can save at once, so its invalid flag must settle before that runs.
        onInvalid?.(timeTextInvalid.current || gapIn(next, ledger.offsetAt));
        onValue(next);
    };
    const timeText = (invalid: boolean) => {
        timeTextInvalid.current = invalid;
        onInvalid?.(invalid || gapIn(committed.current, ledger.offsetAt));
    };
    const nowMinute = () => {
        const at = Date.now();
        return minuteOf(timeOfDay(at, ledger.offsetAt(at))) ?? undefined;
    };
    if (quiet) {
        return (
            <div className="min-w-0">
                <DateField
                    ariaLabel={words.dateLabel}
                    onDateTime={(nextDay, nextMinute) =>
                        change(`${nextDay}T${nextMinute === null ? "" : clockOf(nextMinute)}`)
                    }
                    onInvalid={onDayInvalid}
                    onValue={(next) => change(`${next}T${time ?? "12:00"}`)}
                    quiet
                    time={minute}
                    value={day}
                />
                {missing ? <p className="text-app-warn text-app-caption mt-1">{words.missingTime}</p> : null}
            </div>
        );
    }
    return (
        <div className="grid grid-cols-[minmax(0,1fr)_7.75rem] gap-3">
            <DateField
                ariaLabel={words.dateLabel}
                onDateTime={(nextDay, nextMinute) =>
                    change(`${nextDay}T${nextMinute === null ? (time ?? "12:00") : clockOf(nextMinute)}`)
                }
                onInvalid={onDayInvalid}
                onValue={(next) => change(`${next}T${time ?? "12:00"}`)}
                time={minute}
                value={day}
            />
            {/* The date's invalid state would otherwise reach the time input through the field context. */}
            <Field.Root className="contents" invalid={false}>
                <TimeField
                    error={missing ? words.missingTime : undefined}
                    invalid={missing}
                    label={words.timeLabel}
                    now={nowMinute}
                    onInvalid={timeText}
                    onValue={(next) => change(`${day}T${next === null ? "" : clockOf(next)}`)}
                    value={minute}
                />
            </Field.Root>
        </div>
    );
}
