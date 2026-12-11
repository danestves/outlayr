import Notification03Icon from "@hugeicons/core-free-icons/Notification03Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { api } from "@outlayr/backend/convex/_generated/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "panelui-web/button";
import { useToast } from "panelui-web/toast";
import { useReducer, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";
import { Skeleton } from "skullet/react";

import { RadioGroup } from "@/components/ui/radio";
import { TimeField } from "@/components/ui/time-field";
import { pushConfigQuery, pushEndpointQuery, reminderQuery } from "@/lib/account-state";
import { convexClient } from "@/lib/convex";
import { clockOf } from "@/lib/ledger";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { currentPush, pushAccess, subscribePush } from "@/lib/web-push";
import type { PushAccess } from "@/lib/web-push";

import { Tile } from "./account";
import { ChoiceRow, Row, SectionHead, SettingsCard, ToggleRow, Tray } from "./parts";

const MORNING = 480;
const EVENING = 1200;
const DEFAULT_CUSTOM = 1290;
const noSubscribe = () => () => undefined;

// The compiler bails on `?.` and `??` inside try, so the key defaults live here.
const pushKeys = (keys: PushSubscriptionJSON["keys"]) => ({ auth: keys?.auth ?? "", p256dh: keys?.p256dh ?? "" });

/** A foreign endpoint is replaced rather than reused; without a key there is nothing to subscribe to. */
async function renewPush(held: PushSubscription | null, publicKey: string | null | undefined) {
    if (!publicKey) {
        return null;
    }
    if (held !== null) {
        await held.unsubscribe();
    }
    return subscribePush(publicKey);
}

type Slot = "custom" | "evening" | "morning";

const slotOf = (minute: number): Slot => {
    if (minute === MORNING) {
        return "morning";
    }
    return minute === EVENING ? "evening" : "custom";
};

function useReminder() {
    const { data: push } = useQuery(pushEndpointQuery);
    const endpoint = push?.endpoint ?? null;
    const { data: saved } = useQuery(reminderQuery(endpoint));
    return {
        endpoint,
        foreign: endpoint !== null && saved === null,
        loading: push === undefined || (endpoint !== null && saved === undefined),
        saved: saved ?? null,
    };
}

export function Notifications() {
    const copy = useIntlayer("dashboard-notifications");
    const { sections } = useIntlayer("dashboard-settings");
    const { locale } = useLocale();
    const { clockTime } = useDisplayFormat();
    const toast = useToast();
    const queryClient = useQueryClient();
    const { data: config } = useQuery(pushConfigQuery);
    const { endpoint, foreign, loading, saved } = useReminder();
    const [, reread] = useReducer((count: number) => count + 1, 0);
    const access = useSyncExternalStore<PushAccess | null>(noSubscribe, pushAccess, () => null);
    const [draft, setDraft] = useState<number | false | null>(null);
    const [customSlot, setCustomSlot] = useState(false);
    const minute = draft === null ? (saved?.dailyMinute ?? false) : draft;
    const on = minute !== false;
    const slot: Slot = customSlot ? "custom" : slotOf(minute === false ? MORNING : minute);
    const available = access === "allowed" || access === "prompt";
    const time = (at: number) => clockTime(clockOf(at));

    const save = async (next: number) => {
        const previous = draft;
        const publicKey = config?.publicKey;
        setDraft(next);
        try {
            const held = await currentPush();
            let subscription = held;
            if (foreign) {
                subscription = null;
            }
            if (subscription === null) {
                subscription = await renewPush(held, publicKey);
            }
            reread();
            if (subscription === null) {
                setDraft(previous);
                return;
            }
            const { auth, p256dh } = pushKeys(subscription.toJSON().keys);
            await convexClient().mutation(api.webPush.save, {
                auth,
                dailyMinute: next,
                endpoint: subscription.endpoint,
                locale: String(locale),
                p256dh,
                timeZone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
            });
            queryClient.setQueryData(pushEndpointQuery.queryKey, { endpoint: subscription.endpoint });
        } catch {
            setDraft(previous);
            reread();
            toast.add({ title: copy.failed.value, type: "destructive" });
        }
    };

    const turnOff = async () => {
        const previous = draft;
        setDraft(false);
        try {
            if (endpoint !== null) {
                await convexClient().mutation(api.webPush.remove, { endpoint });
            }
        } catch {
            setDraft(previous);
            toast.add({ title: copy.failed.value, type: "destructive" });
        }
    };

    const pick = (next: Slot) => {
        setCustomSlot(next === "custom");
        const presets = { custom: DEFAULT_CUSTOM, evening: EVENING, morning: MORNING };
        void save(presets[next]);
    };

    if (config && config.publicKey === null) {
        return <SectionHead title={sections.notifications} />;
    }
    const allowed = access === "allowed";
    let browserHint: ReactNode = copy.unsupportedBody;
    if (access === "blocked") {
        browserHint = copy.offBody;
    }
    let browserTitle: ReactNode = copy.notAllowed;
    if (access === "allowed") {
        browserTitle = copy.allowed;
    } else if (access === "unsupported") {
        browserTitle = copy.unsupportedTitle;
    }
    return (
        <Tray>
            <SectionHead title={sections.notifications} />
            <Skeleton loading={access === null}>
                <SettingsCard title={copy.browser}>
                    <Row
                        hint={browserHint}
                        label={browserTitle}
                        leading={
                            <Tile>
                                <HugeiconsIcon icon={Notification03Icon} size={16} />
                            </Tile>
                        }
                    >
                        {access === "unsupported" || allowed ? null : (
                            <Button onClick={reread} size="sm" variant="outline">
                                {copy.checkAgain}
                            </Button>
                        )}
                    </Row>
                </SettingsCard>
            </Skeleton>
            <Skeleton loading={loading || config === undefined}>
                <SettingsCard
                    footer={
                        <span className="text-app-muted">
                            {on && available
                                ? copy.next({ time: <span className="font-app-mono">{time(minute)}</span> })
                                : copy.none}
                        </span>
                    }
                    title={copy.daily}
                >
                    <div className={available ? undefined : "opacity-50"}>
                        <ToggleRow
                            checked={on && available}
                            disabled={!available || loading || config === undefined}
                            hint={copy.remindHint}
                            label={copy.remind.value}
                            onChange={(next) => (next ? save(minute === false ? MORNING : minute) : turnOff())}
                        />
                    </div>
                    <RadioGroup
                        aria-label={copy.daily.value}
                        className={on && available ? "gap-0" : "gap-0 opacity-50"}
                        disabled={!(on && available)}
                        // SAFETY: every Radio in this group has a Slot value.
                        onValueChange={(next) => pick(next as Slot)}
                        value={on && available ? slot : ""}
                    >
                        <ChoiceRow hint={copy.morningHint} label={copy.morning} value="morning">
                            <span className="text-app-muted text-app-caption font-app-mono tabular-nums">
                                {time(MORNING)}
                            </span>
                        </ChoiceRow>
                        <ChoiceRow hint={copy.eveningHint} label={copy.evening} value="evening">
                            <span className="text-app-muted text-app-caption font-app-mono tabular-nums">
                                {time(EVENING)}
                            </span>
                        </ChoiceRow>
                        <ChoiceRow hint={copy.customHint} label={copy.custom} value="custom">
                            <div className="w-50">
                                <TimeField
                                    disabled={!(on && available && slot === "custom")}
                                    label={copy.custom.value}
                                    onValue={(next) => {
                                        if (next !== null) {
                                            void save(next);
                                        }
                                    }}
                                    value={slot === "custom" && minute !== false ? minute : DEFAULT_CUSTOM}
                                    zone={new Intl.DateTimeFormat().resolvedOptions().timeZone}
                                />
                            </div>
                        </ChoiceRow>
                    </RadioGroup>
                </SettingsCard>
            </Skeleton>
        </Tray>
    );
}
