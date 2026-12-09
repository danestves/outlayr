import { APP_URL } from "@outlayr/shared/urls";

import { Icon } from "@/components/icon";
import { StoreBadges } from "@/components/store-badges";
import { useIntlayer } from "@/lib/intlayer";

export function InviteInfo({ code }: { code: string }) {
    const { how, open, rules, web } = useIntlayer("invite");
    return (
        <>
            <div className="mt-10 flex flex-col items-start gap-6 delay-300" data-reveal>
                <StoreBadges placement="invite" />
                <div className="flex flex-wrap items-center gap-3">
                    <a
                        className="fluid bg-surface hover:bg-foreground/5 inline-flex items-center gap-3 rounded-full px-6 py-3 text-base font-semibold active:scale-[0.98]"
                        data-track="invite_open_clicked"
                        href={`outlayr://i/${code.toLowerCase()}`}
                    >
                        <Icon name="device-mobile" />
                        {open}
                    </a>
                    <a
                        className="fluid bg-surface hover:bg-foreground/5 inline-flex items-center gap-3 rounded-full px-6 py-3 text-base font-semibold active:scale-[0.98]"
                        href={`${APP_URL}/i/${code.toLowerCase()}`}
                    >
                        <Icon name="arrow-up-right" />
                        {web}
                    </a>
                </div>
            </div>
            <div className="text-muted mt-16 max-w-[680px] space-y-2 delay-300" data-reveal>
                <p>{how}</p>
                <p>{rules}</p>
            </div>
        </>
    );
}
