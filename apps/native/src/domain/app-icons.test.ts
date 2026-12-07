import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vite-plus/test";

import { APP_ICONS, appIconTransition } from "./app-icons";
import type { AppIconState } from "./app-icons";

const nativeRoot = join(import.meta.dirname, "../..");
const ALTERNATE_ICON_NAMES = APP_ICONS.map((icon) => icon.name).filter((name) => name !== null);

function declaredInAppConfig(): string[] {
    const source = readFileSync(join(nativeRoot, "app.config.ts"), "utf-8");
    const block = /const ALTERNATE_ICONS = \[([\s\S]*?)\];/.exec(source);
    const body = block?.[1];
    if (body === undefined) {
        throw new Error("app.config.ts no longer declares ALTERNATE_ICONS");
    }
    return [...body.matchAll(/"([^"]+)"/g)].flatMap((match) => (match[1] === undefined ? [] : [match[1]]));
}

/** The quoted path form matches only the primaries; the alternates reach the plugin as a template literal. */
function primaryIconsInAppConfig(): string[] {
    const source = readFileSync(join(nativeRoot, "app.config.ts"), "utf-8");
    const names = [...source.matchAll(/"\.\/assets\/(\w+)\.icon"/g)].flatMap((match) =>
        match[1] === undefined ? [] : [match[1]]
    );
    if (names.length === 0) {
        throw new Error("app.config.ts no longer names a primary icon bundle");
    }
    return names;
}

describe("app icon catalogue", () => {
    it("offers the same alternates the build registers", () => {
        expect(declaredInAppConfig()).toStrictEqual([...ALTERNATE_ICON_NAMES]);
    });

    it("ships a bundle for every alternate it offers", () => {
        for (const name of ALTERNATE_ICON_NAMES) {
            expect(existsSync(join(nativeRoot, "assets", `${name}.icon`, "icon.json"))).toBeTruthy();
        }
    });

    it("ships a bundle for every primary a build can launch with", () => {
        for (const name of primaryIconsInAppConfig()) {
            expect(existsSync(join(nativeRoot, "assets", `${name}.icon`, "icon.json"))).toBeTruthy();
        }
    });
});

describe("choosing an icon", () => {
    const ON_MONO: AppIconState = { active: "OutlayrMono", pending: null };

    function tap(state: AppIconState, name: string | null): AppIconState {
        return appIconTransition(state, { kind: "tap", name });
    }

    it("restores the icon iOS reports when the change is refused", () => {
        const refused = appIconTransition(tap(ON_MONO, "OutlayrInk"), {
            kind: "rejected",
            reported: "OutlayrMono",
        });
        expect(refused).toStrictEqual({ active: "OutlayrMono", pending: null });
    });
});
