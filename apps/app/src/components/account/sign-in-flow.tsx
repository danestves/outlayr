import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import { Button } from "panelui-web/button";
import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { FormError } from "@/components/ui/form-error";
import { AuthFailure, authRequest, failureKey } from "@/lib/account";
import type { FailureKey } from "@/lib/account";
import { authClient } from "@/lib/auth-client";
import { rememberSignIn } from "@/lib/launch-analytics";
import type { SignInMethod } from "@/lib/launch-analytics";

import { SiteLink } from "../site-link";
import { TextField } from "../ui/text-field";
import { AuthHead, AuthSplit, BackLink, CodeField, Divider, PasswordField } from "./auth";
import { CODE_LENGTH } from "./code";
import { AppleGlyph, GoogleGlyph } from "./provider-icons";

const MIN_PASSWORD_LENGTH = 8;
const SHOW_AFTER_MS = 400;
const SHOW_AT_LEAST_MS = 300;
const EMAIL_ADDRESS = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

type Step = "create" | "reset" | "sign-in" | "verify";
type Action = "create" | "other" | "reset" | "sign-in" | "verify";

const FIELD_FAILURES: ReadonlySet<FailureKey> = new Set(["code", "credentials", "email"]);

const signInProgram = Effect.fn("SignIn.signIn")(function* signInProgram({
    email,
    password,
    signedIn,
}: {
    email: string;
    password: string;
    signedIn: () => void;
}) {
    yield* authRequest(() => authClient.signIn.email({ email, password }));
    signedIn();
});

const createAccountProgram = Effect.fn("SignIn.createAccount")(function* createAccountProgram({
    email,
    onVerify,
    password,
}: {
    email: string;
    onVerify: () => void;
    password: string;
}) {
    yield* authRequest(() => authClient.signUp.email({ email, name: "", password }));
    onVerify();
});

const verifyProgram = Effect.fn("SignIn.verify")(function* verifyProgram({
    email,
    onVerified,
    otp,
}: {
    email: string;
    onVerified: () => void;
    otp: string;
}) {
    yield* authRequest(() => authClient.emailOtp.verifyEmail({ email, otp }));
    onVerified();
});

const resendVerificationProgram = Effect.fn("SignIn.resendVerification")(function* resendVerificationProgram({
    email,
    onSent,
}: {
    email: string;
    onSent: () => void;
}) {
    yield* authRequest(() => authClient.emailOtp.sendVerificationOtp({ email, type: "email-verification" }));
    onSent();
});

const requestResetProgram = Effect.fn("SignIn.requestReset")(function* requestResetProgram({
    email,
    onReset,
    showSending,
}: {
    email: string;
    onReset: () => void;
    showSending: (sending: boolean) => void;
}) {
    if (!email) {
        return yield* new AuthFailure({ code: "INVALID_EMAIL" });
    }
    let shownAt: number | null = null;
    const label = yield* Effect.forkChild(
        Effect.gen(function* showLabelProgram() {
            shownAt = yield* Clock.currentTimeMillis;
            showSending(true);
        }).pipe(Effect.delay(SHOW_AFTER_MS))
    );
    const hide = Fiber.interrupt(label).pipe(
        Effect.andThen(
            Effect.suspend(() => {
                if (shownAt === null) {
                    return Effect.void;
                }
                const hideAt = shownAt + SHOW_AT_LEAST_MS;
                return Clock.currentTimeMillis.pipe(
                    Effect.flatMap((now) =>
                        Effect.forkDetach(
                            Effect.sync(() => showSending(false)).pipe(Effect.delay(Math.max(0, hideAt - now)))
                        )
                    )
                );
            })
        )
    );
    yield* authRequest(() => authClient.emailOtp.requestPasswordReset({ email })).pipe(Effect.ensuring(hide));
    onReset();
});

const resendResetProgram = Effect.fn("SignIn.resendReset")(function* resendResetProgram({
    email,
    onSent,
}: {
    email: string;
    onSent: () => void;
}) {
    yield* authRequest(() => authClient.emailOtp.requestPasswordReset({ email }));
    onSent();
});

const resetPasswordProgram = Effect.fn("SignIn.resetPassword")(function* resetPasswordProgram({
    code,
    email,
    onDone,
    password,
}: {
    code: string;
    email: string;
    onDone: () => void;
    password: string;
}) {
    yield* authRequest(() => authClient.emailOtp.resetPassword({ email, otp: code, password }));
    yield* authRequest(() => authClient.signIn.email({ email, password }));
    onDone();
});

