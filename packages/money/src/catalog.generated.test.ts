import { describe, expect, it } from "vite-plus/test";
import { buildCatalog } from "../scripts/lib/build-catalog.mts";
import { CURRENCY_DECIMALS } from "./catalog.generated";

// Regenerate with `vp run --filter @outlayr/money generate:catalog`.
describe("catalog.generated drift", () => {
	const built = buildCatalog();

	it("commits the generator's decimals record verbatim", () => {
		expect(CURRENCY_DECIMALS).toEqual(built.decimals);
	});

	it("gives six digits to the metals and to nothing else", () => {
		const six = Object.entries(built.decimals)
			.filter(([, value]) => value === 6)
			.map(([code]) => code)
			.sort();

		expect(six).toStrictEqual(["XAG", "XAU", "XPD", "XPT"]);
	});
});
