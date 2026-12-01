import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import * as Schema from "effect/Schema";

import { features } from "../src/features";
import type { Feature, Step } from "../src/features";

const SCHEME = "outlayr://";
const SEE_TIMEOUT_MS = 15_000;
const THREE_BUTTON_NAV = "com.android.internal.systemui.navbar.threebutton";

const decodeSessions = Schema.decodeUnknownSync(
    Schema.fromJsonString(
        Schema.Struct({
            data: Schema.Struct({
                sessions: Schema.Array(
                    Schema.Struct({ id: Schema.String, name: Schema.String, platform: Schema.String })
                ),
            }),
        })
    )
);

const quote = (value: string) => {
    if (value.includes("\n") || value.endsWith("\\")) {
        throw new Error(`An agent-device replay line can't carry ${JSON.stringify(value)}`);
    }
    return `'${value.replaceAll("'", String.raw`\'`)}'`;
};

const toLine = (step: Step) => {
    if ("press" in step) {
        return `press ${quote(step.press)}`;
    }
    if ("fill" in step) {
        return `fill ${quote(step.fill[0])} ${quote(step.fill[1])}`;
    }
    if ("see" in step) {
        return `wait text ${quote(step.see)} ${SEE_TIMEOUT_MS}`;
    }
    if ("scroll" in step) {
        return `scroll ${step.scroll}`;
    }
    return "back";
};

const toScript = (feature: Feature) =>
    // A tap while a deep-linked modal is still sliding in lands on a moving ScrollView and is dropped.
    [`open ${quote(`${SCHEME}${feature.link.slice(1)}`)}`, "wait stable", ...feature.steps.map(toLine), ""].join("\n");

const isFeatureId = (id: string): id is keyof typeof features => Object.hasOwn(features, id);

const [id = "", separator, ...deviceArgs] = process.argv.slice(2);
if (!isFeatureId(id) || (separator !== undefined && separator !== "--")) {
    console.error(
        `Usage: verify <feature> -- --session <name> [<agent-device flags>]\nFeatures: ${Object.keys(features).join(", ")}`
    );
    process.exit(1);
}

const agentDevice = (args: string[]) => execFileSync("agent-device", [...args, ...deviceArgs], { stdio: "inherit" });

// Three-button navigation is the tallest bar Android draws over an edge-to-edge app, so a screen
// that clears it clears gesture navigation too. Only the session's own device is switched.
const switchToThreeButtonNav = () => {
    const sessionAt = deviceArgs.indexOf("--session");
    const session = sessionAt === -1 ? undefined : deviceArgs[sessionAt + 1];
    if (session === undefined) {
        throw new Error("verify needs the device's --session flag, so it switches only that device's navigation");
    }
    const { sessions } = decodeSessions(
        execFileSync("agent-device", ["session", "list", "--json", ...deviceArgs], { encoding: "utf-8" })
    ).data;
    // A gateway prefixes the session with its lease, so the name only has to end in it.
    const own = sessions.filter(({ name }) => name === session || name.endsWith(`:${session}`));
    const [device] = own;
    if (device === undefined || own.length > 1) {
        throw new Error(`expected one agent-device session named ${session}, found ${own.length}`);
    }
    if (device.platform !== "android") {
        return;
    }
    execFileSync(
        "simlock",
        ["adb", "-s", device.id, "shell", "cmd", "overlay", "enable-exclusive", "--category", THREE_BUTTON_NAV],
        { stdio: "inherit" }
    );
};

const out = join(tmpdir(), "outlayr-verify", id);
mkdirSync(out, { recursive: true });
const script = join(out, `${id}.ad`);
const proof = join(out, `${id}.png`);
writeFileSync(script, toScript(features[id]));

switchToThreeButtonNav();
agentDevice(["replay", script]);
agentDevice(["screenshot", proof]);
console.log(`${features[id].proves}\nproof: ${proof}\nscript: ${script}`);
