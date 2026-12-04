import AppleIcon from "@hugeicons/core-free-icons/AppleIcon";
import ComputerIcon from "@hugeicons/core-free-icons/ComputerIcon";
import GoogleIcon from "@hugeicons/core-free-icons/GoogleIcon";
import SmartPhone01Icon from "@hugeicons/core-free-icons/SmartPhone01Icon";
import SquareLock02Icon from "@hugeicons/core-free-icons/SquareLock02Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import type { IconSvgElement } from "@hugeicons/react";
import { wall } from "@outlayr/money/ledger-zone";
import { LANGUAGES } from "@outlayr/shared/i18n";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Avatar } from "panelui-web/avatar";
import { Badge } from "panelui-web/badge";
import { Button } from "panelui-web/button";
import { Dialog } from "panelui-web/dialog";
import { useToast } from "panelui-web/toast";
import { useId, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";
import { Skeleton } from "skullet/react";

import { signOut } from "@/components/dashboard/shell/account-menu";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DialogContent } from "@/components/ui/dialog-content";
import { FormError } from "@/components/ui/form-error";
import { TextField as LabeledInput } from "@/components/ui/text-field";
import type { TextFieldProps } from "@/components/ui/text-field";
import { convexDeletionSteps, deletionProvider, runDeletion, storedDeletion } from "@/lib/account-deletion";
import { accountsQuery, limitsQuery, planQuery, sessionsQuery, useProfile } from "@/lib/account-state";
import { authClient } from "@/lib/auth-client";
import { convexClient } from "@/lib/convex";
import { sessionDevice } from "@/lib/session-device";

import { Row, SectionHead, SettingsCard, Tray } from "./parts";

const SAMPLE_SESSIONS = [{ id: "sample", updatedAt: 0, userAgent: null }];
const LINK_RETURN = "/settings/account";
const MIN_PASSWORD = 8;

type AuthResult = Promise<{ error: unknown }>;

async function succeed(call: AuthResult) {
    const { error } = await call;
    if (error) {
        throw new Error("Auth request refused");
    }
}

function useDateText() {
    const { locale } = useLocale();
    const { date } = LANGUAGES[locale];
    const { ledger } = useDashboard();
    return useMemo(() => {
        const format = new Intl.DateTimeFormat(date === "en-GB" ? "en-US" : date, {
            day: "numeric",
            month: "short",
            timeZone: "UTC",
            year: "numeric",
        });
        return (value: Date | string | number) => {
            const instant = new Date(value).getTime();
            return format.format(wall(instant, ledger.offsetAt(instant)));
        };
    }, [date, ledger]);
}

function TextField(props: TextFieldProps) {
    return <LabeledInput className="max-sm:text-base" {...props} />;
}

function FormBody({
    children,
    description,
    onSubmit,
    pending,
    submit,
    title,
}: {
    children: ReactNode;
    description?: ReactNode;
    onSubmit: (data: FormData) => Promise<void>;
    pending: ReactNode;
    submit: ReactNode;
    title: ReactNode;
}) {
    const { account } = useIntlayer("dashboard-settings");
    const { form: formCopy } = useIntlayer("dashboard-shell").loadError;
    const formId = useId();
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const handle = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setBusy(true);
        setFailed(false);
        try {
            await onSubmit(new FormData(event.currentTarget));
        } catch {
            setFailed(true);
        } finally {
            setBusy(false);
        }
    };
    let submitLabel = submit;
    if (busy) {
        submitLabel = pending;
    } else if (failed) {
        submitLabel = formCopy.tryAgain;
    }
    return (
        <>
            <Dialog.Header>
                <Dialog.Title>{title}</Dialog.Title>
                {description ? <Dialog.Description>{description}</Dialog.Description> : null}
            </Dialog.Header>
            <Dialog.Body>
                <form className="flex flex-col gap-3" id={formId} onSubmit={handle}>
                    {children}
                </form>
            </Dialog.Body>
            <Dialog.Footer>
                {failed ? (
                    <FormError>{formCopy.saveFailed}</FormError>
                ) : (
                    <Dialog.Close render={<Button variant="secondary" />}>{account.cancel}</Dialog.Close>
                )}
                <Button aria-busy={busy} disabled={busy} form={formId} type="submit">
                    {submitLabel}
                </Button>
            </Dialog.Footer>
        </>
    );
}

