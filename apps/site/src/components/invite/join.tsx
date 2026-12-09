import { APP_URL } from "@outlayr/shared/urls";

import { Icon } from "@/components/icon";
import { StoreBadges } from "@/components/store-badges";
import { useIntlayer } from "@/lib/intlayer";

export function JoinInfo({ code }: { code: string }) {
    const { how, open, web } = useIntlayer("profileJoin");
    return (
        <>
            <div className="mt-10 flex flex-col items-start gap-6 delay-300" data-reveal>
                <StoreBadges placement="invite" />
                <div className="flex flex-wrap items-center gap-3">
                    <a
                        className="fluid bg-surface hover:bg-foreground/5 inline-flex items-center gap-3 rounded-full px-6 py-3 text-base font-semibold active:scale-[0.98]"
                        data-track="profile_invite_open_clicked"
                        href={`outlayr://join/${code.toLowerCase()}`}
                    >
                        <Icon name="device-mobile" />
                        {open}
                    </a>
                    <a
                        className="fluid border-foreground/15 hover:bg-foreground/5 inline-flex items-center gap-3 rounded-full border px-6 py-3 text-base font-semibold active:scale-[0.98]"
                        href={`${APP_URL}/join/${code.toLowerCase()}`}
                    >
                        <Icon name="globe" />
                        {web}
                    </a>
                </div>
            </div>
            <div className="text-muted mt-16 max-w-[680px] space-y-2 delay-300" data-reveal>
                <p>{how}</p>
            </div>
        </>
    );
}
