import type { PaywallTrigger } from "@/domain/paywall-trigger";

export type TopBlock =
    | "accounts"
    | "autolog"
    | "currencies"
    | "first_entry"
    | "generic"
    | "installment_apps"
    | "onboarding"
    | "sync";

export type AlsoRow = "accounts" | "autolog" | "currencies" | "installments" | "sync";

const ALSO_ROWS = ["autolog", "currencies", "installments", "sync"] as const satisfies readonly AlsoRow[];

const ALSO_ROW_LIMIT = 3;

const METER_SEGMENTS = 12;

export function topBlockOf(trigger: typeof PaywallTrigger.Type, autologUsed: number): TopBlock {
    switch (trigger) {
        case "autolog": {
            return autologUsed > 0 ? "autolog" : "generic";
        }
        case "accounts":
        case "currencies":
        case "first_entry":
        case "installment_apps":
        case "onboarding": {
            return trigger;
        }
        case "people": {
            return "accounts";
        }
        case "free_plan":
        case "settings":
        case "sync":
        case "unknown":
        case "usage": {
            return "sync";
        }
        default: {
            return "generic";
        }
    }
}

const COVERED = {
    accounts: null,
    autolog: "autolog",
    currencies: "currencies",
    first_entry: null,
    generic: null,
    installment_apps: "installments",
    onboarding: null,
    sync: "sync",
} as const satisfies Record<TopBlock, AlsoRow | null>;

export function alsoRowsFor(block: TopBlock): AlsoRow[] {
    if (block === "first_entry" || block === "generic" || block === "sync") {
        return ["accounts", "autolog", "currencies", "sync"];
    }
    if (block === "accounts") {
        return ["autolog", "currencies"];
    }
    return ALSO_ROWS.filter((row) => row !== COVERED[block]).slice(0, ALSO_ROW_LIMIT);
}

export function alsoHeadingFor(block: TopBlock): "pro.also.all" | "pro.also.gives" {
    return block === "first_entry" || block === "generic" || block === "sync" ? "pro.also.gives" : "pro.also.all";
}

/** Filled segments are what was logged, tinted ones what is waiting; each side keeps one segment while it has any. */
interface MeterSegments {
    filled: number;
    waiting: number;
}

export function meterSegments(used: number, waiting: number): MeterSegments {
    const total = used + waiting;
    if (total === 0) {
        return { filled: 0, waiting: 0 };
    }
    if (waiting === 0) {
        return { filled: METER_SEGMENTS, waiting: 0 };
    }
    if (used === 0) {
        return { filled: 0, waiting: METER_SEGMENTS };
    }
    const filled = Math.min(METER_SEGMENTS - 1, Math.max(1, Math.round((METER_SEGMENTS * used) / total)));
    return { filled, waiting: METER_SEGMENTS - filled };
}