function FormShell({ children, onClose, open }: { children: ReactNode; onClose: () => void; open: boolean }) {
    return (
        <Dialog onOpenChange={(next) => next || onClose()} open={open}>
            <DialogContent>{children}</DialogContent>
        </Dialog>
    );
}

const text = (data: FormData, key: string) => String(data.get(key) ?? "").trim();

function NameBody({ name, onClose }: { name: string; onClose: () => void }) {
    const { account } = useIntlayer("dashboard-settings");
    return (
        <FormBody
            onSubmit={async (data) => {
                await succeed(authClient.updateUser({ name: text(data, "name") }));
                onClose();
            }}
            pending={account.saving}
            submit={account.save}
            title={account.nameTitle}
        >
            <TextField autoComplete="name" autoFocus defaultValue={name} label={account.name} name="name" required />
        </FormBody>
    );
}

function EmailBody({ onClose }: { onClose: () => void }) {
    const { account } = useIntlayer("dashboard-settings");
    const [newEmail, setNewEmail] = useState<string | null>(null);
    if (newEmail === null) {
        return (
            <FormBody
                onSubmit={async (data) => {
                    const address = text(data, "email");
                    await succeed(authClient.emailOtp.requestEmailChange({ newEmail: address }));
                    setNewEmail(address);
                }}
                pending={account.sending}
                submit={account.sendCode}
                title={account.emailTitle}
            >
                <TextField autoComplete="email" autoFocus label={account.newEmail} name="email" required type="email" />
            </FormBody>
        );
    }
    return (
        <FormBody
            description={account.codeSent}
            key={newEmail}
            onSubmit={async (data) => {
                await succeed(authClient.emailOtp.changeEmail({ newEmail, otp: text(data, "code") }));
                authClient.$store.notify("$sessionSignal");
                onClose();
            }}
            pending={account.confirming}
            submit={account.confirm}
            title={account.emailTitle}
        >
            <TextField
                autoComplete="one-time-code"
                autoFocus
                inputMode="numeric"
                label={account.code}
                name="code"
                required
            />
        </FormBody>
    );
}

function ChangePasswordBody({ onClose }: { onClose: () => void }) {
    const { account } = useIntlayer("dashboard-settings");
    return (
        <FormBody
            onSubmit={async (data) => {
                await succeed(
                    authClient.changePassword({
                        currentPassword: String(data.get("current")),
                        newPassword: String(data.get("next")),
                    })
                );
                onClose();
            }}
            pending={account.saving}
            submit={account.save}
            title={account.passwordTitle}
        >
            <TextField
                autoComplete="current-password"
                autoFocus
                label={account.currentPassword}
                name="current"
                required
                type="password"
            />
            <TextField
                autoComplete="new-password"
                label={account.newPassword}
                minLength={MIN_PASSWORD}
                name="next"
                required
                type="password"
            />
        </FormBody>
    );
}

function AddPasswordBody({ email }: { email: string }) {
    const { account } = useIntlayer("dashboard-settings");
    const [sent, setSent] = useState(false);
    if (!sent) {
        return (
            <FormBody
                description={account.addPasswordBody}
                onSubmit={async () => {
                    await succeed(authClient.emailOtp.requestPasswordReset({ email }));
                    setSent(true);
                }}
                pending={account.sending}
                submit={account.sendCode}
                title={account.addPasswordTitle}
            >
                <p className="text-app-body">{email}</p>
            </FormBody>
        );
    }
    return (
        <FormBody
            description={account.addPasswordBody}
            key="code"
            onSubmit={async (data) => {
                await succeed(
                    authClient.emailOtp.resetPassword({
                        email,
                        otp: text(data, "code"),
                        password: String(data.get("next")),
                    })
                );
                await signOut();
            }}
            pending={account.saving}
            submit={account.save}
            title={account.addPasswordTitle}
        >
            <TextField
                autoComplete="one-time-code"
                autoFocus
                inputMode="numeric"
                label={account.code}
                name="code"
                required
            />
            <TextField
                autoComplete="new-password"
                label={account.newPassword}
                minLength={MIN_PASSWORD}
                name="next"
                required
                type="password"
            />
        </FormBody>
    );
}

