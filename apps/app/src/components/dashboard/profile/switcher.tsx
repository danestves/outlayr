import PlusSignIcon from "@hugeicons/core-free-icons/PlusSignIcon";
import Settings02Icon from "@hugeicons/core-free-icons/Settings02Icon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import UnfoldMoreIcon from "@hugeicons/core-free-icons/UnfoldMoreIcon";
import UserAdd01Icon from "@hugeicons/core-free-icons/UserAdd01Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { useQuery } from "@tanstack/react-query";
import { useMatch, useNavigate } from "@tanstack/react-router";
import { Menu } from "panelui-web/menu";
import { useToast } from "panelui-web/toast";
import { useState } from "react";
import { useIntlayer } from "react-intlayer";

import { LogoMark } from "@/components/logo-mark";
import { MenuContent } from "@/components/ui/menu-content";
import { useSidebar } from "@/components/ui/sidebar";
import { useFreePlan } from "@/lib/account-state";
import { openPaywall } from "@/lib/paywall-trigger";
import { activeProfileOf, profileLook, profilesOf, profilesQuery } from "@/lib/profile-registry";
import type { LedgerProfile, ProfileLook } from "@/lib/profile-registry";
import { joinedLook, joinedProfileOf, useJoinedProfiles, useProfileSharingEnabled } from "@/lib/profile-sharing";
import type { JoinedProfile } from "@/lib/profile-sharing";
import { switchToProfile } from "@/lib/profile-switch";
import { cn } from "@/lib/utils";

import { ProfileEditor } from "./editor";
import { PERSONAL_LOOK, ProfileTile } from "./tile";

const lookOf = (active: LedgerProfile | null, joined: JoinedProfile | null): ProfileLook => {
    if (active !== null) {
        return profileLook(active);
    }
    if (joined !== null) {
        return joinedLook(joined);
    }
    return PERSONAL_LOOK;
};

