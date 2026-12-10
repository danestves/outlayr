import Idea01Icon from "@hugeicons/core-free-icons/Idea01Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import type { KnownFeature } from "@outlayr/backend/confect/featureFinder";
import { api } from "@outlayr/backend/convex/_generated/api";
import { readConsent } from "@outlayr/shared/analytics";
import { useNavigate } from "@tanstack/react-router";
import { Alert } from "panelui-web/alert";
import { Button } from "panelui-web/button";
import { Dialog } from "panelui-web/dialog";
import { useId, useState } from "react";
import type { FormEvent } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { Checkbox } from "@/components/ui/checkbox";
import { DialogContent } from "@/components/ui/dialog-content";
import { TextField } from "@/components/ui/text-field";
import { convexClient } from "@/lib/convex";
import { settleJob } from "@/lib/settle";

import packageJson from "../../../../../../native/package.json";

const MAX_TEXT = 1000;

interface Sent {
    reason: string;
    wish: string;
}

// The web app has no debt interest field, so that match falls back to the plain thanks.
type WebFeature = Exclude<KnownFeature, "debtInterest">;

const FEATURE_PATHS = {
    debtDueDate: "/debts",
    entryAccount: "/transactions",
    entryDate: "/transactions",
    entryTime: "/transactions",
    installments: "/installments",
} as const satisfies Record<WebFeature, string>;

const onWeb = (feature: KnownFeature | null): feature is WebFeature => feature !== null && feature in FEATURE_PATHS;

export function browserName(userAgent: string) {
    if (userAgent.includes("Firefox/")) {
        return "Firefox";
    }
    if (userAgent.includes("Edg/")) {
        return "Edge";
    }
    if (userAgent.includes("Chrome/")) {
        return "Chrome";
    }
    return userAgent.includes("Safari/") ? "Safari" : "Browser";
}

