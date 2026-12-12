import { Button } from "panelui-web/button";
import { useIntlayer } from "react-intlayer";

import { useLedgerSettings } from "@/lib/ledger-settings";
import { photoSrc } from "@/lib/photo-src";

import { Frame, HEADLINE, QUIET } from "./chrome";
import { LedgerPanel } from "./ledger-panel";

const WIDE = "w-full";

/** Only importers the web app has are named: Money Manager, Notion and any CSV. */
const APPS = [
    { domain: "realbyteapps.com", name: "Money Manager" },
    { domain: "notion.so", name: "Notion" },
] as const;

export function Welcome({ onContinue, onImport }: { onContinue: () => void; onImport: () => void }) {
    const { welcome } = useIntlayer("dashboard-onboarding");
    const { currency } = useLedgerSettings();
    return (
        <Frame
            footer={<p className={QUIET}>{welcome.footer}</p>}
            panel={<LedgerPanel currency={currency} draft={null} reminder="unset" step="welcome" />}
        >
            <h1 className={`mb-1.5 ${HEADLINE}`}>{welcome.title}</h1>
            <p className={`mb-6 ${QUIET}`}>{welcome.line}</p>
            <div className="flex flex-col gap-2.5">
                <Button autoFocus className={WIDE} onClick={onContinue} size="lg">
                    {welcome.continue}
                </Button>
                <Button className={WIDE} onClick={onImport} size="lg" variant="outline">
                    {welcome.importing}
                </Button>
            </div>
            <div className="mt-6 flex items-center gap-2">
                {APPS.map((app) => (
                    <img
                        alt=""
                        className="size-5 shrink-0 rounded-sm object-contain"
                        loading="lazy"
                        key={app.domain}
                        src={photoSrc(`merchants/${app.domain}`)}
                    />
                ))}
                <span className={QUIET}>{welcome.apps}</span>
            </div>
        </Frame>
    );
}
