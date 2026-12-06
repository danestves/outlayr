import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import type { Locale } from "@outlayr/shared/i18n";
import { useMirror, useTimers } from "@outlayr/shared/lifecycle";
import { createContext, use, useState } from "react";
import type { CSSProperties, ReactNode, Ref } from "react";
import { useLocale } from "react-intlayer";

import { useCast } from "@/components/app-ui/canvas";
import type { Brand, DemoCast, MerchantRole } from "@/components/app-ui/cast";
import { GlassCircle, SystemText } from "@/components/app-ui/chrome";
import { GLOBAL } from "@/components/app-ui/global-brands";
import { ledgerFor } from "@/components/app-ui/ledger";
import { formatAmount } from "@/components/app-ui/money";
import { CategoryIconTile } from "@/components/app-ui/tile";
import { fontAscent } from "@/components/app-ui/type";
import { useReducedMotion } from "@/lib/reduced-motion";

import { CastContext } from "../replica";
import { useSeen } from "../use-clock";

export type ScreenTheme = "light" | "dark";

export interface ScreenProps {
    locale: Locale;
    theme: ScreenTheme;
}

export function vars(values: Record<`--${string}`, string | number> & CSSProperties): CSSProperties {
    // SAFETY: React passes dashed keys through untouched as CSS custom properties.
    return values as CSSProperties;
}

const NearContext = createContext(true);

export function NearProvider({ children, near }: { children: ReactNode; near: boolean }) {
    return <NearContext value={near}>{children}</NearContext>;
}

export function useScreenPlay() {
    const { ref, seen } = useSeen<HTMLDivElement>();
    const [played, setPlayed] = useState(false);
    if (seen && !played) {
        setPlayed(true);
    }
    return { play: played, ref };
}

export function ScreenStage({
    children,
    play,
    stageRef,
}: {
    children: ReactNode;
    play: boolean;
    stageRef: Ref<HTMLDivElement>;
}) {
    return (
        <div className="ld-fs-play" data-play={play ? "on" : "off"} ref={stageRef}>
            {children}
        </div>
    );
}

export function useSteps(play: boolean, count: number, stepMs: number) {
    const near = use(NearContext);
    const [step, setStep] = useState(0);
    const reduced = useReducedMotion();
    const timers = useTimers();
    useMirror([play, near, reduced, count, stepMs], ([started, by, still]) => {
        if (!started || !by || still) {
            return undefined;
        }
        const from = step;
        const stops = Array.from({ length: Math.max(count - from, 0) }, (_, offset) =>
            timers.after(stepMs * (offset + 1), () => setStep(from + offset + 1))
        );
        return () => {
            for (const stop of stops) {
                stop();
            }
        };
    });
    return reduced ? count : step;
}

const sign = (localAmount: number) => (localAmount < 0 ? "−" : "+");

export function brandFor(cast: Pick<DemoCast, "merchants">, ...roles: readonly MerchantRole[]): Brand {
    for (const role of roles) {
        const brand = cast.merchants[role];
        if (brand) {
            return brand;
        }
    }
    return cast.merchants.grocery;
}

export function streamFor(cast: DemoCast) {
    const key = cast.absent?.includes("netflix") ? "spotify" : "netflix";
    return { brand: GLOBAL[key], key, price: cast.prices?.[key] };
}

// Sections rendered straight into CastContext, outside the replica's DemoCastContext, read the same figures here.
export function useCastMoney() {
    const cast = use(CastContext);
    if (!cast) {
        throw new Error("Money rendered outside a cast.");
    }
    const { locale } = useLocale();
    const ledger = ledgerFor(cast);
    const format = (localAmount: number) => formatAmount(localAmount, ledger.currency, locale);
    return {
        cast,
        currency: ledger.currency,
        format,
        ledger,
        local: (usd: number) => ledger.price(usd),
        locale,
        money: (usd: number) => format(ledger.price(usd)),
        signed: (usd: number) => `${sign(usd)}${formatAmount(ledger.price(usd), ledger.currency, locale)}`,
        signedLocal: (localAmount: number) => `${sign(localAmount)}${format(localAmount)}`,
    };
}

