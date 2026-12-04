import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useLocation } from "@tanstack/react-router";
import { Toast } from "panelui-web/toast";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Sampled, useSample } from "@/components/dashboard/shell/sampled";
import { DashboardShell } from "@/components/dashboard/shell/shell";

import { AboutSettings } from "./about/screen";
import { Account } from "./account";
import { Categories } from "./categories/screen";
import { settingsToasts } from "./categories/write";
import { Connections } from "./connections";
import { Currency } from "./currency";
import { DataSettings } from "./data/screen";
import { Email } from "./email";
import { Invite } from "./invite";
import { SettingsNav } from "./nav";
import { Notifications } from "./notifications";
import { Plan } from "./plan";
import { Preferences } from "./preferences";
import { ProfileSettings } from "./profile";
import { Sync } from "./sync";
import { Time } from "./time";
import { Usage } from "./usage";

export function SettingsLayout({ children }: { children: ReactNode }) {
    const { title } = useIntlayer("dashboard-settings");
    const plan = useLocation({ select: (location) => location.pathname === "/settings/plan" });
    return (
        <Toast.Provider position="bottom-center" toastManager={settingsToasts}>
            <div className="flex min-h-full min-w-0">
                {plan ? null : (
                    <aside className="border-app-rule sticky top-0 flex h-dvh w-52 shrink-0 flex-col border-r px-3 max-lg:hidden">
                        <h1 className="text-app-heading flex h-16 shrink-0 items-center px-2.5 font-semibold">
                            {title}
                        </h1>
                        <div className="min-h-0 flex-1 overflow-y-auto pb-4">
                            <SettingsNav />
                        </div>
                    </aside>
                )}
                <main className="sm:px-app-gutter @container min-w-0 flex-1 px-4 pb-5">{children}</main>
            </div>
        </Toast.Provider>
    );
}

const SECTIONS = {
    about: AboutSettings,
    account: Account,
    categories: Categories,
    connections: Connections,
    currency: Currency,
    data: DataSettings,
    invite: Invite,
    preferences: Preferences,
    time: Time,
    email: Email,
    notifications: Notifications,
    plan: Plan,
    profile: ProfileSettings,
    sync: Sync,
    usage: Usage,
} as const;

const unanswered = new QueryClient({ defaultOptions: { queries: { enabled: false } } });

const isSection = (name: string | undefined): name is keyof typeof SECTIONS => name !== undefined && name in SECTIONS;

export function SettingsPending() {
    const { loadingLabel } = useIntlayer("dashboard");
    const sample = useSample();
    const name = useLocation({ select: (location) => location.pathname.split("/")[2] });
    const Section = isSection(name) ? SECTIONS[name] : undefined;
    return (
        <QueryClientProvider client={unanswered}>
            <SettingsLayout>
                {Section ? (
                    <Sampled label={loadingLabel.value} sample={sample}>
                        <Section />
                    </Sampled>
                ) : (
                    <SettingsNav list />
                )}
            </SettingsLayout>
        </QueryClientProvider>
    );
}

export function SettingsFirstVisit() {
    return (
        <Toast.Provider position="bottom-right">
            <DashboardShell>
                <SettingsPending />
            </DashboardShell>
        </Toast.Provider>
    );
}
