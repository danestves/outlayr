import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import Calendar03Icon from "@hugeicons/core-free-icons/Calendar03Icon";
import CheckmarkBadge01Icon from "@hugeicons/core-free-icons/CheckmarkBadge01Icon";
import CloudIcon from "@hugeicons/core-free-icons/CloudIcon";
import DashboardSpeed01Icon from "@hugeicons/core-free-icons/DashboardSpeed01Icon";
import Database01Icon from "@hugeicons/core-free-icons/Database01Icon";
import DollarCircleIcon from "@hugeicons/core-free-icons/DollarCircleIcon";
import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
import Mail01Icon from "@hugeicons/core-free-icons/Mail01Icon";
import Notification03Icon from "@hugeicons/core-free-icons/Notification03Icon";
import Plug01Icon from "@hugeicons/core-free-icons/Plug01Icon";
import PreferenceHorizontalIcon from "@hugeicons/core-free-icons/PreferenceHorizontalIcon";
import Tag01Icon from "@hugeicons/core-free-icons/Tag01Icon";
import UserAdd01Icon from "@hugeicons/core-free-icons/UserAdd01Icon";
import UserIcon from "@hugeicons/core-free-icons/UserIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useCallback, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";
import { Skeleton } from "skullet/react";

import { bankOverviewQuery, limitsQuery, pushConfigQuery, webhooksQuery } from "@/lib/account-state";
import { viewTransition } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { endpointState, webhooksOpen } from "@/lib/webhooks";
import type { WebhookStatusView } from "@/lib/webhooks";

const SECTIONS = {
    about: { icon: InformationCircleIcon, to: "/settings/about" },
    account: { icon: UserIcon, to: "/settings/account" },
    categories: { icon: Tag01Icon, to: "/settings/categories" },
    connections: { icon: Plug01Icon, to: "/settings/connections" },
    currency: { icon: DollarCircleIcon, to: "/settings/currency" },
    data: { icon: Database01Icon, to: "/settings/data" },
    email: { icon: Mail01Icon, to: "/settings/email" },
    invite: { icon: UserAdd01Icon, to: "/settings/invite" },
    notifications: { icon: Notification03Icon, to: "/settings/notifications" },
    plan: { icon: CheckmarkBadge01Icon, to: "/settings/plan" },
    preferences: { icon: PreferenceHorizontalIcon, to: "/settings/preferences" },
    profile: { icon: UserIcon, to: "/settings/profile" },
    sync: { icon: CloudIcon, to: "/settings/sync" },
    time: { icon: Calendar03Icon, to: "/settings/time" },
    usage: { icon: DashboardSpeed01Icon, to: "/settings/usage" },
} as const;

const GROUPS = [
    ["profile", "account", "plan", "usage", "invite"],
    ["preferences", "currency", "time", "notifications", "email"],
    ["categories", "connections", "sync", "data"],
    ["about"],
] as const;

const VALUE = "text-app-caption font-app-mono shrink-0 tabular-nums";

/** A badge reads an answer another screen cached; a disabled convexQuery still opens a live subscription. */
function useCachedWebhooks() {
    const client = useQueryClient();
    const read = useCallback(() => client.getQueryData<WebhookStatusView>(webhooksQuery.queryKey), [client]);
    const subscribe = useCallback(
        (onChange: () => void) => {
            let seen = read();
            return client.getQueryCache().subscribe(() => {
                const next = read();
                if (next !== seen) {
                    seen = next;
                    onChange();
                }
            });
        },
        [client, read]
    );
    return useSyncExternalStore(subscribe, read, read);
}

// PanelUI has no sidebar nav part, so the frame's metrics are drawn here.
export function SettingsNav({ list = false }: { list?: boolean }) {
    const { sections, usage } = useIntlayer("dashboard-settings");
    const { data: push } = useQuery(pushConfigQuery);
    const { data: limits } = useQuery(limitsQuery);
    const { data: banks } = useQuery(bankOverviewQuery);
    const [webhooksOn] = useState(() => webhooksOpen(Date.now()));
    const webhooks = useCachedWebhooks();
    let tier: ReactNode = null;
    if (limits !== undefined && limits !== null) {
        tier = limits.pro ? usage.pro : usage.free;
    }
    const failing = webhooks?.endpoints.filter((endpoint) => endpointState(endpoint) === "failing").length ?? 0;
    const attention =
        (banks?.accounts.filter((account) => account.status === "relink").length ?? 0) + (webhooksOn ? failing : 0);
    const valueOf = (key: keyof typeof SECTIONS) => {
        if (key === "plan" && tier !== null) {
            return <span className={cn(VALUE, "text-app-muted")}>{tier}</span>;
        }
        if (key === "connections" && attention > 0) {
            return <span className={cn(VALUE, "text-app-warn")}>{attention}</span>;
        }
        return null;
    };
    return (
        <nav className={cn("flex flex-col", list ? "gap-0" : "gap-0.5")}>
            {GROUPS.map((group, index) => (
                <div
                    className={cn(
                        "flex flex-col",
                        list ? "gap-0" : "gap-0.5",
                        index > 0 && (list ? "mt-6" : "border-app-rule mt-2.5 border-t pt-2.5")
                    )}
                    key={index}
                >
                    {group
                        .filter((key) => key !== "notifications" || push?.publicKey !== null)
                        .map((key) => {
                            const { icon: Icon, to } = SECTIONS[key];
                            const link = (
                                <Link
                                    activeProps={{ "data-on": "" }}
                                    className={
                                        list
                                            ? "border-app-rule text-app-title flex h-12 items-center gap-3 border-b"
                                            : "group text-app-muted hover:text-app-ink data-on:bg-app-fill data-on:text-app-ink text-app-label rounded-app-md flex h-8.5 items-center gap-2.5 px-2.5 font-medium"
                                    }
                                    key={key}
                                    to={to}
                                    viewTransition={viewTransition(list ? "push-left" : "dissolve")}
                                >
                                    <HugeiconsIcon
                                        className="text-app-muted group-data-on:text-app-tint size-4 shrink-0"
                                        icon={Icon}
                                    />
                                    <span className="min-w-0 flex-1 truncate">{sections[key]}</span>
                                    {valueOf(key)}
                                    {list ? (
                                        <HugeiconsIcon className="text-app-muted size-4.5" icon={ArrowRight01Icon} />
                                    ) : null}
                                </Link>
                            );
                            return key === "notifications" && push === undefined ? (
                                <Skeleton key={key} loading>
                                    {link}
                                </Skeleton>
                            ) : (
                                link
                            );
                        })}
                </div>
            ))}
        </nav>
    );
}