export function EmailDialog({ onClose, open }: { onClose: () => void; open: boolean }) {
    return (
        <FormShell onClose={onClose} open={open}>
            <EmailBody onClose={onClose} />
        </FormShell>
    );
}

type OpenDialog = "addPassword" | "email" | "name" | "password" | null;

export function Tile({ children }: { children: ReactNode }) {
    return (
        <span className="bg-app-fill text-app-muted rounded-app-sm flex size-8 shrink-0 items-center justify-center">
            {children}
        </span>
    );
}

function Profile({ onOpen }: { onOpen: (dialog: OpenDialog) => void }) {
    const { account } = useIntlayer("dashboard-settings");
    const user = useProfile();
    const { data: limits } = useQuery(limitsQuery);
    const dateText = useDateText();
    const plan = useQuery(planQuery);
    const tier = limits?.pro ? account.pro : account.free;
    const tierKnown = Boolean(limits) && !(limits?.pro && plan.isPending);
    const renews = plan.data?.expiresAtMs && plan.data.state === "renews" ? dateText(plan.data.expiresAtMs) : null;
    const named = user?.name.trim() ? user.name : null;
    const shownName = named ?? user?.email ?? account.addName.value;
    return (
        <SettingsCard title={account.profile}>
            <Skeleton loading={user === undefined}>
                <Row
                    label={named || <span className="text-app-muted">{account.addName}</span>}
                    leading={<Avatar name={shownName} size="sm" src={user?.image ?? undefined} />}
                >
                    <Button onClick={() => onOpen("name")} size="sm" variant="ghost">
                        {account.edit}
                    </Button>
                </Row>
                <Row label={account.email}>
                    <span className="ph-no-capture text-app-body min-w-0 break-all max-sm:w-full">{user?.email}</span>
                    {user?.emailVerified ? <Badge variant="outline">{account.verified}</Badge> : null}
                    <Button onClick={() => onOpen("email")} size="sm" variant="ghost">
                        {account.change}
                    </Button>
                </Row>
            </Skeleton>
            <Skeleton className="border-app-rule border-t" loading={!tierKnown}>
                <Row label={account.plan}>
                    <span className="text-app-body">{renews ? account.renews({ date: renews }) : tier}</span>
                    <Button render={<Link to="/settings/plan" />} size="sm" variant="ghost">
                        {account.manage}
                    </Button>
                </Row>
            </Skeleton>
        </SettingsCard>
    );
}

function ProviderRow({
    icon: Icon,
    label,
    linked,
    lastMethod,
    provider,
}: {
    icon: IconSvgElement;
    label: string;
    lastMethod: boolean;
    linked: { id: string; linkedAt: number } | undefined;
    provider: "apple" | "google";
}) {
    const { account } = useIntlayer("dashboard-settings");
    const client = useQueryClient();
    const toast = useToast();
    const dateText = useDateText();
    const [unlinking, setUnlinking] = useState(false);
    return (
        <Row
            hint={linked ? `${account.linkedOn.value} ${dateText(linked.linkedAt)}` : undefined}
            label={label}
            leading={
                <Tile>
                    <HugeiconsIcon icon={Icon} size={16} />
                </Tile>
            }
        >
            <span className="text-app-muted text-app-label">{linked ? account.linkedOn : account.notLinked}</span>
            {linked ? (
                <>
                    <Button disabled={lastMethod} onClick={() => setUnlinking(true)} size="sm" variant="ghost">
                        {account.unlink}
                    </Button>
                    <ConfirmDialog
                        action={account.unlink}
                        body={account.unlinkBody}
                        cancel={account.cancel}
                        onAction={async () => {
                            try {
                                await succeed(authClient.unlinkAccount({ accountId: linked.id }));
                                await client.invalidateQueries({ queryKey: accountsQuery.queryKey });
                            } catch {
                                toast.add({ title: account.failed.value, type: "destructive" });
                            }
                        }}
                        onOpenChange={setUnlinking}
                        open={unlinking}
                        title={account.unlinkTitle}
                        tone="destructive"
                    />
                </>
            ) : (
                <Button
                    onClick={async () => {
                        try {
                            await succeed(authClient.linkSocial({ callbackURL: LINK_RETURN, provider }));
                        } catch {
                            toast.add({ title: account.failed.value, type: "destructive" });
                        }
                    }}
                    size="sm"
                    variant="outline"
                >
                    {account.link}
                </Button>
            )}
        </Row>
    );
}

