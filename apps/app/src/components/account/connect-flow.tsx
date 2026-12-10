import PencilEdit01Icon from "@hugeicons/core-free-icons/PencilEdit01Icon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import ViewIcon from "@hugeicons/core-free-icons/ViewIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { Link } from "@tanstack/react-router";
import { useAction, useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { Button } from "panelui-web/button";
import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { FormError } from "@/components/ui/form-error";
import { TextField } from "@/components/ui/text-field";
import { authClient } from "@/lib/auth-client";
import { authorize, findAuthRequest, getAuthRequest, redirectHost } from "@/lib/consent";
import type { AuthRequest } from "@/lib/consent";

import { AuthHead, AuthSplit, HeaderWho } from "./auth";

const SCOPE_ICONS = new Map([
    ["ledger:read", ViewIcon],
    ["ledger:goals:read", ViewIcon],
    ["ledger:manage", PencilEdit01Icon],
    ["ledger:edit", PencilEdit01Icon],
    ["ledger:write", PencilEdit01Icon],
]);

const decodeMessage = Schema.decodeUnknownOption(Schema.String);
const UNNAMED_CLIENT = "An agent";
type Answer = "approved" | "denied";

class ConnectFailure extends Schema.TaggedError<ConnectFailure>()("ConnectFailure", {
    cause: Schema.Defect(),
}) {}

const connectRequest = Effect.fn("Connect.request")(function* connectRequest<A>(call: () => Promise<A>) {
    return yield* Effect.tryPromise({ catch: (cause) => new ConnectFailure({ cause }), try: call });
});

function failure(cause: unknown, fallback: string): string {
    const message = cause instanceof ConvexError ? decodeMessage(cause.data) : Option.none();
    return Option.getOrElse(message, () => fallback);
}

export function ConnectFlow({ requestId }: { requestId: string | undefined }) {
    return requestId === undefined ? <FindRequest /> : <Consent requestId={requestId} />;
}

function ConnectShell({ children, step }: { children: ReactNode; step: string }) {
    const copy = useIntlayer("connect");
    const email = authClient.useSession().data?.user.email;
    return (
        <AuthSplit
            actions={
                email ? (
                    <HeaderWho email={email}>
                        {copy.signedInAs({
                            email: <span className="text-foreground font-medium">{email}</span>,
                        })}
                    </HeaderWho>
                ) : null
            }
            step={step}
        >
            {children}
        </AuthSplit>
    );
}

const findRequest = Effect.fn("Connect.findRequest")(function* findRequestProgram({
    code,
    find,
    noMatch,
    report,
}: {
    code: string;
    find: (args: { userCode: string }) => Promise<string | null>;
    noMatch: string;
    report: (message: string) => void;
}) {
    const request = yield* connectRequest(() => find({ userCode: code }));
    if (request === null) {
        report(noMatch);
        return;
    }
    window.location.assign(`/connect?request=${encodeURIComponent(request)}`);
});

function FindRequest() {
    const copy = useIntlayer("connect");
    const find = useMutation(findAuthRequest);
    const [code, setCode] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const submit = (event: FormEvent) => {
        event.preventDefault();
        setError(null);
        setBusy(true);
        Effect.runFork(
            findRequest({
                code,
                find,
                noMatch: copy.noMatch.value,
                report: setError,
            }).pipe(
                Effect.catchTags({
                    ConnectFailure: (failed) =>
                        Effect.sync(() => setError(failure(failed.cause, copy.genericError.value))),
                }),
                Effect.ensuring(Effect.sync(() => setBusy(false)))
            )
        );
    };

    return (
        <ConnectShell step="find">
            <AuthHead title={copy.connectAgentTitle} />
            <form className="flex flex-col gap-4" onSubmit={submit}>
                <TextField
                    autoCapitalize="characters"
                    autoComplete="off"
                    autoFocus
                    className="font-mono uppercase"
                    error={error}
                    label={copy.codeLabel}
                    onChange={(event) => setCode(event.target.value)}
                    size="lg"
                    value={code}
                />
                <Button aria-busy={busy} className="w-full" disabled={busy || !code.trim()} size="lg" type="submit">
                    {busy ? copy.checking : copy.continueLabel}
                </Button>
            </form>
        </ConnectShell>
    );
}

function Consent({ requestId }: { requestId: string }) {
    const copy = useIntlayer("connect");
    const request = useQuery(getAuthRequest, { requestId });
    const [answered, setAnswered] = useState<Answer | null>(null);
    if (request === undefined) {
        return (
            <ConnectShell step="loading">
                <ConsentBones />
            </ConnectShell>
        );
    }
    if (request === null || (request.status !== "pending" && answered === null)) {
        return (
            <ConnectShell step="closed">
                <AuthHead body={copy.expiredBody} title={copy.closedTitle} />
                <Button render={<Link to="/connect" />}>{copy.enterCode}</Button>
            </ConnectShell>
        );
    }
    return <Decision answered={answered} onAnswered={setAnswered} request={request} requestId={requestId} />;
}

const BONE = "bg-app-fill rounded-app-xs block";

function ConsentBones() {
    return (
        <div aria-hidden="true">
            <div className="mb-6">
                <span className={`${BONE} h-6 w-52`} />
                <span className={`${BONE} mt-2 h-3 w-24`} />
            </div>
            <div className="border-app-rule flex items-center justify-between gap-4 border-y py-3">
                <span className={`${BONE} h-3 w-44`} />
                <span className={`${BONE} h-5 w-24`} />
            </div>
            <span className={`${BONE} mt-5 h-3 w-40`} />
            <div className="mt-2">
                {[0, 1].map((row) => (
                    <div className="border-app-rule flex gap-3 border-b py-3" key={row}>
                        <span className={`${BONE} size-5 shrink-0`} />
                        <div className="min-w-0 flex-1">
                            <span className={`${BONE} h-3 w-32`} />
                            <span className={`${BONE} mt-2 h-3 w-52`} />
                        </div>
                    </div>
                ))}
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
                <span className={`${BONE} h-11`} />
                <span className={`${BONE} h-11`} />
            </div>
        </div>
    );
}

function hasScopeLabel<T extends object>(labels: T, name: string): name is Extract<keyof T, string> {
    return Object.hasOwn(labels, name);
}

function ScopeRows({ scopes }: { scopes: AuthRequest["scopes"] }) {
    const labels = useIntlayer("connect").scopes;
    return scopes.map((scope) => {
        const icon = SCOPE_ICONS.get(scope.name);
        const label = hasScopeLabel(labels, scope.name) ? labels[scope.name] : null;
        return (
            <div className="border-app-rule flex gap-3 border-b py-3 last:border-b-0" key={scope.name}>
                <span className="text-muted-foreground mt-0.5 size-5 shrink-0">
                    {icon ? <HugeiconsIcon icon={icon} size={16} /> : null}
                </span>
                <div className="min-w-0">
                    <p className="text-app-body font-medium">{label?.title ?? scope.name}</p>
                    <p className="text-muted-foreground text-app-label mt-0.5">
                        {label?.description ?? scope.description}
                    </p>
                </div>
            </div>
        );
    });
}

const answerRequest = Effect.fn("Connect.answerRequest")(function* answerRequestProgram({
    approve,
    decide,
    onAnswered,
    requestId,
    userCode,
}: {
    approve: boolean;
    decide: (args: {
        approve: boolean;
        requestId: string;
        userCode?: string;
    }) => Promise<{ redirectUrl: string | null }>;
    onAnswered: (answer: Answer) => void;
    requestId: string;
    userCode: string | undefined;
}) {
    const { redirectUrl } = yield* connectRequest(() => decide({ approve, requestId, userCode }));
    if (redirectUrl === null) {
        onAnswered(approve ? "approved" : "denied");
        return;
    }
    window.location.assign(redirectUrl);
});

function Decision({
    answered,
    onAnswered,
    request,
    requestId,
}: {
    answered: Answer | null;
    onAnswered: (answer: Answer) => void;
    request: AuthRequest;
    requestId: string;
}) {
    const copy = useIntlayer("connect");
    const decide = useAction(authorize);
    const [busy, setBusy] = useState<"approve" | "deny" | null>(null);
    const [error, setError] = useState<string | null>(null);
    const device = request.kind === "device";
    // @convex-dev/mcp names a device client without client_name "An agent";
    // treat it as unnamed so the localized copy shows.
    const clientName = device && request.clientName === UNNAMED_CLIENT ? undefined : request.clientName;

    const answer = (approve: boolean) => {
        setError(null);
        setBusy(approve ? "approve" : "deny");
        Effect.runFork(
            answerRequest({
                approve,
                decide,
                onAnswered,
                requestId,
                userCode: device && approve ? request.userCode : undefined,
            }).pipe(
                Effect.catchTags({
                    ConnectFailure: (failed) =>
                        Effect.sync(() => {
                            setError(failure(failed.cause, copy.genericError.value));
                            setBusy(null);
                        }),
                })
            )
        );
    };

    const target =
        device || !request.redirectUri ? (clientName ?? copy.agentSubject.value) : redirectHost(request.redirectUri);
    const approveLabel = device ? copy.approve : copy.allow;
    const approvingLabel = device ? copy.approving : copy.allowing;

    return (
        <ConnectShell step={answered === null ? "consent" : "done"}>
            <AuthHead
                title={
                    <>
                        {clientName === undefined ? copy.connectAgentTitle : copy.connectClient({ client: clientName })}{" "}
                        <span className="text-muted-foreground text-app-label font-normal">{copy.unverified}</span>
                    </>
                }
            />
            {device && request.userCode ? (
                <div className="border-app-rule flex items-center justify-between gap-4 border-b py-3">
                    <span className="text-muted-foreground text-app-label">{copy.showCode}</span>
                    <span className="dash-figure text-app-heading font-semibold tracking-[0.14em] whitespace-nowrap">
                        {request.userCode}
                    </span>
                </div>
            ) : null}
            {answered === "denied" ? (
                <p className="text-app-body mt-5">{copy.denied}</p>
            ) : (
                <>
                    <p className="text-app-label mt-5 font-medium">{copy.willBeAble({ client: target })}</p>
                    <div className="mt-1">
                        <ScopeRows scopes={request.scopes} />
                    </div>
                </>
            )}
            {answered === null ? (
                <>
                    {error ? <FormError className="mt-4">{error}</FormError> : null}
                    <div className="mt-5 grid grid-cols-2 gap-2.5">
                        <Button
                            aria-busy={busy === "deny"}
                            className="w-full"
                            disabled={busy !== null}
                            onClick={() => answer(false)}
                            size="lg"
                            type="button"
                            variant="outline"
                        >
                            {copy.deny}
                        </Button>
                        <Button
                            aria-busy={busy === "approve"}
                            className="w-full"
                            disabled={busy !== null}
                            onClick={() => answer(true)}
                            size="lg"
                            type="button"
                        >
                            {busy === "approve" ? approvingLabel : approveLabel}
                        </Button>
                    </div>
                </>
            ) : null}
            {answered === "approved" ? (
                <div className="app-tint-flash rounded-app-sm -mx-2 mt-5 flex items-center gap-2 px-2 py-2">
                    <HugeiconsIcon className="text-app-tint shrink-0" icon={Tick02Icon} size={16} />
                    <p className="text-app-body">{copy.done}</p>
                </div>
            ) : null}
        </ConnectShell>
    );
}
