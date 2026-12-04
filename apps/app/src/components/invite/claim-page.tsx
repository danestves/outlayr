import ArrowUpRight01Icon from "@hugeicons/core-free-icons/ArrowUpRight01Icon";
import Copy01Icon from "@hugeicons/core-free-icons/Copy01Icon";
import GiftIcon from "@hugeicons/core-free-icons/GiftIcon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { formatReferralCode } from "@outlayr/money/contract";
import { useTimers } from "@outlayr/shared/lifecycle";
import { APP_STORE_URL, PLAY_STORE_URL } from "@outlayr/shared/urls";
import { Link } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { AuthHead, AuthSplit, HeaderWho, TintAvatar } from "@/components/account/auth";
import { LookTile } from "@/components/ledger/tiles";
import { FormError } from "@/components/ui/form-error";
import { authClient } from "@/lib/auth-client";
import { redeemInvite } from "@/lib/referrals";
import type { Refusal } from "@/lib/referrals";

const COPIED_MS = 2000;
const FRIEND_AVATAR_SIZE = 32;
const INVALID_LOOK = { color: null, emoji: null, icon: "Gift", imageKey: null } as const;

interface InviteClaimProps {
    code: string | null;
    name: string | null;
    signedIn: boolean;
    valid: boolean;
}

const loginSearch = (code: string | null) => (code === null ? {} : { redirect: `/i/${code.toLowerCase()}` });

function HeaderAction({ code, signedIn }: { code: string | null; signedIn: boolean }) {
    const copy = useIntlayer("invite-claim");
    const email = authClient.useSession().data?.user.email;
    if (!signedIn) {
        return (
            <Button render={<Link search={loginSearch(code)} to="/login" />} size="sm" variant="outline">
                {copy.signIn}
            </Button>
        );
    }
    if (!email) {
        return null;
    }
    return (
        <HeaderWho email={email}>
            {copy.signedInAs({ email: <span className="text-foreground font-medium">{email}</span> })}
        </HeaderWho>
    );
}

function StoreLinks() {
    const copy = useIntlayer("invite-claim");
    return (
        <p className="text-muted-foreground text-app-label ml-auto flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{copy.phone}</span>
            <a
                className="inline-flex items-center gap-1 underline underline-offset-2"
                href={APP_STORE_URL}
                rel="noreferrer"
                target="_blank"
            >
                {copy.appStore}
                <HugeiconsIcon icon={ArrowUpRight01Icon} size={12} strokeWidth={2} />
            </a>
            <a
                className="inline-flex items-center gap-1 underline underline-offset-2"
                href={PLAY_STORE_URL}
                rel="noreferrer"
                target="_blank"
            >
                {copy.googlePlay}
                <HugeiconsIcon icon={ArrowUpRight01Icon} size={12} strokeWidth={2} />
            </a>
        </p>
    );
}

function InvalidInvite({ code, signedIn }: { code: string | null; signedIn: boolean }) {
    const copy = useIntlayer("invite-claim");
    const invite = useIntlayer("dashboard-invite");
    return (
        <AuthSplit actions={<HeaderAction code={code} signedIn={signedIn} />}>
            <div className="flex flex-col items-start">
                <span className="opacity-55">
                    <LookTile look={INVALID_LOOK} size="2xl" />
                </span>
                <h1 className="text-app-hero sm:text-app-hero-lg pt-5 font-semibold tracking-tight">
                    {copy.invalidTitle}
                </h1>
                <p className="text-muted-foreground text-app-body pt-2">{invite.refusal.invalid}</p>
                <Button className="mt-6 w-full" render={<Link to="/" />} size="lg" variant="outline">
                    {copy.goHome}
                </Button>
            </div>
        </AuthSplit>
    );
}