export function useScreenMoney() {
    const cast = useCast();
    const { locale } = useLocale();
    const ledger = ledgerFor(cast);
    const format = (localAmount: number) => formatAmount(localAmount, ledger.currency, locale);
    return {
        cast,
        currency: ledger.currency,
        format,
        ledger,
        local: (usd: number) => ledger.price(usd),
        locale,
        money: (usd: number) => format(ledger.price(usd)),
        signed: (usd: number) => `${sign(usd)}${formatAmount(ledger.price(usd), ledger.currency, locale)}`,
        signedLocal: (localAmount: number) => `${sign(localAmount)}${format(localAmount)}`,
    };
}

const HEADER = { baseline: 90.3, left: 16, right: 342, size: 44, top: 62 } as const;
const TITLE_SIZE = 17;

export function Header({ action, back = false, title }: { action?: ReactNode; back?: boolean; title: string }) {
    return (
        <>
            {back ? (
                <GlassCircle left={HEADER.left} size={HEADER.size} top={HEADER.top}>
                    <div style={{ color: "var(--glass-ink)" }}>
                        <HugeiconsIcon icon={ArrowLeft01Icon} size={22} strokeWidth={2.2} />
                    </div>
                </GlassCircle>
            ) : null}
            <div
                className="absolute inset-x-0 items-center"
                style={{ color: "var(--title-ink)", top: HEADER.baseline - fontAscent(TITLE_SIZE) }}
            >
                <SystemText size={TITLE_SIZE} weight={590}>
                    {title}
                </SystemText>
            </div>
            {action ? (
                <GlassCircle left={HEADER.right} size={HEADER.size} top={HEADER.top}>
                    {action}
                </GlassCircle>
            ) : null}
        </>
    );
}

export function CloseCircle() {
    return (
        <GlassCircle left={16} size={44} top={16}>
            <div style={{ color: "var(--glass-ink)" }}>
                <HugeiconsIcon icon={Cancel01Icon} size={18} strokeWidth={2} />
            </div>
        </GlassCircle>
    );
}

export function AppSheet({
    children,
    delay = "1.2s",
    title,
    top = 62,
}: {
    children: ReactNode;
    delay?: string;
    title: string;
    top?: number;
}) {
    return (
        <>
            <div className="ld-fy-scrim" style={{ animationDelay: delay }} />
            <div className="ld-fy-sheet" style={{ animationDelay: delay, top }}>
                <CloseCircle />
                <span className="ld-fy-sheet__title">{title}</span>
                <div className="ld-fy-sheet__body">{children}</div>
            </div>
        </>
    );
}

export function Avatar({ color, label, size = 40 }: { color: string; label: string; size?: number }) {
    return (
        <div
            className="ld-fy-avatar"
            style={{
                background: color,
                borderRadius: size / 2,
                fontSize: Math.round(size * 0.36),
                height: size,
                width: size,
            }}
        >
            {label}
        </div>
    );
}

export function Mono({ children, style }: { children: ReactNode; style?: CSSProperties }) {
    return (
        <span className="ld-fy-mono" style={style}>
            {children}
        </span>
    );
}

export function SettingRow({ children, icon, title }: { children?: ReactNode; icon?: ReactNode; title: string }) {
    return (
        <div className="ld-fy-setting-row">
            {icon ? <span className="ld-fy-setting-row__tile">{icon}</span> : null}
            <span className="ld-fy-setting-row__title">{title}</span>
            {children}
        </div>
    );
}

export function Toggle({ on }: { on: boolean }) {
    return (
        <div className={`ld-fy-toggle${on ? " is-on" : ""}`} data-on={on ? "on" : "off"}>
            <span className="ld-fy-toggle__knob" />
        </div>
    );
}

