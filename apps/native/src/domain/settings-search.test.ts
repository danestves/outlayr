import { describe, expect, it } from "vite-plus/test";

import { matchSettings } from "./settings-search";

describe("matchSettings", () => {
    it("folds diacritics in both directions", () => {
        const entries = [
            { context: "", id: "notifications", title: "Notificaciones" },
            { context: "", id: "haptics", title: "Vibración" },
        ];
        expect(matchSettings(entries, "notificacion")).toStrictEqual(["notifications"]);
        expect(matchSettings(entries, "vibracion")).toStrictEqual(["haptics"]);
        expect(matchSettings([{ context: "", id: "plain", title: "Vibracion" }], "vibración")).toStrictEqual(["plain"]);
    });

    it("requires every word, not just one of them", () => {
        const entries = [{ context: "", id: "modo", title: "Modo" }];
        expect(matchSettings(entries, "modo osc")).toStrictEqual([]);
        expect(matchSettings([{ context: "", id: "oscuro", title: "Modo oscuro" }], "modo osc")).toStrictEqual([
            "oscuro",
        ]);
    });

    it("ranks a title match above a context-only match", () => {
        const entries = [
            { context: "dark mode", id: "context", title: "Something else" },
            { context: "", id: "title", title: "Dark" },
        ];
        expect(matchSettings(entries, "dark")).toStrictEqual(["title", "context"]);
    });
});