function SuggestForm({ answerKnown, onClose }: { answerKnown: boolean; onClose: () => void }) {
    const copy = useIntlayer("dashboard-about");
    const { locale } = useLocale();
    const navigate = useNavigate();
    const formId = useId();
    const [submissionId] = useState(() => crypto.randomUUID());
    const [notify, setNotify] = useState(true);
    const [busy, setBusy] = useState(false);
    const [failure, setFailure] = useState<string | null>(null);
    const [sent, setSent] = useState<Sent | null>(null);
    const [match, setMatch] = useState<{ entry: Sent; feature: WebFeature } | null>(null);
    const featureCopy = {
        debtDueDate: { detail: copy.debtDueDateDetail, title: copy.debtDueDateTitle },
        entryAccount: { detail: copy.entryAccountDetail, title: copy.entryAccountTitle },
        entryDate: { detail: copy.entryDateDetail, title: copy.entryDateTitle },
        entryTime: { detail: copy.entryTimeDetail, title: copy.entryTimeTitle },
        installments: { detail: copy.installmentsDetail, title: copy.installmentsTitle },
    } satisfies Record<WebFeature, { detail: string; title: string }>;
    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const wish = String(data.get("wish") ?? "").trim();
        const reason = String(data.get("reason") ?? "").trim();
        const entry = { reason, wish };
        setBusy(true);
        setFailure(null);
        return settleJob(
            async () => {
                const result = await convexClient().action(api.featureRequests.send, {
                    appVersion: packageJson.version,
                    linkAccount: readConsent() === "granted",
                    locale,
                    notify,
                    osName: "Web",
                    osVersion: browserName(navigator.userAgent),
                    reason,
                    submissionId,
                    wish,
                });
                if (result.status !== "ok") {
                    setFailure(result.status === "rateLimited" ? copy.rateLimited.value : copy.failed.value);
                    return;
                }
                if (answerKnown && onWeb(result.feature)) {
                    setMatch({ entry, feature: result.feature });
                    return;
                }
                setSent(entry);
            },
            { done: () => setBusy(false), failed: () => setFailure(copy.failed.value) }
        );
    };
    if (match !== null) {
        const { entry, feature } = match;
        const dismissMatch = () => {
            setSent(entry);
            setMatch(null);
            void convexClient()
                .action(api.featureRequests.rejectMatch, { feature, submissionId })
                .catch(() => undefined);
        };
        const showMatch = () => {
            onClose();
            void navigate({ to: FEATURE_PATHS[feature] });
        };
        return (
            <>
                <Dialog.Header>
                    <Dialog.Title>{copy.knownTitle}</Dialog.Title>
                </Dialog.Header>
                <Dialog.Body>
                    <div className="flex flex-col gap-1">
                        <p className="text-app-body font-medium">{featureCopy[feature].title}</p>
                        <p className="text-app-muted text-app-body">{featureCopy[feature].detail}</p>
                    </div>
                    <p className="text-app-muted text-app-label mt-4">{copy.knownFootnote}</p>
                </Dialog.Body>
                <Dialog.Footer>
                    <Button onClick={dismissMatch} variant="secondary">
                        {copy.knownNo}
                    </Button>
                    <Button onClick={showMatch}>{copy.knownYes}</Button>
                </Dialog.Footer>
            </>
        );
    }
    if (sent !== null) {
        return (
            <>
                <Dialog.Header>
                    <Dialog.Title>{copy.sent}</Dialog.Title>
                </Dialog.Header>
                <Dialog.Body>
                    <p className="text-app-muted text-app-body">
                        {
                            copy.echo({
                                tail: sent.reason ? copy.echoTail({ reason: sent.reason }).value : "",
                                wish: sent.wish,
                            }).value
                        }
                    </p>
                </Dialog.Body>
                <Dialog.Footer>
                    <Button onClick={onClose}>{copy.done}</Button>
                </Dialog.Footer>
            </>
        );
    }
    return (
        <>
            <Dialog.Header>
                <Dialog.Title>{copy.suggest}</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
                <form className="flex flex-col gap-4" id={formId} onSubmit={submit}>
                    <TextField autoFocus label={copy.wish} maxLength={MAX_TEXT} name="wish" required />
                    <TextField label={copy.reason} maxLength={MAX_TEXT} name="reason" />
                    <label className="text-app-label flex items-center gap-2 font-medium">
                        <Checkbox checked={notify} onCheckedChange={setNotify} />
                        {copy.notify}
                    </label>
                    <p className="text-app-muted text-app-label">{copy.privacy}</p>
                    {failure ? (
                        <Alert tone="destructive" variant="plain">
                            <Alert.Description>{failure}</Alert.Description>
                        </Alert>
                    ) : null}
                </form>
            </Dialog.Body>
            <Dialog.Footer>
                <Dialog.Close render={<Button variant="secondary" />}>{copy.cancel}</Dialog.Close>
                <Button aria-busy={busy} disabled={busy} form={formId} type="submit">
                    {busy ? copy.sending : copy.send}
                </Button>
            </Dialog.Footer>
        </>
    );
}

function SuggestDialog({
    answerKnown = true,
    onClose,
    open,
}: {
    answerKnown?: boolean;
    onClose: () => void;
    open: boolean;
}) {
    return (
        <Dialog onOpenChange={(next) => next || onClose()} open={open}>
            <DialogContent>
                <SuggestForm answerKnown={answerKnown} onClose={onClose} />
            </DialogContent>
        </Dialog>
    );
}

export function SuggestButton() {
    const copy = useIntlayer("dashboard-about");
    const [open, setOpen] = useState(false);
    return (
        <>
            <Button onClick={() => setOpen(true)} size="sm" variant="outline">
                <HugeiconsIcon icon={Idea01Icon} size={16} />
                <span className="max-sm:sr-only">{copy.suggest}</span>
            </Button>
            <SuggestDialog onClose={() => setOpen(false)} open={open} />
        </>
    );
}

export { SuggestDialog };
