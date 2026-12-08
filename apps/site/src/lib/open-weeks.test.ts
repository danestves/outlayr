import { expect, it } from "vite-plus/test";

import { crowdScale, openWeeks, visibleWeeks } from "./open-weeks";

const COMPUTED_AT = Date.UTC(2026, 11, 7, 0, 10);

it("drops leading empty weeks and keeps later weeks on their own dates", () => {
    const all = openWeeks({
        accounts: Array.from({ length: 12 }, (_, index) => index),
        computedAt: COMPUTED_AT,
        locale: "en",
        posthog: Array.from({ length: 12 }, (_, index) => ({
            countries: index < 3 ? 0 : index,
            entries: index < 3 ? 0 : index * 10,
            people: index < 3 ? 0 : index * 100,
        })),
    });

    const shown = visibleWeeks(all, true);

    expect(shown).toHaveLength(9);
    expect(shown[0]?.label).toBe("12 Oct");
    expect(shown[0]?.people).toBe(300);
    expect(shown.at(-1)).toMatchObject({ accounts: 11, label: "7 Dec" });
});

it("scales the crowd once people pass 600", () => {
    expect(crowdScale(600)).toBe(1);
    expect(crowdScale(601)).toBe(2);
    expect(crowdScale(3001)).toBe(10);
});