function Methods({ onOpen }: { onOpen: (dialog: OpenDialog) => void }) {
    const { account } = useIntlayer("dashboard-settings");
    const { data } = useQuery(accountsQuery);
    const accounts = data ?? [];
    const linked = (provider: string) => accounts.find((item) => item.providerId === provider);
    const signIns = accounts.filter((item) => item.providerId !== "notion");
    const password = linked("credential");
    const dateText = useDateText();
    return (
        <Skeleton loading={data === undefined}>
            <SettingsCard
                action={
                    <span className="text-app-muted text-app-caption font-app-mono tabular-nums">
                        {account.of({ count: signIns.length, total: 3 })}
                    </span>
                }
                title={account.methods}
            >
                <ProviderRow
                    icon={AppleIcon}
                    label="Apple"
                    lastMethod={signIns.length === 1}
                    linked={linked("apple")}
                    provider="apple"
                />
                <ProviderRow
                    icon={GoogleIcon}
                    label="Google"
                    lastMethod={signIns.length === 1}
                    linked={linked("google")}
                    provider="google"
                />
                <Row
                    hint={
                        password ? `${account.passwordSet.value} ${dateText(password.linkedAt)}` : account.passwordNone
                    }
                    label={account.password}
                    leading={
                        <Tile>
                            <HugeiconsIcon icon={SquareLock02Icon} size={16} />
                        </Tile>
                    }
                >
                    <span className="text-app-muted text-app-label">
                        {password ? account.linkedOn : account.notLinked}
                    </span>
                    <Button onClick={() => onOpen(password ? "password" : "addPassword")} size="sm" variant="ghost">
                        {password ? account.change : account.add}
                    </Button>
                </Row>
            </SettingsCard>
        </Skeleton>
    );
}

function deviceLabel(userAgent: string | null | undefined, copy: { app: string; on: string; unknownDevice: string }) {
    const { browser, system } = sessionDevice(userAgent ?? "");
    if (browser && system) {
        return `${browser} ${copy.on} ${system}`;
    }
    if (system) {
        return `${copy.app}, ${system}`;
    }
    return copy.unknownDevice;
}

async function revokeSession(id: string) {
    const listed = await authClient.listSessions();
    const token = listed.data?.find((item) => item.id === id)?.token;
    return token === undefined ? listed : authClient.revokeSession({ token });
}

function Sessions() {
    const { account } = useIntlayer("dashboard-settings");
    const current = useProfile()?.sessionId;
    const { data } = useQuery(sessionsQuery);
    const client = useQueryClient();
    const toast = useToast();
    const dateText = useDateText();
    const loading = data === undefined || current === undefined;
    const sessions = data ?? SAMPLE_SESSIONS;
    const others = loading ? [] : sessions.filter((item) => item.id !== current);
    const revoked = async (call: AuthResult) => {
        try {
            await succeed(call);
            await client.invalidateQueries({ queryKey: sessionsQuery.queryKey });
        } catch {
            toast.add({ title: account.failed.value, type: "destructive" });
        }
    };
    const copy = {
        app: account.app.value,
        on: account.on.value,
        unknownDevice: account.unknownDevice.value,
    };
    return (
        <Skeleton loading={loading}>
            <SettingsCard
                action={
                    <span className="text-app-muted text-app-caption font-app-mono tabular-nums">
                        {sessions.length} {account.active}
                    </span>
                }
                footer={
                    others.length > 0 ? (
                        <div className="flex w-full items-center justify-between gap-3 max-sm:flex-wrap">
                            <span className="text-app-muted text-app-label">{account.ledgerStays}</span>
                            <Button
                                onClick={() => revoked(authClient.revokeOtherSessions())}
                                size="sm"
                                variant="outline"
                            >
                                {account.signOutOthers}
                            </Button>
                        </div>
                    ) : undefined
                }
                title={account.sessions}
            >
                {sessions.map((item) => {
                    const isCurrent = loading || item.id === current;
                    const { browser } = sessionDevice(item.userAgent ?? "");
                    const Icon = browser ? ComputerIcon : SmartPhone01Icon;
                    const label = deviceLabel(item.userAgent, copy);
                    const lastActive = dateText(item.updatedAt);
                    return (
                        <Row
                            key={item.id}
                            label={label}
                            leading={
                                <Tile>
                                    <HugeiconsIcon icon={Icon} size={16} />
                                </Tile>
                            }
                        >
                            {isCurrent ? (
                                <span className="text-app-tint text-app-label">{account.thisBrowser}</span>
                            ) : (
                                <>
                                    <span className="text-app-caption text-app-muted font-app-mono tabular-nums">
                                        <span className="sr-only">{account.lastActive} </span>
                                        {lastActive}
                                    </span>
                                    <Button
                                        aria-label={account.signOutSession({ date: lastActive, device: label }).value}
                                        onClick={() => revoked(revokeSession(item.id))}
                                        size="sm"
                                        variant="ghost"
                                    >
                                        {account.signOut}
                                    </Button>
                                </>
                            )}
                        </Row>
                    );
                })}
            </SettingsCard>
        </Skeleton>
    );
}