export function FlBack({ top = 62 }: { top?: number }) {
    return (
        <GlassCircle left={16} size={44} top={top}>
            <svg fill="none" height="18" viewBox="0 0 12 20" width="11">
                <path
                    d="M10 2 2 10l8 8"
                    stroke="var(--glass-ink)"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2.2"
                />
            </svg>
        </GlassCircle>
    );
}

export function FlTitle({ children, top = 78 }: { children: string; top?: number }) {
    return (
        <div className="ld-fl-title" style={{ top }}>
            <SystemText size={17} weight={590}>
                {children}
            </SystemText>
        </div>
    );
}

export function FlEyebrow({ children, style }: { children: ReactNode; style?: CSSProperties }) {
    return (
        <span className="ld-fl-eyebrow" style={style}>
            {children}
        </span>
    );
}

export function FlLogRow({
    amount,
    className,
    color,
    icon,
    income = false,
    logo,
    name,
    style,
    tag,
    time,
}: {
    amount: string;
    className?: string;
    color: string;
    icon: string;
    income?: boolean;
    logo?: string | null;
    name: string;
    style?: CSSProperties;
    tag?: string;
    time: string;
}) {
    return (
        <div className={`ld-fl-logrow${className ? ` ${className}` : ""}`} style={style}>
            <CategoryIconTile color={color} icon={icon} logo={logo ?? null} radius={10} size={34} />
            <div className="ld-fl-logrow-main">
                <span className="ld-fl-logrow-name">{name}</span>
                <span className="ld-fl-logrow-time">{time}</span>
            </div>
            <div className="ld-fl-logrow-end">
                <span className="ld-fl-logrow-amount" data-income={income ? "" : undefined}>
                    {amount}
                </span>
                {tag ? <span className="ld-fl-tag">{tag}</span> : null}
            </div>
        </div>
    );
}

export function FlDayHeader({ label, total }: { label: string; total: string }) {
    return (
        <div className="ld-fl-dayhead">
            <span className="ld-fl-dayhead-label">{label}</span>
            <span className="ld-fl-dayhead-total">{total}</span>
        </div>
    );
}

export function FlCard({ children, style }: { children: ReactNode; style?: CSSProperties }) {
    return (
        <div className="ld-fl-card" style={style}>
            {children}
        </div>
    );
}

export function FlCheck({ size = 26 }: { size?: number }) {
    return (
        <svg className="ld-fl-check" height={size} viewBox="0 0 24 24" width={size}>
            <path
                d="M5 12.5 9.5 17 19 7.5"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2.6"
            />
        </svg>
    );
}

export function FlGoalRing({ percent, size = 176 }: { percent: number; size?: number }) {
    const stroke = 14;
    const radius = (size - stroke) / 2;
    const circumference = 2 * Math.PI * radius;
    const dash = circumference * (1 - percent / 100);
    return (
        <svg className="ld-fl-ring" height={size} viewBox={`0 0 ${size} ${size}`} width={size}>
            <circle cx={size / 2} cy={size / 2} fill="none" r={radius} stroke="var(--border)" strokeWidth={stroke} />
            <circle
                className="ld-fl-ring-fill"
                cx={size / 2}
                cy={size / 2}
                fill="none"
                r={radius}
                stroke="var(--tint)"
                strokeDasharray={circumference}
                strokeDashoffset={dash}
                strokeLinecap="round"
                strokeWidth={stroke}
                style={vars({ "--ld-fl-circ": `${circumference}px`, "--ld-fl-dash": `${dash}px` })}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
        </svg>
    );
}

export function FlSeg({ options }: { options: readonly { active: boolean; label: string }[] }) {
    return (
        <div className="ld-fl-seg" style={{ marginTop: 0 }}>
            {options.map((option) => (
                <span data-on={option.active ? "" : undefined} key={option.label}>
                    {option.label}
                </span>
            ))}
        </div>
    );
}
