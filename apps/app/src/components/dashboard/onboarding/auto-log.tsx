import AppleIcon from "@hugeicons/core-free-icons/AppleIcon";
import Mic01Icon from "@hugeicons/core-free-icons/Mic01Icon";
import Notification03Icon from "@hugeicons/core-free-icons/Notification03Icon";
import PlayStoreIcon from "@hugeicons/core-free-icons/PlayStoreIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import type { IconSvgElement } from "@hugeicons/react";
import { APP_STORE_URL, PLAY_STORE_URL } from "@outlayr/shared/urls";
import { Badge } from "panelui-web/badge";
import { Button } from "panelui-web/button";
import { useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { photoSrc } from "@/lib/photo-src";

import { Frame, HEADLINE, QUIET } from "./chrome";
import { LedgerBand, LedgerPanel } from "./ledger-panel";
import type { ReminderAnswer } from "./ledger-panel";

const BANKS = ["bbva.com", "santander.com", "revolut.com"] as const;

function BankLogo({ domain }: { domain: string }) {
    const [failed, setFailed] = useState(false);
    if (failed) {
        return <span aria-hidden className="size-5 shrink-0" />;
    }
    return (
        <img
            alt=""
            className="size-5 shrink-0 rounded-sm object-contain"
            loading="lazy"
            onError={() => setFailed(true)}
            src={photoSrc(`merchants/${domain}`)}
        />
    );
}

function Way({
    hint,
    icon,
    title,
    extra,
}: {
    extra?: ReactNode;
    hint: ReactNode;
    icon: IconSvgElement;
    title: ReactNode;
}) {
    const { autoLog } = useIntlayer("dashboard-onboarding");
    return (
        <li className="border-app-rule flex items-center gap-3 border-t px-4 py-3 first:border-t-0">
            <span className="text-app-muted flex w-5 shrink-0 justify-center">
                <HugeiconsIcon icon={icon} size={20} />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block font-medium">{title}</span>
                <span className={`block ${QUIET}`}>{hint}</span>
                {extra}
            </span>
            <Badge className="text-app-muted shrink-0" variant="outline">
                {autoLog.onPhone}
            </Badge>
        </li>
    );
}

export function AutoLog({
    currency,
    onBack,
    onContinue,
    reminder,
}: {
    currency: string;
    onBack: () => void;
    onContinue: () => void;
    reminder: ReminderAnswer;
}) {
    const { autoLog, back } = useIntlayer("dashboard-onboarding");
    return (
        <Frame
            band={<LedgerBand currency={currency} draft={null} step="auto-log" />}
            current="auto-log"
            footer={
                <div className="flex items-center gap-2">
                    <Button onClick={onBack} size="sm" variant="ghost">
                        {back}
                    </Button>
                    <Button className="ml-auto" onClick={onContinue} size="lg">
                        {autoLog.continue}
                    </Button>
                </div>
            }
            panel={<LedgerPanel currency={currency} draft={null} reminder={reminder} step="auto-log" />}
            width="max-w-100"
        >
            <h1 className={`mb-1.5 ${HEADLINE}`}>{autoLog.title}</h1>
            <p className={`mb-5 ${QUIET}`}>{autoLog.body}</p>
            <ul className="bg-app-group border-app-rule rounded-app-lg border">
                <Way hint={autoLog.cardLine} icon={AppleIcon} title={autoLog.applePayHint} />
                <Way
                    extra={
                        <span className="mt-2 flex items-center gap-1.5">
                            {BANKS.map((domain) => (
                                <BankLogo domain={domain} key={domain} />
                            ))}
                        </span>
                    }
                    hint={autoLog.bankHint}
                    icon={Notification03Icon}
                    title={autoLog.bank}
                />
                <Way hint={autoLog.siriHint} icon={Mic01Icon} title="Siri" />
            </ul>
            <div className="mt-5 flex flex-wrap items-center gap-2">
                <Button
                    render={<a aria-label="App Store" href={APP_STORE_URL} rel="noopener noreferrer" target="_blank" />}
                    size="sm"
                    variant="outline"
                >
                    <HugeiconsIcon className="text-app-muted" icon={AppleIcon} />
                    App Store
                </Button>
                <Button
                    render={
                        <a aria-label="Google Play" href={PLAY_STORE_URL} rel="noopener noreferrer" target="_blank" />
                    }
                    size="sm"
                    variant="outline"
                >
                    <HugeiconsIcon className="text-app-muted" icon={PlayStoreIcon} />
                    Google Play
                </Button>
            </div>
        </Frame>
    );
}