async function revokeApple(resumeSecret: string) {
    const { error } = await authClient.$fetch("/apple/revoke", { body: { resumeSecret }, method: "POST" });
    if (error) {
        throw new Error("Apple revocation failed");
    }
}

function DeleteCard() {
    const { account } = useIntlayer("dashboard-settings");
    const { data: accounts } = useQuery(accountsQuery);
    const toast = useToast();
    const userId = useProfile()?.id;
    const [, noteFailure] = useState(0);
    const [confirming, setConfirming] = useState(false);
    const resumable = userId !== undefined && storedDeletion(userId) !== null;
    const remove = async () => {
        if (userId === undefined) {
            return;
        }
        const provider = deletionProvider((accounts ?? []).map((item) => item.providerId));
        try {
            await runDeletion(provider, userId, convexDeletionSteps(convexClient(), revokeApple));
            await signOut();
        } catch (error) {
            noteFailure((count) => count + 1);
            toast.add({ title: account.deleteFailed.value, type: "destructive" });
            throw error;
        }
    };
    return (
        <SettingsCard title={account.deleteAccount}>
            <Row hint={resumable ? account.deleteResume : account.deleteHint} label={account.deleteAccount}>
                <Button disabled={accounts === undefined} onClick={() => setConfirming(true)} size="sm">
                    {resumable ? account.deleteFinish : account.deleteAccount}
                </Button>
                <ConfirmDialog
                    action={account.deleteAccount}
                    actionClassName="bg-app-tint text-app-on-tint hover:not-disabled:bg-app-tint/90"
                    body={account.deleteConfirmBody}
                    bodyClassName="text-app-body"
                    cancel={account.cancel}
                    onAction={remove}
                    onOpenChange={setConfirming}
                    open={confirming}
                    title={account.deleteConfirmTitle}
                    titleClassName="text-app-heading font-semibold"
                    tone="destructive"
                />
            </Row>
        </SettingsCard>
    );
}

export function Account() {
    const { account, sections } = useIntlayer("dashboard-settings");
    const profile = useProfile();
    const [open, setOpen] = useState<OpenDialog>(null);
    const close = () => setOpen(null);
    const client = useQueryClient();
    const closeRefreshing = () => {
        close();
        client.invalidateQueries({ queryKey: accountsQuery.queryKey });
    };
    return (
        <>
            <Tray>
                <SectionHead
                    action={
                        <Button onClick={signOut} variant="outline">
                            {account.signOut}
                        </Button>
                    }
                    title={sections.account}
                />
                <Profile onOpen={setOpen} />
                <Methods onOpen={setOpen} />
                <Sessions />
                <DeleteCard />
            </Tray>
            <FormShell onClose={close} open={open === "name"}>
                <NameBody name={profile?.name ?? ""} onClose={close} />
            </FormShell>
            <EmailDialog onClose={close} open={open === "email"} />
            <FormShell onClose={closeRefreshing} open={open === "password"}>
                <ChangePasswordBody onClose={closeRefreshing} />
            </FormShell>
            <FormShell onClose={close} open={open === "addPassword"}>
                <AddPasswordBody email={profile?.email ?? ""} />
            </FormShell>
        </>
    );
}
