import { useCallback, useState } from "react";
import type { KeyboardEvent } from "react";
import { useIntlayer } from "react-intlayer";

import { FILM_SECONDS } from "@/components/app-ui/capture-timing";

import { FeaturePhone } from "./feature-phone";

import "./sections.css";
import { useClock, useSeen } from "./use-clock";

const STEP_MS = 4200;

type GroupId = "everywhere" | "log" | "money" | "plan" | "yours";

interface Feature {
    id: ItemId;
    pro?: boolean;
}

interface Group {
    id: GroupId;
    items: readonly Feature[];
}

const FIRST: Feature = { id: "type" };

const LOG: Group = {
    id: "log",
    items: [FIRST, { id: "say" }, { id: "snap" }, { id: "applePay" }, { id: "bank", pro: true }, { id: "import" }],
};

const GROUPS: readonly Group[] = [
    LOG,
    {
        id: "plan",
        items: [{ id: "budgets" }, { id: "goals" }, { id: "subscriptions" }, { id: "insights" }],
    },
    {
        id: "money",
        items: [{ id: "accounts" }, { id: "currencies" }, { id: "split" }],
    },
    { id: "everywhere", items: [{ id: "widgets" }, { id: "watch" }, { id: "web", pro: true }, { id: "offline" }] },
    {
        id: "yours",
        items: [
            { id: "profiles", pro: true },
            { id: "notion", pro: true },
            { id: "export" },
            { id: "appearance" },
            { id: "privacy" },
            { id: "languages" },
        ],
    },
];

type ItemId =
    | "accounts"
    | "appearance"
    | "applePay"
    | "bank"
    | "budgets"
    | "currencies"
    | "export"
    | "goals"
    | "import"
    | "insights"
    | "languages"
    | "notion"
    | "offline"
    | "privacy"
    | "profiles"
    | "say"
    | "snap"
    | "split"
    | "subscriptions"
    | "type"
    | "watch"
    | "web"
    | "widgets";

const FILM_STEP_MS: Partial<Record<ItemId, number>> = {
    say: FILM_SECONDS.say * 1000 + 1000,
    snap: FILM_SECONDS.snap * 1000 + 1000,
    type: FILM_SECONDS.type * 1000 + 1000,
};

const FLAT = GROUPS.flatMap((group) => group.items.map((item) => ({ group: group.id, item })));

function nextTab(key: string, at: number): number | null {
    switch (key) {
        case "ArrowLeft": {
            return (at + GROUPS.length - 1) % GROUPS.length;
        }
        case "ArrowRight": {
            return (at + 1) % GROUPS.length;
        }
        case "Home": {
            return 0;
        }
        case "End": {
            return GROUPS.length - 1;
        }
        default: {
            return null;
        }
    }
}

export function Features() {
    const { features } = useIntlayer("landingSections");
    const { ref, seen } = useSeen<HTMLDivElement>();
    const [engaged, setEngaged] = useState(false);
    const [start, setStart] = useState({ at: 0, from: 0, picks: 0 });
    const [stepMs, setStepMs] = useState(STEP_MS);
    const { reduced, tick } = useClock(stepMs, seen && !engaged, start.picks);
    const since = tick - start.from;
    const index = (start.at + since) % FLAT.length;
    const current = FLAT[index] ?? { group: LOG.id, item: FIRST };
    const wantedStep = FILM_STEP_MS[current.item.id] ?? STEP_MS;
    if (wantedStep !== stepMs) {
        setStepMs(wantedStep);
    }
    const pick = (at: number) => setStart((previous) => ({ at, from: tick, picks: previous.picks + 1 }));
    const group = GROUPS.find((entry) => entry.id === current.group) ?? LOG;
    const step = `${start.picks}-${since}`;
    const centerActive = useCallback((node: HTMLButtonElement | null) => {
        const list = node?.parentElement;
        if (!node || !list || list.scrollWidth <= list.clientWidth) {
            return;
        }
        const listRect = list.getBoundingClientRect();
        const nodeRect = node.getBoundingClientRect();
        const left = list.scrollLeft + nodeRect.left - listRect.left - (list.clientWidth - nodeRect.width) / 2;
        list.scrollTo({ left, behavior: "smooth" });
    }, []);
    const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
        const tabs = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
        const active = document.activeElement;
        const focused = active instanceof HTMLButtonElement ? tabs.indexOf(active) : -1;
        const selected = GROUPS.findIndex((entry) => entry.id === group.id);
        const next = nextTab(event.key, Math.max(focused === -1 ? selected : focused, 0));
        if (next === null) {
            return;
        }
        event.preventDefault();
        const entry = GROUPS[next];
        if (entry) {
            pick(FLAT.findIndex((flat) => flat.group === entry.id));
            tabs[next]?.focus();
        }
    };
    return (
        <section
            aria-labelledby="features-title"
            className="ld-s2 ld-feats-sec"
            onClickCapture={() => setEngaged(true)}
            onFocusCapture={() => setEngaged(true)}
            onKeyDownCapture={() => setEngaged(true)}
        >
            <div className="ld-wrap">
                <div className="ld-center ld-s2-head" data-reveal="group">
                    <h2 className="ld-h2 ld-r" id="features-title">
                        {features.title}
                    </h2>
                    <p className="ld-lead ld-r" style={{ "--i": "1" }}>
                        {features.lead}
                    </p>
                    <div
                        aria-label={features.groupsLabel.value}
                        className="ld-tabs ld-r"
                        onKeyDown={onTabKey}
                        role="tablist"
                        style={{ "--i": "2" }}
                        tabIndex={-1}
                    >
                        {GROUPS.map((entry) => (
                            <button
                                aria-controls="features-panel"
                                aria-selected={entry.id === group.id}
                                className="ld-tab"
                                id={`features-tab-${entry.id}`}
                                key={entry.id}
                                onClick={() => pick(FLAT.findIndex((flat) => flat.group === entry.id))}
                                role="tab"
                                tabIndex={entry.id === group.id ? 0 : -1}
                                type="button"
                            >
                                {features.groups[entry.id]} <span>{entry.items.length}</span>
                            </button>
                        ))}
                    </div>
                </div>
                <div className="ld-feats" data-reveal="group" ref={ref}>
                    <div
                        aria-labelledby={`features-tab-${group.id}`}
                        className="ld-feat-list ld-r"
                        id="features-panel"
                        role="tabpanel"
                    >
                        {group.items.map((item) => {
                            const at = FLAT.findIndex((flat) => flat.item.id === item.id);
                            const on = at === index;
                            const copy = features.items[item.id];
                            return (
                                <button
                                    aria-pressed={on}
                                    className="ld-feat"
                                    key={item.id}
                                    onClick={() => pick(at)}
                                    ref={on ? centerActive : undefined}
                                    type="button"
                                >
                                    <span className="ld-feat-name">
                                        <b>{copy.name}</b>
                                        {item.pro ? <span className="ld-pro">PRO</span> : null}
                                    </span>
                                    <span className="ld-feat-desc">{copy.desc}</span>
                                    {on ? (
                                        <span aria-hidden="true" className="ld-feat-track">
                                            <span
                                                data-still={reduced ? "" : undefined}
                                                key={step}
                                                style={{ animationDuration: `${stepMs}ms` }}
                                            />
                                        </span>
                                    ) : null}
                                </button>
                            );
                        })}
                    </div>
                    <div aria-hidden="true" className="ld-feat-phone ld-r" style={{ "--i": "1" }}>
                        <div className="ld-feat-pop" key={step}>
                            <FeaturePhone id={current.item.id} />
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
