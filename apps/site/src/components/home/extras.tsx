import { FILM_SECONDS } from "@/components/app-ui/capture-timing";
import { useIntlayer } from "@/lib/intlayer";

import { FirstPhone } from "./feature-phone";
import { FEATURE_STEP_MS } from "./feature-screens/timing";
import type { ItemId } from "./feature-screens/timing";

import "./sections.css";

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

const GROUPS: readonly Group[] = [
    {
        id: "log",
        items: [
            { id: "type" },
            { id: "say" },
            { id: "snap" },
            { id: "applePay" },
            { id: "bank", pro: true },
            { id: "import" },
        ],
    },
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

const FILM_STEP_MS: Partial<Record<ItemId, number>> = {
    ...FEATURE_STEP_MS,
    say: FILM_SECONDS.say * 1000 + 1000,
    snap: FILM_SECONDS.snap * 1000 + 1000,
    type: FILM_SECONDS.type * 1000 + 1000,
};

export function Features() {
    const { features } = useIntlayer("landingSections");
    return (
        <section aria-labelledby="features-title" className="ld-s2 ld-feats-sec">
            <div className="ld-wrap" data-features="">
                <div className="ld-center ld-s2-head" data-reveal="group">
                    <h2 className="ld-h2 ld-r" id="features-title">
                        {features.title}
                    </h2>
                    <p className="ld-lead ld-r" style={{ "--i": "1" }}>
                        {features.lead}
                    </p>
                    <div
                        aria-label={features.groupsLabel}
                        className="ld-tabs ld-r"
                        role="tablist"
                        style={{ "--i": "2" }}
                        tabIndex={-1}
                    >
                        {GROUPS.map(({ id, items }, index) => (
                            <button
                                aria-controls={`features-${id}`}
                                aria-selected={index === 0}
                                className="ld-tab"
                                id={`features-tab-${id}`}
                                key={id}
                                role="tab"
                                tabIndex={index === 0 ? 0 : -1}
                                type="button"
                            >
                                {features.groups[id]} <span>{items.length}</span>
                            </button>
                        ))}
                    </div>
                </div>
                <div className="ld-feats" data-reveal="group">
                    {GROUPS.map(({ id: group, items }, index) => (
                        <div
                            aria-labelledby={`features-tab-${group}`}
                            className="ld-feat-list ld-r"
                            hidden={index > 0}
                            id={`features-${group}`}
                            key={group}
                            role="tabpanel"
                        >
                            {items.map(({ id, pro }, at) => (
                                <button
                                    aria-pressed={index === 0 && at === 0}
                                    className="ld-feat"
                                    data-feature={id}
                                    data-ms={FILM_STEP_MS[id] ?? STEP_MS}
                                    key={id}
                                    type="button"
                                >
                                    <span className="ld-feat-name">
                                        <b>{features.items[id].name}</b>
                                        {pro ? <span className="ld-pro">PRO</span> : null}
                                    </span>
                                    <span className="ld-feat-desc">{features.items[id].desc}</span>
                                </button>
                            ))}
                        </div>
                    ))}
                    <div aria-hidden="true" className="ld-feat-phone ld-r" style={{ "--i": "1" }}>
                        <div className="ld-feat-pop" data-take="play">
                            <FirstPhone />
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
