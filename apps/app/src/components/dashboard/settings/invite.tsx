import Share01Icon from "@hugeicons/core-free-icons/Share01Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import type { ReferralOverview } from "@outlayr/backend/confect/referrals.spec";
import { api } from "@outlayr/backend/convex/_generated/api";
import {
    normalizeReferralCode,
    REFERRAL_DAYS_TO_EARN,
    REFERRAL_YEARLY_CAP,
    referralLink,
    referralsEarnOnPayment,
} from "@outlayr/money/contract";
import { earnedThisYear, monthsEarned, rewardsToAnnounce } from "@outlayr/money/referrals";
import { useWhen } from "@outlayr/shared/lifecycle";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Avatar } from "panelui-web/avatar";
import { Button } from "panelui-web/button";
import { Dialog } from "panelui-web/dialog";
import { Table } from "panelui-web/table";
import { useToast } from "panelui-web/toast";
import { useId, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";
import { Skeleton } from "skullet/react";

import { Empty } from "@/components/dashboard/home/empty";
import { DialogContent } from "@/components/ui/dialog-content";
import { LoadError, StaleLine, useKeptFailure } from "@/components/ui/load-error";
import { TextField } from "@/components/ui/text-field";
import { referralsQuery } from "@/lib/account-state";
import { convexClient } from "@/lib/convex";
import { redeemInvite } from "@/lib/referrals";
import type { Refusal } from "@/lib/referrals";
import { settleJob } from "@/lib/settle";

import { Row, SectionHead, SettingsCard, Tray } from "./parts";
import { Stat } from "./usage";

type Friend = ReferralOverview["friends"][number];

const SEEN_KEY = "outlayr-referral-reward-seen";

const readSeen = () => {
    try {
        return Number(localStorage.getItem(SEEN_KEY) ?? 0);
    } catch {
        return 0;
    }
};

const writeSeen = (seenAt: number) => {
    try {
        localStorage.setItem(SEEN_KEY, String(seenAt));
    } catch {
        // Blocked storage only means the note can show again next visit.
    }
};

function useShareInvite(code: string | null) {
    const copy = useIntlayer("dashboard-invite");
    const toast = useToast();
    const { locale } = useLocale();
    return async () => {
        if (code === null) {
            return;
        }
        const link = `https://${referralLink(code, locale)}`;
        const text = copy.shareMessage({ code, link }).value;
        if (navigator.canShare?.({ text })) {
            await navigator.share({ text }).catch(() => undefined);
            return;
        }
        try {
            await navigator.clipboard.writeText(text);
            toast.add({ title: copy.copied.value });
        } catch {
            toast.add({ title: copy.copyFailed.value, type: "destructive" });
        }
    };
}

function CopyRow({ label, mono }: { label: ReactNode; mono: string }) {
    const copy = useIntlayer("dashboard-invite");
    const toast = useToast();
    const write = async () => {
        try {
            await navigator.clipboard.writeText(mono);
            toast.add({ title: copy.copied.value });
        } catch {
            toast.add({ title: copy.copyFailed.value, type: "destructive" });
        }
    };
    return (
        <Row label={label}>
            <span className="flex min-w-0 items-center gap-2 max-sm:w-full">
                <span className="text-app-ink text-app-label font-app-mono min-w-0 flex-1 truncate select-all">
                    {mono}
                </span>
                <Button className="shrink-0" onClick={write} size="sm" variant="ghost">
                    {copy.copy}
                </Button>
            </span>
        </Row>
    );
}

function ClaimBody({
    code,
    name,
    onClose,
    onRefused,
}: {
    code: string;
    name: string | null;
    onClose: () => void;
    onRefused: (reason: Refusal) => void;
}) {
    const copy = useIntlayer("dashboard-invite");
    const toast = useToast();
    const [busy, setBusy] = useState(false);
    const [paid] = useState(() => referralsEarnOnPayment(Date.now()));
    let shared = paid ? copy.claim.sharedFriendPaid : copy.claim.sharedFriend({ days: REFERRAL_DAYS_TO_EARN });
    if (name) {
        shared = paid ? copy.claim.sharedPaid({ name }) : copy.claim.shared({ days: REFERRAL_DAYS_TO_EARN, name });
    }
    const claim = async () => {
        setBusy(true);
        const status = await redeemInvite(code);
        setBusy(false);
        if (status === "claimed") {
            toast.add({ title: copy.claim.claimed.value });
            onClose();
            return;
        }
        onRefused(status);
    };
    return (
        <>
            <Dialog.Header>
                <Dialog.Title>{name ? copy.claim.title({ name }) : copy.claim.titleFriend}</Dialog.Title>
                <Dialog.Description>{copy.claim.startsNow}</Dialog.Description>
            </Dialog.Header>
            <Dialog.Body>
                <p className="text-app-muted text-app-body">{shared}</p>
            </Dialog.Body>
            <Dialog.Footer>
                <Dialog.Close render={<Button variant="secondary" />}>{copy.claim.notNow}</Dialog.Close>
                <Button aria-busy={busy} disabled={busy} onClick={claim}>
                    {busy ? copy.claim.claiming : copy.claim.confirm}
                </Button>
            </Dialog.Footer>
        </>
    );
}

function ClaimDialog({
    claim,
    onClose,
    onRefused,
    open,
}: {
    claim: { code: string; name: string | null } | null;
    onClose: () => void;
    onRefused: (reason: Refusal) => void;
    open: boolean;
}) {
    return (
        <Dialog onOpenChange={(next) => next || onClose()} open={open}>
            <DialogContent>
                {claim ? (
                    <ClaimBody code={claim.code} name={claim.name} onClose={onClose} onRefused={onRefused} />
                ) : null}
            </DialogContent>
        </Dialog>
    );
}

function EnterCode() {
    const copy = useIntlayer("dashboard-invite");
    const formId = useId();
    const [typed, setTyped] = useState("");
    const [problem, setProblem] = useState<ReactNode>(null);
    const [busy, setBusy] = useState(false);
    const [claim, setClaim] = useState<{ code: string; name: string | null } | null>(null);
    const [claiming, setClaiming] = useState(false);
    const submit = async (event: FormEvent) => {
        event.preventDefault();
        const code = normalizeReferralCode(typed);
        if (code === null) {
            setProblem(copy.wrongCode);
            return;
        }
        setBusy(true);
        setProblem(null);
        await settleJob(
            async () => {
                const inviter = await convexClient().query(api.referrals.inviter, { code });
                if (inviter === null) {
                    setProblem(copy.refusal.invalid);
                    return;
                }
                setClaim({ code, name: inviter.name });
                setClaiming(true);
            },
            {
                done: () => setBusy(false),
                failed: () => setProblem(copy.refusal.offline),
            }
        );
    };
    return (
        <SettingsCard title={copy.enter}>
            <form className="flex items-start gap-2 p-4" id={formId} onSubmit={submit}>
                <div className="min-w-0 flex-1">
                    <TextField
                        autoCapitalize="characters"
                        autoComplete="off"
                        className="font-app-mono"
                        error={problem}
                        label={copy.codeLabel}
                        onChange={(event) => {
                            setTyped(event.target.value);
                            setProblem(null);
                        }}
                        placeholder={copy.codePlaceholder.value}
                        spellCheck={false}
                        value={typed}
                    />
                </div>
                <Button aria-busy={busy} className="mt-8" disabled={busy} size="sm" type="submit" variant="outline">
                    {busy ? copy.checking : copy.apply}
                </Button>
            </form>
            <ClaimDialog
                claim={claim}
                onClose={() => {
                    setClaiming(false);
                    setTyped("");
                }}
                onRefused={(reason) => {
                    setClaiming(false);
                    setProblem(copy.refusal[reason]);
                }}
                open={claiming}
            />
        </SettingsCard>
    );
}

function FriendsCard({
    friends,
    loading,
    now,
    onShare,
}: {
    friends: readonly Friend[];
    loading: boolean;
    now: number;
    onShare: () => void;
}) {
    const copy = useIntlayer("dashboard-invite");
    const { locale } = useLocale();
    const thisYear = new Date(now).getFullYear();
    const rewardDate = (at: number) =>
        new Date(at).toLocaleDateString(locale, {
            day: "numeric",
            month: "short",
            year: new Date(at).getFullYear() === thisYear ? undefined : "numeric",
        });
    const paid = referralsEarnOnPayment(now);
    const progressOf = (friend: Friend) => {
        if (friend.rewardedAt !== null) {
            const date = rewardDate(friend.rewardedAt);
            return referralsEarnOnPayment(friend.rewardedAt)
                ? copy.bought({ date })
                : copy.done({ date, days: Math.max(friend.daysLogged, REFERRAL_DAYS_TO_EARN) });
        }
        if (!paid) {
            return copy.logged({ days: friend.daysLogged, total: REFERRAL_DAYS_TO_EARN });
        }
        return friend.status === "counting" ? copy.waiting : null;
    };
    const ordered = friends.toSorted((a, b) => (b.rewardedAt ?? 0) - (a.rewardedAt ?? 0));
    const count = friends.length;
    return (
        <SettingsCard
            action={
                count ? (
                    <span className="text-app-muted text-app-caption font-app-mono tabular-nums">
                        {copy.joinedCount({ count })}
                    </span>
                ) : null
            }
            title={copy.friends}
        >
            {count === 0 ? (
                <Skeleton loading={loading}>
                    <Empty
                        action={
                            <Button onClick={onShare} variant="outline">
                                <HugeiconsIcon icon={Share01Icon} size={16} />
                                {copy.share}
                            </Button>
                        }
                        body={paid ? copy.emptyBodyPaid : copy.emptyBody({ days: REFERRAL_DAYS_TO_EARN })}
                        columns={[{ bar: "w-32", lead: true }, { bar: "w-40" }, { align: "end", bar: "w-16" }]}
                        head={[copy.name, copy.progress, ""]}
                        kind="list"
                        title={copy.emptyTitle}
                    />
                </Skeleton>
            ) : (
                <Table aria-label={copy.friends.value} data-rows-enter framed maxHeight="none">
                    <Table.Header className="in-data-[sticky]:bg-card">
                        <Table.Row>
                            <Table.Head>{copy.name}</Table.Head>
                            <Table.Head>{copy.progress}</Table.Head>
                            <Table.Head />
                        </Table.Row>
                    </Table.Header>
                    <Table.Body>
                        {ordered.map((friend, index) => {
                            const name = friend.name ?? copy.unnamed.value;
                            let filled = 100;
                            if (friend.rewardedAt === null) {
                                filled = paid ? 0 : Math.min(100, (friend.daysLogged / REFERRAL_DAYS_TO_EARN) * 100);
                            }
                            return (
                                <Table.Row key={friend.id}>
                                    <Table.Cell>
                                        <span className="flex items-center gap-2.5 font-medium">
                                            <Avatar name={name} size="xs" />
                                            <span className="max-w-30 truncate">{name}</span>
                                        </span>
                                    </Table.Cell>
                                    <Table.Cell className="text-app-muted">
                                        <span className="flex items-center gap-3">
                                            <span className="bg-app-fill h-1 w-24 overflow-hidden rounded-full max-sm:hidden">
                                                <span
                                                    className="app-segment-in bg-app-tint block h-full rounded-full"
                                                    style={{ "--i": index, width: `${filled}%` }}
                                                />
                                            </span>
                                            <span className="text-app-label">{progressOf(friend)}</span>
                                        </span>
                                    </Table.Cell>
                                    <Table.Cell align="end">
                                        <span
                                            className={
                                                friend.status === "rewarded"
                                                    ? "dash-figure text-app-ink text-app-label"
                                                    : "text-app-muted text-app-label"
                                            }
                                        >
                                            {copy.status[friend.status]}
                                        </span>
                                    </Table.Cell>
                                </Table.Row>
                            );
                        })}
                    </Table.Body>
                </Table>
            )}
        </SettingsCard>
    );
}

function LandedLine({ label, value }: { label: ReactNode; value: ReactNode }) {
    return (
        <div className="border-app-rule text-app-body flex items-center justify-between gap-4 border-t py-3">
            <span className="text-app-muted">{label}</span>
            <span className="dash-figure font-medium">{value}</span>
        </div>
    );
}

function RewardLanded({ onShare, overview }: { onShare: () => void; overview: ReferralOverview }) {
    const copy = useIntlayer("dashboard-invite");
    const { unnamed } = copy;
    const { usage } = useIntlayer("dashboard-settings");
    const { locale } = useLocale();
    const [seenAt, setSeenAt] = useState(readSeen);
    const [now] = useState(() => Date.now());
    const fresh = rewardsToAnnounce(overview.friends, seenAt, now);
    const latest = Math.max(0, ...fresh.map((friend) => friend.rewardedAt ?? 0));
    const [shown, setShown] = useState<{ at: number; friends: readonly Friend[] }>({ at: 0, friends: [] });
    if (latest > shown.at) {
        setShown({ at: latest, friends: fresh });
    }
    const dismiss = () => {
        writeSeen(shown.at);
        setSeenAt(shown.at);
    };
    const count = shown.friends.length;
    const [first] = shown.friends;
    const name = first?.name ?? unnamed.value;
    const paid = shown.friends.every((friend) => referralsEarnOnPayment(friend.rewardedAt ?? now));
    let who = paid ? copy.landed.whoManyPaid({ count }) : copy.landed.whoMany({ count, days: REFERRAL_DAYS_TO_EARN });
    if (count === 1) {
        who = paid ? copy.landed.whoPaid({ name }) : copy.landed.who({ days: REFERRAL_DAYS_TO_EARN, name });
    }
    const until = overview.promoEndsAt;
    const banked = overview.bankedMonths > 0 || until === null;
    return (
        <Dialog onOpenChange={(open) => open || dismiss()} open={shown.at > seenAt}>
            <DialogContent>
                <Dialog.Header>
                    <Dialog.Title>{who}</Dialog.Title>
                    <Dialog.Description>
                        {count === 1 ? copy.landed.earnedOne : copy.landed.earnedMany({ count })}
                    </Dialog.Description>
                </Dialog.Header>
                <Dialog.Body>
                    <LandedLine
                        label={banked ? copy.landed.starts : copy.landed.until}
                        value={
                            banked || until === null
                                ? copy.landed.after
                                : new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(until)
                        }
                    />
                    <LandedLine
                        label={copy.landed.fromFriends}
                        value={
                            <>
                                {earnedThisYear(overview.friends, now)}{" "}
                                {usage.ofCapacity({ count: REFERRAL_YEARLY_CAP })}
                            </>
                        }
                    />
                </Dialog.Body>
                <Dialog.Footer>
                    <Dialog.Close render={<Button variant="secondary" />}>{copy.landed.done}</Dialog.Close>
                    <Button
                        onClick={() => {
                            dismiss();
                            onShare();
                        }}
                    >
                        {copy.landed.another}
                    </Button>
                </Dialog.Footer>
            </DialogContent>
        </Dialog>
    );
}

export function Invite() {
    const copy = useIntlayer("dashboard-invite");
    const { sections, usage } = useIntlayer("dashboard-settings");
    const { locale } = useLocale();
    const query = useQuery(referralsQuery);
    const overview = query.data ?? null;
    const { data: minted, mutate: mint } = useMutation({
        mutationFn: () => convexClient().mutation(api.referrals.ensureCode, {}),
        retry: 3,
    });
    const unminted = overview !== null && overview.code === null;
    useWhen(unminted, () => {
        mint();
    });
    const code = overview?.code ?? minted ?? null;
    const [now] = useState(() => Date.now());
    const share = useShareInvite(code);
    const friends = overview?.friends ?? [];
    const loading = overview === null;
    const failure = query.error ?? new Error("The invite did not load");
    const firstLoad = useKeptFailure(query.error, query.isPending);

    if (query.data === undefined && firstLoad.error) {
        return (
            <Tray>
                <SectionHead title={sections.invite} />
                <SettingsCard title={copy.friends}>
                    <LoadError
                        error={firstLoad.error}
                        kind="dock"
                        onRetry={() => query.refetch()}
                        retrying={firstLoad.retrying}
                        title={copy.loadFailed}
                        works={copy.works}
                    />
                </SettingsCard>
            </Tray>
        );
    }

    const earned = earnedThisYear(friends, now);
    const logging = friends.filter((friend) => friend.status === "counting").length;
    const shownCode = code ?? "········";
    return (
        <>
            <Tray>
                <SectionHead
                    action={
                        <Button disabled={code === null} onClick={share}>
                            <HugeiconsIcon icon={Share01Icon} size={16} />
                            {copy.share}
                        </Button>
                    }
                    title={sections.invite}
                />
                {query.isError ? (
                    <StaleLine
                        at={query.dataUpdatedAt}
                        error={failure}
                        onRetry={() => query.refetch()}
                        retrying={query.isFetching}
                        works={copy.works}
                    />
                ) : null}
                <Skeleton loading={loading}>
                    <div className="rounded-app-2xl border-app-rule bg-app-rule [&>*]:bg-app-group grid grid-cols-2 gap-px overflow-hidden border lg:grid-cols-4 [&>*]:p-5">
                        <Stat label={copy.monthsEarned} note={usage.thisYear} value={earned} />
                        <Stat label={copy.lifetime} note={null} value={monthsEarned(friends)} />
                        <Stat
                            label={copy.yearlyLimit}
                            note={
                                <span className="bg-app-fill mt-1.5 block h-1 overflow-hidden rounded-full">
                                    <span
                                        className="app-segment-in bg-app-ink block h-full rounded-full"
                                        style={{ width: `${Math.min(100, (earned / REFERRAL_YEARLY_CAP) * 100)}%` }}
                                    />
                                </span>
                            }
                            unit={usage.ofCapacity({ count: REFERRAL_YEARLY_CAP })}
                            value={earned}
                        />
                        <Stat
                            label={copy.friends}
                            note={friends.length === 0 ? copy.noneYet : copy.stillLogging({ count: logging })}
                            value={friends.length}
                        />
                    </div>
                </Skeleton>
                <SettingsCard
                    footer={
                        <span className="text-app-muted text-app-label">
                            {referralsEarnOnPayment(now)
                                ? copy.footnotePaid({ cap: REFERRAL_YEARLY_CAP })
                                : copy.footnote({ cap: REFERRAL_YEARLY_CAP, days: REFERRAL_DAYS_TO_EARN })}
                        </span>
                    }
                    title={copy.yourInvite}
                >
                    <Skeleton loading={code === null}>
                        <CopyRow label={copy.yourLink} mono={`https://${referralLink(shownCode, locale)}`} />
                        <CopyRow label={copy.yourCode} mono={shownCode} />
                    </Skeleton>
                </SettingsCard>
                <FriendsCard friends={friends} loading={loading} now={now} onShare={share} />
                {overview?.canRedeem ? <EnterCode /> : null}
            </Tray>
            {overview ? <RewardLanded onShare={share} overview={overview} /> : null}
        </>
    );
}
