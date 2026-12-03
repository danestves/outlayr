import { useMemo } from "react";
import { useIntlayer } from "react-intlayer";

import type { FieldWords } from "@/lib/typed-day";

export function useFieldWords(): FieldWords {
    const copy = useIntlayer("fields");
    return useMemo(
        () => ({
            addTime: copy.addTime.value,
            ago: copy.ago.value,
            allTime: copy.allTime.value,
            am: [copy.am.value, "am", "a"],
            at: copy.at.value,
            clear: copy.clear.value,
            clockError: copy.clockError.value,
            custom: copy.custom.value,
            dateLabel: copy.dateLabel.value,
            endBeforeStart: copy.endBeforeStart.value,
            endOf: copy.endOf.value,
            from: copy.from.value,
            hint: copy.hint.value,
            inWord: copy.inWord.value,
            last: copy.last.value,
            lastMonth: copy.lastMonth.value,
            lastYear: copy.lastYear.value,
            missingTime: copy.missingTime.value,
            next: copy.next.value,
            noDate: copy.noDate.value,
            noSuchDay: copy.noSuchDay.value,
            now: copy.now.value,
            of: copy.of.value,
            outOfBounds: copy.outOfBounds.value,
            pm: [copy.pm.value, "pm", "p"],
            presets: {
                endOfNextYear: copy.presets.endOfNextYear.value,
                in3Months: copy.presets.in3Months.value,
                in6Months: copy.presets.in6Months.value,
                lastFriday: copy.presets.lastFriday.value,
                lastPayday: copy.presets.lastPayday.value,
                noDate: copy.presets.noDate.value,
                startOfMonth: copy.presets.startOfMonth.value,
                today: copy.presets.today.value,
                yesterday: copy.presets.yesterday.value,
            },
            required: copy.required.value,
            startOf: copy.startOf.value,
            thisMonth: copy.thisMonth.value,
            thisYear: copy.thisYear.value,
            timeHint: copy.timeHint.value,
            timeLabel: copy.timeLabel.value,
            to: copy.to.value,
            unreadable: copy.unreadable.value,
            units: {
                day: [copy.units.day.one.value, copy.units.day.many.value],
                month: [copy.units.month.one.value, copy.units.month.many.value],
                week: [copy.units.week.one.value, copy.units.week.many.value],
                year: [copy.units.year.one.value, copy.units.year.many.value],
            },
            until: copy.until.value,
        }),
        [copy]
    );
}