export function SignInFlow({ onDone, target }: { onDone: (method: SignInMethod) => void; target: string }) {
    const copy = useIntlayer("sign-in");
    const [step, setStep] = useState<Step>("sign-in");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [code, setCode] = useState("");
    const [pending, setPending] = useState<Action | null>(null);
    const busy = pending !== null;
    const [error, setError] = useState<FailureKey | null>(null);
    const [resent, setResent] = useState(false);
    const [sendingCode, setSendingCode] = useState(false);

    const go = (next: Step) => {
        setError(null);
        setResent(false);
        setCode("");
        setPassword("");
        setStep(next);
    };

    const run = (program: Effect.Effect<void, AuthFailure>, action: Action = "other") => {
        setError(null);
        setPending(action);
        Effect.runFork(
            program.pipe(
                Effect.catchTags({ AuthFailure: (failure) => Effect.sync(() => setError(failureKey(failure))) }),
                Effect.ensuring(Effect.sync(() => setPending(null)))
            )
        );
    };

    const social = (provider: "apple" | "google") => {
        rememberSignIn(provider);
        run(authRequest(() => authClient.signIn.social({ callbackURL: target, provider })));
    };

    const signIn = (event: FormEvent) => {
        event.preventDefault();
        run(
            signInProgram({
                email,
                password,
                signedIn: () => onDone("email"),
            }).pipe(
                Effect.catchIf(
                    (failure) => failure.code === "EMAIL_NOT_VERIFIED",
                    () => Effect.sync(() => go("verify"))
                )
            ),
            "sign-in"
        );
    };

    const create = (event: FormEvent) => {
        event.preventDefault();
        if (!EMAIL_ADDRESS.test(email)) {
            setError("email");
            return;
        }
        run(
            createAccountProgram({
                email,
                onVerify: () => go("verify"),
                password,
            }),
            "create"
        );
    };

    const verify = (otp: string) =>
        run(
            verifyProgram({
                email,
                onVerified: () => onDone("email"),
                otp,
            }),
            "verify"
        );

    const resendVerification = () =>
        run(
            resendVerificationProgram({
                email,
                onSent: () => {
                    setCode("");
                    setResent(true);
                },
            })
        );

    const requestReset = () =>
        run(
            requestResetProgram({
                email,
                onReset: () => go("reset"),
                showSending: setSendingCode,
            })
        );

    const resendReset = () =>
        run(
            resendResetProgram({
                email,
                onSent: () => {
                    setCode("");
                    setResent(true);
                },
            })
        );

    const reset = (event: FormEvent) => {
        event.preventDefault();
        run(
            resetPasswordProgram({
                code,
                email,
                onDone: () => onDone("email"),
                password,
            }),
            "reset"
        );
    };

    const newPasswordReady = password.length >= MIN_PASSWORD_LENGTH;
    const genericOf = () => {
        switch (step) {
            case "create": {
                return copy.unknownCreate;
            }
            case "reset": {
                return copy.unknownReset;
            }
            case "verify": {
                return copy.unknownVerify;
            }
            default: {
                return copy.failures.unknown;
            }
        }
    };
    const shownFailure = error === null ? null : copy.failures[error].value;
    const failure = error === "unknown" ? genericOf().value : shownFailure;
    const band =
        error !== null && !FIELD_FAILURES.has(error) ? <FormError className="mb-1">{failure}</FormError> : null;
    const fieldFailure = (key: FailureKey) => (error === key ? failure : undefined);
    const label = (action: Action, idle: ReactNode, working: ReactNode) => (pending === action ? working : idle);
    const passwordAction = sendingCode ? (
        <output className="text-muted-foreground text-app-label">{copy.sendingCode}</output>
    ) : (
        <Button
            className="text-muted-foreground h-auto px-0 font-normal"
            disabled={busy}
            onClick={requestReset}
            size="sm"
            type="button"
            variant="link"
        >
            {copy.forgot}
        </Button>
    );
    const resendRow = (onResend: () => void) => (
        <p className="text-muted-foreground text-app-label mt-3">
            {copy.noCode}{" "}
            <Button
                className="h-auto px-0 align-baseline font-medium"
                disabled={busy}
                onClick={onResend}
                size="sm"
                type="button"
                variant="link"
            >
                {resent ? copy.resent : copy.resend}
            </Button>
        </p>
    );

    if (step === "create") {
        return (
            <AuthSplit
                actions={
                    <Button disabled={busy} onClick={() => go("sign-in")} size="sm" type="button" variant="ghost">
                        {copy.signIn}
                    </Button>
                }
                footer={<Agreement />}
                peek
                step={step}
            >
                <AuthHead title={copy.createTitle} />
                <form className="flex flex-col gap-4" onSubmit={create}>
                    <TextField
                        autoComplete="email"
                        error={fieldFailure("email")}
                        inputMode="email"
                        label={copy.email}
                        onChange={(event) => setEmail(event.target.value.trim())}
                        readOnly={busy}
                        size="lg"
                        value={email}
                    />
                    <PasswordField
                        autoComplete="new-password"
                        label={copy.password}
                        onChange={(event) => setPassword(event.target.value)}
                        placeholder={copy.passwordHint.value}
                        value={password}
                    />
                    {band}
                    <Button
                        aria-busy={pending === "create"}
                        className="w-full"
                        disabled={busy || !email || !newPasswordReady}
                        size="lg"
                        type="submit"
                    >
                        {label("create", copy.createAccount, copy.creating)}
                    </Button>
                </form>
            </AuthSplit>
        );
    }

    if (step === "verify") {
        const locked = error === "attempts";
        return (
            <AuthSplit step={step}>
                <BackLink disabled={busy} label={copy.back.value} onClick={() => go("sign-in")} />
                <AuthHead
                    body={copy.codeSent({ email: <span className="text-foreground font-medium">{email}</span> })}
                    title={copy.verifyTitle}
                />
                <CodeField
                    disabled={locked}
                    error={fieldFailure("code")}
                    label={copy.codeLabel}
                    onChange={(next) => {
                        // A keystroke past six digits normalizes back to the same code; resending it burns an attempt.
                        if (next === code) {
                            return;
                        }
                        setCode(next);
                        if (error === "code") {
                            setError(null);
                        }
                        if (next.length === CODE_LENGTH && !busy) {
                            verify(next);
                        }
                    }}
                    value={code}
                />
                {band}
                {locked ? (
                    <Button className="w-full" disabled={busy} onClick={resendVerification} size="lg" type="button">
                        {copy.resend}
                    </Button>
                ) : (
                    <>
                        <Button
                            aria-busy={pending === "verify"}
                            className="w-full"
                            disabled={busy || code.length < CODE_LENGTH}
                            onClick={() => verify(code)}
                            size="lg"
                            type="button"
                        >
                            {label("verify", copy.verify, copy.verifying)}
                        </Button>
                        {resendRow(resendVerification)}
                    </>
                )}
            </AuthSplit>
        );
    }

    if (step === "reset") {
        return (
            <AuthSplit step={step}>
                <BackLink disabled={busy} label={copy.back.value} onClick={() => go("sign-in")} />
                <AuthHead body={copy.resetBody({ email })} title={copy.resetTitle} />
                <form className="flex flex-col gap-4" onSubmit={reset}>
                    <CodeField
                        error={fieldFailure("code")}
                        label={copy.codeLabel}
                        onChange={(next) => {
                            setCode(next);
                            if (error === "code") {
                                setError(null);
                            }
                        }}
                        value={code}
                    />
                    <PasswordField
                        autoComplete="new-password"
                        label={copy.newPassword}
                        onChange={(event) => setPassword(event.target.value)}
                        placeholder={copy.passwordHint.value}
                        value={password}
                    />
                    {band}
                    <Button
                        aria-busy={pending === "reset"}
                        className="w-full"
                        disabled={busy || code.length < CODE_LENGTH || !newPasswordReady}
                        size="lg"
                        type="submit"
                    >
                        {label("reset", copy.setPassword, copy.saving)}
                    </Button>
                </form>
                {resendRow(resendReset)}
            </AuthSplit>
        );
    }

    return (
        <AuthSplit
            actions={
                <Button disabled={busy} onClick={() => go("create")} size="sm" type="button" variant="ghost">
                    {copy.createAccount}
                </Button>
            }
            footer={<Agreement />}
            peek
            step={step}
        >
            <AuthHead title={copy.title} />
            <SocialRow disabled={busy} onApple={() => social("apple")} onGoogle={() => social("google")} />
            <Divider>{copy.or}</Divider>
            <form className="flex flex-col gap-4" onSubmit={signIn}>
                <TextField
                    autoComplete="email"
                    error={fieldFailure("email")}
                    inputMode="email"
                    label={copy.email}
                    onChange={(event) => setEmail(event.target.value.trim())}
                    readOnly={busy}
                    size="lg"
                    value={email}
                />
                <PasswordField
                    autoComplete="current-password"
                    error={fieldFailure("credentials")}
                    label={copy.password}
                    labelAction={passwordAction}
                    onChange={(event) => setPassword(event.target.value)}
                    value={password}
                />
                {band}
                <Button
                    aria-busy={pending === "sign-in"}
                    className="w-full"
                    disabled={busy || !email || !password}
                    size="lg"
                    type="submit"
                >
                    {label("sign-in", copy.signIn, copy.signingIn)}
                </Button>
            </form>
        </AuthSplit>
    );
}

function SocialRow({ disabled, onApple, onGoogle }: { disabled: boolean; onApple: () => void; onGoogle: () => void }) {
    const copy = useIntlayer("sign-in");
    return (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-1">
            <Button className="w-full" disabled={disabled} onClick={onApple} size="lg" type="button" variant="outline">
                <AppleGlyph />
                <span className="sm:hidden">{copy.appleShort}</span>
                <span className="max-sm:hidden">{copy.apple}</span>
            </Button>
            <Button className="w-full" disabled={disabled} onClick={onGoogle} size="lg" type="button" variant="outline">
                <GoogleGlyph />
                <span className="sm:hidden">{copy.googleShort}</span>
                <span className="max-sm:hidden">{copy.google}</span>
            </Button>
        </div>
    );
}

function Agreement() {
    const copy = useIntlayer("sign-in");
    return (
        <p className="text-muted-foreground text-app-caption">
            {copy.agreement({
                privacy: (
                    <SiteLink className="text-foreground underline underline-offset-2" to="/privacy">
                        {copy.privacy}
                    </SiteLink>
                ),
                terms: (
                    <SiteLink className="text-foreground underline underline-offset-2" to="/terms">
                        {copy.terms}
                    </SiteLink>
                ),
            })}
        </p>
    );
}
