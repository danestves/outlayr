import { BUDGET_TYPE } from "@outlayr/money/budget-window";

import { useDateFormat } from "@/components/dashboard/home/format";

import { useMonthNames } from "./parts";

export type Cadence = "day" | "month" | "week" | "year";

export const cadenceOf = (type: number): Cadence => {
    switch (type) {
        case BUDGET_TYPE.day: {
            return "day";
        }
        case BUDGET_TYPE.week: {
            return "week";
        }
        case BUDGET_TYPE.year: {
            return "year";
        }
        default: {
            return "month";
        }
    }
};

/** Names a window the way its cadence reads: a month by name, a year by number, a day or week by its first day. */
export function useWindowNames() {
    const names = useMonthNames();
    const date = useDateFormat();
    return {
        bar: (from: string, cadence: Cadence) => {
            if (cadence === "month") {
                return names.short(from);
            }
            return cadence === "year" ? from.slice(0, 4) : date.day(from);
        },
        name: (from: string, cadence: Cadence) => {
            if (cadence === "month") {
                return names.month(from);
            }
            return cadence === "year" ? from.slice(0, 4) : date.day(from);
        },
    };
}