function CopyCode({ code }: { code: string }) {
    const invite = useIntlayer("dashboard-invite");
    const [copied, setCopied] = useState(false);
    const timers = useTimers();
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(code);
            setCopied(true);
            timers.after(COPIED_MS, () => setCopied(false));
        } catch {
            setCopied(false);
        }
    };
    return (
        <div className="border-app-rule mt-6 flex items-center gap-3 border-t pt-6">
            <div className="min-w-0 flex-1">
                <p className="text-muted-foreground text-app-caption">{invite.codeLabel}</p>
                <p className="dash-figure text-app-title tracking-[0.18em] select-all">{formatReferralCode(code)}</p>
            </div>
            <Button aria-live="polite" onClick={copy} size="sm" variant="outline">
                <HugeiconsIcon icon={copied ? Tick02Icon : Copy01Icon} size={16} />
                {copied ? invite.copied : invite.copy}
            </Button>
        </div>
    );
}

function ClaimAction({
    claimed,
    code,
    onClaimed,
    signedIn,
}: {
    claimed: boolean;
    code: string;
    onClaimed: () => void;
    signedIn: boolean;
}) {
    const copy = useIntlayer("invite-claim");
    const invite = useIntlayer("dashboard-invite");
    const [busy, setBusy] = useState(false);
    const [refusal, setRefusal] = useState<Refusal | null>(null);
    const claim = async () => {
        setBusy(true);
        setRefusal(null);
        const status = await redeemInvite(code);
        setBusy(false);
        if (status === "claimed") {
            onClaimed();
            return;
        }
        setRefusal(status);
    };
    let action: ReactNode;
    if (claimed) {
        action = (
            <>
                <p className="text-app-tint text-app-body flex items-center justify-center gap-2 font-medium">
                    <HugeiconsIcon icon={Tick02Icon} size={16} />
                    {invite.claim.claimed}
                </p>
                <Button className="mt-4 w-full" render={<Link to="/" />} size="lg">
                    {copy.openDashboard}
                </Button>
            </>
        );
    } else if (signedIn) {
        action = (
            <Button aria-busy={busy} className="w-full" disabled={busy} onClick={claim} size="lg">
                <HugeiconsIcon icon={GiftIcon} size={18} />
                {busy ? invite.claim.claiming : copy.claim}
            </Button>
        );
    } else {
        action = (
            <Button className="w-full" render={<Link search={loginSearch(code)} to="/login" />} size="lg">
                {copy.signInToClaim}
            </Button>
        );
    }
    return (
        <div className="mt-7">
            {action}
            {refusal === null ? null : <FormError className="mt-3">{invite.refusal[refusal]}</FormError>}
        </div>
    );
}

function ValidInvite({ code, name, signedIn }: { code: string; name: string | null; signedIn: boolean }) {
    const copy = useIntlayer("invite-claim");
    const invite = useIntlayer("dashboard-invite");
    const [claimed, setClaimed] = useState(false);
    const title = name === null ? copy.titleFriend : invite.claim.title({ name });
    return (
        <AuthSplit
            actions={<HeaderAction code={code} signedIn={signedIn} />}
            footer={<StoreLinks />}
            step={claimed ? "claimed" : "claim"}
        >
            <div className="ph-no-capture">
                <div className="flex items-center gap-3">
                    {name === null ? (
                        <span className="bg-app-tint/12 text-app-tint flex size-8 shrink-0 items-center justify-center rounded-full">
                            <HugeiconsIcon icon={GiftIcon} size={16} strokeWidth={1.8} />
                        </span>
                    ) : (
                        <TintAvatar name={name} size={FRIEND_AVATAR_SIZE} />
                    )}
                    <p className="text-muted-foreground text-app-label">
                        {name === null ? copy.fromFriend : copy.from({ name })}
                    </p>
                </div>
                <div className="mt-5">
                    <AuthHead body={copy.body} title={title} />
                </div>
                <ClaimAction claimed={claimed} code={code} onClaimed={() => setClaimed(true)} signedIn={signedIn} />
                <p className="text-muted-foreground text-app-caption mt-3">{copy.finePrint}</p>
                <CopyCode code={code} />
            </div>
        </AuthSplit>
    );
}

export function InviteClaim({ code, name, signedIn, valid }: InviteClaimProps) {
    if (!valid || code === null) {
        return <InvalidInvite code={code} signedIn={signedIn} />;
    }
    return <ValidInvite code={code} name={name} signedIn={signedIn} />;
}
