import Link01Icon from "@hugeicons/core-free-icons/Link01Icon";
import Share03Icon from "@hugeicons/core-free-icons/Share03Icon";
import UserMultipleIcon from "@hugeicons/core-free-icons/UserMultipleIcon";
import { HugeiconsIcon } from "@hugeicons/react";

import { AppScreen } from "@/components/app-ui/canvas";
import { useIntlayer } from "@/lib/intlayer";

import { AppSheet, Avatar, Header, Mono, ScreenStage } from "./kit";
import type { ScreenProps } from "./kit";

const MEMBERS = [
    { color: "#4187BA", initials: "DA", name: "Daniel", role: "owner" },
    { color: "#9742B9", initials: "AN", name: "Ana", role: "member" },
    { color: "#007B45", initials: "LU", name: "Luis", role: "member" },
] as const;

export function ProfilesScreen({ locale, theme }: ScreenProps) {
    const copy = useIntlayer("landing-feature-screens");

    return (
        <AppScreen fit label={copy.profiles.description} locale={locale} theme={theme}>
            <ScreenStage>
                <Header back title={copy.profiles.title} />
                <div className="ld-fy-body" style={{ top: 112 }}>
                    <div className="ld-fy-rise" style={{ animationDelay: "0.1s" }}>
                        <div className="ld-fy-linkrow">
                            <HugeiconsIcon
                                className="ld-fy-linkrow__icon"
                                icon={Link01Icon}
                                size={16}
                                strokeWidth={1.8}
                            />
                            <span className="ld-fy-linkrow__link">{copy.profiles.link}</span>
                            <span className="ld-fy-linkrow__copy">{copy.profiles.copy}</span>
                        </div>
                        <div className="ld-fy-primary">{copy.profiles.shareLink}</div>
                    </div>

                    <div className="ld-fy-section-row ld-fy-rise" style={{ animationDelay: "0.35s" }}>
                        <span className="ld-fy-section-row__title">{copy.profiles.members}</span>
                        <Mono>{copy.profiles.memberCount}</Mono>
                    </div>

                    <div className="ld-fy-members">
                        {MEMBERS.map((member, index) => (
                            <div
                                className="ld-fy-member ld-fy-rise"
                                key={member.name}
                                style={{ animationDelay: `${0.45 + index * 0.12}s` }}
                            >
                                <Avatar color={member.color} label={member.initials} />
                                <span className="ld-fy-member__name">
                                    {member.name}
                                    <span className="ld-fy-member__note">{copy.profiles[member.role]}</span>
                                </span>
                            </div>
                        ))}
                    </div>

                    <div className="ld-fy-hint ld-fy-rise" style={{ animationDelay: "0.8s" }}>
                        {copy.profiles.hint}
                    </div>
                </div>

                <AppSheet delay="1.7s" title={copy.profiles.shareTitle} top={452}>
                    <div className="ld-fy-share-head">
                        <span className="ld-fy-share-head__tile">
                            <HugeiconsIcon icon={UserMultipleIcon} size={22} strokeWidth={1.9} />
                        </span>
                        <span className="ld-fy-share-head__text">
                            {copy.profiles.title}
                            <span className="ld-fy-share-head__note">{copy.profiles.peopleCount}</span>
                        </span>
                    </div>
                    <div className="ld-fy-share-link">{copy.profiles.link}</div>
                    <div className="ld-fy-share-actions">
                        <div className="ld-fy-share-action">
                            <span className="ld-fy-share-action__icon">
                                <HugeiconsIcon icon={Link01Icon} size={19} strokeWidth={1.9} />
                            </span>
                            {copy.profiles.copyLink}
                        </div>
                        <div className="ld-fy-share-action">
                            <span className="ld-fy-share-action__icon">
                                <HugeiconsIcon icon={Share03Icon} size={19} strokeWidth={1.9} />
                            </span>
                            {copy.profiles.share}
                        </div>
                    </div>
                    <div className="ld-fy-sheet-note">{copy.profiles.note}</div>
                </AppSheet>
            </ScreenStage>
        </AppScreen>
    );
}
