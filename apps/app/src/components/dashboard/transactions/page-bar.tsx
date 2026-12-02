import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import Download01Icon from "@hugeicons/core-free-icons/Download01Icon";
import Mic01Icon from "@hugeicons/core-free-icons/Mic01Icon";
import Upload01Icon from "@hugeicons/core-free-icons/Upload01Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { Link } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { RollingNumber } from "panelui-web/rolling-number";
import { useState } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { useAccountFlows } from "@/components/dashboard/accounts/flows";
import { PageBar } from "@/components/dashboard/shell/page-bar";

import { VoiceSheet } from "./voice-sheet";

interface TransactionsBarProps {
    count: number;
    onExport: () => void;
    period: string;
    setup: boolean;
    transfers: boolean;
}

/** Intlayer gives an inserted element an empty children array, which would wipe the rolling digits. */
function RollingCount({ locales, value }: { locales: string; value: number }) {
    return <RollingNumber className="relative" locales={locales} value={value} />;
}

export function TransactionsBar({ count, onExport, period, setup, transfers }: TransactionsBarProps) {
    const { page } = useIntlayer("dashboard-ledger");
    const { add } = useIntlayer("dashboard");
    const voice = useIntlayer("dashboard-voice");
    const { locale } = useLocale();
    const { open } = useAccountFlows();
    const [speaking, setSpeaking] = useState(false);
    const entries =
        count === 1
            ? page.entryIn({ period })
            : page.entriesIn({ count: <RollingCount locales={locale} value={count} />, period });
    return (
        <>
            <PageBar subline={entries} title={page.title}>
                <div className="flex flex-wrap items-center justify-end gap-2">
                    {setup ? null : (
                        <Button className="max-md:hidden" onClick={onExport} variant="outline">
                            <HugeiconsIcon icon={Download01Icon} strokeWidth={2} />
                            {page.export}
                        </Button>
                    )}
                    <Button className="max-md:hidden" render={<Link to="/import" />} variant="outline">
                        <HugeiconsIcon icon={Upload01Icon} strokeWidth={2} />
                        {page.import}
                    </Button>
                    <Button aria-label={voice.button.value} onClick={() => setSpeaking(true)} variant="outline">
                        <HugeiconsIcon icon={Mic01Icon} strokeWidth={2} />
                        <span className="max-md:hidden">{voice.button}</span>
                    </Button>
                    {setup ? null : (
                        <Button onClick={() => open({ kind: transfers ? "transfer" : "entry" })}>
                            <HugeiconsIcon icon={Add01Icon} strokeWidth={2} />
                            {transfers ? page.newTransfer : add.entry}
                        </Button>
                    )}
                </div>
            </PageBar>
            <VoiceSheet onClose={() => setSpeaking(false)} open={speaking} />
        </>
    );
}