export function ProfileSwitcher() {
    const copy = useIntlayer("profiles");
    const shareCopy = useIntlayer("profile-sharing");
    const loaded = useMatch({ from: "/_account/_app", select: (match) => match.loaderData, shouldThrow: false });
    const registry = useQuery(profilesQuery);
    const free = useFreePlan();
    const navigate = useNavigate();
    const toast = useToast();
    const { collapsed } = useSidebar();
    const joinedProfiles = useJoinedProfiles();
    const sharing = useProfileSharingEnabled();
    const [creating, setCreating] = useState(false);
    // Derived after the last hook: a value built across a hook call gets no cache slot.
    const profileId = loaded?.profileId ?? null;
    const profiles = profilesOf(registry.data);
    const active = activeProfileOf(profiles, profileId);
    const joined = joinedProfileOf(joinedProfiles, profileId);
    const name = active?.name ?? joined?.look.name ?? copy.personal.value;
    const look = lookOf(active, joined);

    const switchTo = async (next: string | null) => {
        if (next === profileId) {
            return;
        }
        // Shared profiles ride on their owner's plan; an own profile is Pro only.
        if (next !== null && profiles.some((profile) => profile.id === next) && free) {
            openPaywall("profiles");
            return;
        }
        try {
            await switchToProfile(next);
        } catch {
            toast.add({ title: copy.switchFailed.value, type: "destructive" });
        }
    };

    const newProfile = () => {
        if (free) {
            openPaywall("profiles");
            return;
        }
        setCreating(true);
    };

    return (
        <>
            <Menu>
                <Menu.Trigger
                    aria-label={`${copy.a11ySwitch.value}: ${name}`}
                    className={cn(
                        "app-brand group/brand hover:bg-foreground/[0.05] data-[popup-open]:bg-foreground/[0.05] focus-visible:ring-ring flex h-9 min-w-0 flex-1 items-center gap-2 rounded-[10px] px-1.5 text-start outline-none focus-visible:ring-2 focus-visible:ring-inset",
                        collapsed && "relative size-9 flex-none justify-center gap-0 px-0"
                    )}
                >
                    <LogoMark className="text-app-tint size-[22px] shrink-0" />
                    {/* Folded, the space a person is in still shows, pinned to the mark. */}
                    {collapsed && (active !== null || joined !== null) ? (
                        <span className="ring-background absolute end-0.5 bottom-0.5 rounded-[5px] ring-2">
                            <ProfileTile look={look} size="xs" />
                        </span>
                    ) : null}
                    {collapsed ? null : (
                        <>
                            <span aria-hidden="true" className="bg-app-rule h-4 w-px shrink-0 rotate-[18deg]" />
                            <ProfileTile look={look} size="sm" />
                            <span className="min-w-0 flex-1 truncate text-sm font-semibold tracking-[-0.01em]">
                                {name}
                            </span>
                            <HugeiconsIcon
                                className="app-brand-chevron text-muted-foreground shrink-0"
                                icon={UnfoldMoreIcon}
                                size={16}
                                strokeWidth={1.75}
                            />
                        </>
                    )}
                </Menu.Trigger>
                <MenuContent align="start" className="w-64" side="right" sideOffset={6}>
                    <Menu.Group>
                        <Menu.GroupLabel>{copy.title}</Menu.GroupLabel>
                        <Menu.Item onClick={() => switchTo(null).catch(() => undefined)}>
                            <ProfileTile look={PERSONAL_LOOK} size="sm" />
                            <span className="min-w-0 flex-1 truncate">{copy.personal}</span>
                            {profileId === null ? <HugeiconsIcon icon={Tick02Icon} size={15} /> : null}
                        </Menu.Item>
                        {profiles.map((profile) => (
                            <Menu.Item key={profile.id} onClick={() => switchTo(profile.id).catch(() => undefined)}>
                                <ProfileTile look={profileLook(profile)} size="sm" />
                                <span className="min-w-0 flex-1 truncate">{profile.name}</span>
                                {profile.id === profileId ? <HugeiconsIcon icon={Tick02Icon} size={15} /> : null}
                            </Menu.Item>
                        ))}
                    </Menu.Group>
                    {joinedProfiles.length > 0 ? (
                        <>
                            <Menu.Separator />
                            <Menu.Group>
                                <Menu.GroupLabel>{shareCopy.sharedWithYou}</Menu.GroupLabel>
                                {joinedProfiles.map((profile) => (
                                    <Menu.Item
                                        key={profile.profileId}
                                        onClick={() => switchTo(profile.profileId).catch(() => undefined)}
                                    >
                                        <ProfileTile look={joinedLook(profile)} size="sm" />
                                        <span className="flex min-w-0 flex-1 flex-col">
                                            <span className="truncate">{profile.look.name}</span>
                                            {profile.ownerName === null ? null : (
                                                <span className="text-muted-foreground truncate text-xs">
                                                    {shareCopy.ownerOf({ name: profile.ownerName })}
                                                </span>
                                            )}
                                        </span>
                                        {profile.profileId === profileId ? (
                                            <HugeiconsIcon icon={Tick02Icon} size={15} />
                                        ) : null}
                                    </Menu.Item>
                                ))}
                            </Menu.Group>
                        </>
                    ) : null}
                    <Menu.Separator />
                    <Menu.Item onClick={newProfile}>
                        <HugeiconsIcon icon={PlusSignIcon} strokeWidth={2} />
                        {copy.newProfile}
                    </Menu.Item>
                    {sharing && active ? (
                        <Menu.Item onClick={() => navigate({ to: "/settings/profile" }).catch(() => undefined)}>
                            <HugeiconsIcon icon={UserAdd01Icon} strokeWidth={2} />
                            {shareCopy.inviteTo({ name: active.name })}
                        </Menu.Item>
                    ) : null}
                    <Menu.Item onClick={() => navigate({ to: "/settings/profile" }).catch(() => undefined)}>
                        <HugeiconsIcon icon={Settings02Icon} strokeWidth={2} />
                        {copy.profileSettings}
                    </Menu.Item>
                </MenuContent>
            </Menu>
            {creating ? (
                <ProfileEditor
                    key="new"
                    onClose={() => setCreating(false)}
                    onCreated={(id) => switchTo(id).catch(() => undefined)}
                    open
                    profiles={profiles}
                    target={null}
                />
            ) : null}
        </>
    );
}
