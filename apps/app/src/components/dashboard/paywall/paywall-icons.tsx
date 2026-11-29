import { useId } from "react";
import type { ReactElement } from "react";

export type FeatureIconName = "autolog" | "bank" | "captures" | "currencies" | "keeps" | "stop" | "sync";

// The mock's own palette, fixed in light and dark, so the band art reads the same in both themes.
const CREAM = "#FFFDF8";
const CREAM_DEEP = "#E6DFCF";
const CREAM_SHADOW = "#C9C1AC";
const INK = "#17150F";
const INK_HI = "#3B352A";
const RED = "#D4421F";
const RED_DEEP = "#8E2412";
const RED_HI = "#F5744A";
const RED_LO = "#B3301A";
const CARD_SHADOW = "#7A1C0B";
const CARD_GOLD = "#F4E6B4";
const CARD_GOLD_LINE = "#A98A3F";
const BOLT = "M11.5 1 3 12h6l-1 7 9-12h-6z";
const RECEIPT = "M7 3h19v32.6l-3.17-2.6-3.17 2.6-3.16-2.6-3.17 2.6-3.16-2.6-3.17 2.6z";
const RECEIPT_SHADOW = "M8.6 4.4h19v32.6l-3.17-2.6-3.17 2.6-3.16-2.6-3.17 2.6-3.16-2.6-3.17 2.6z";
const WASH = 0.5;
const FAINT = 0.35;
const STRONG = 0.75;

function useGradientId() {
    return useId().replaceAll(/[^a-zA-Z0-9]/g, "");
}

function Gradients({ id }: { id: string }) {
    return (
        <defs>
            <linearGradient id={`${id}-cream`} x1="0" x2="1" y1="0" y2="1">
                <stop offset="0" stopColor={CREAM} />
                <stop offset="1" stopColor={CREAM_DEEP} />
            </linearGradient>
            <linearGradient id={`${id}-ink`} x1="0" x2="1" y1="0" y2="1">
                <stop offset="0" stopColor={INK_HI} />
                <stop offset="1" stopColor={INK} />
            </linearGradient>
            <linearGradient id={`${id}-red`} x1="0" x2="1" y1="0" y2="1">
                <stop offset="0" stopColor={RED_HI} />
                <stop offset="0.55" stopColor={RED} />
                <stop offset="1" stopColor={RED_LO} />
            </linearGradient>
            <linearGradient id={`${id}-shine`} x1="0" x2="1" y1="0" y2="0">
                <stop offset="0" stopColor="#FFFFFF" stopOpacity={0} />
                <stop offset="0.5" stopColor="#FFFFFF" stopOpacity={0.38} />
                <stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
            </linearGradient>
        </defs>
    );
}

function RedCoin({ cx, cy, id, r }: { cx: number; cy: number; id: string; r: number }) {
    return (
        <>
            <circle cx={cx + 0.4} cy={cy + 0.8} fill={RED_DEEP} r={r} />
            <circle cx={cx} cy={cy} fill={`url(#${id}-red)`} r={r} />
        </>
    );
}

function SyncBody({ id }: { id: string }) {
    return (
        <g>
            <rect fill={CREAM_SHADOW} height={27} rx={4.5} width={16} x={17.2} y={3.6} />
            <rect fill={`url(#${id}-cream)`} height={27} rx={4.5} width={16} x={16} y={2} />
            <rect fill={`url(#${id}-ink)`} height={22} rx={2.6} width={12} x={18} y={4.5} />
            <rect fill={CREAM_SHADOW} height={28} rx={5} width={17} x={6.4} y={10.6} />
            <rect fill={`url(#${id}-cream)`} height={28} rx={5} width={17} x={5} y={9} />
            <rect fill={`url(#${id}-ink)`} height={22.6} rx={2.9} width={12.6} x={7.2} y={11.6} />
            <rect fill={CREAM} height={2.2} opacity={0.85} rx={1.1} width={7} x={9.5} y={15} />
            <rect fill={CREAM} height={2.2} opacity={WASH} rx={1.1} width={5} x={9.5} y={19} />
            <RedCoin cx={30} cy={27.7} id={id} r={8.6} />
            <path
                d="M26.2 26.5h8m-2.6-3 2.6 3-2.6 3M34.2 29.8h-8m2.6-3-2.6 3 2.6 3"
                fill="none"
                stroke={CREAM}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.7}
                transform="translate(0 -.3)"
            />
        </g>
    );
}

function AutologBody({ id }: { id: string }) {
    return (
        <g>
            <rect fill={CREAM_SHADOW} height={22} rx={6} width={33} x={4.4} y={9.6} />
            <rect fill={`url(#${id}-cream)`} height={22} rx={6} width={33} x={3} y={8} />
            <rect fill={`url(#${id}-ink)`} height={8} rx={2.4} width={8} x={7.5} y={12.5} />
            <rect fill={`url(#${id}-ink)`} height={2.4} opacity={STRONG} rx={1.2} width={13} x={18.5} y={13} />
            <rect fill={`url(#${id}-ink)`} height={2.4} opacity={FAINT} rx={1.2} width={9} x={18.5} y={18.4} />
            <RedCoin cx={29} cy={28.4} id={id} r={9} />
            <g transform="translate(22.6 22) scale(0.64)">
                <path d={BOLT} fill={CREAM} stroke={CREAM} strokeLinejoin="round" strokeWidth={1} />
            </g>
        </g>
    );
}

function ReceiptBody({ id }: { id: string }) {
    return (
        <g>
            <path d={RECEIPT_SHADOW} fill={CREAM_SHADOW} />
            <path d={RECEIPT} fill={`url(#${id}-cream)`} />
            <rect fill={`url(#${id}-ink)`} height={2.3} opacity={STRONG} rx={1.15} width={8} x={10.5} y={8} />
            <rect fill={`url(#${id}-ink)`} height={2.3} opacity={FAINT} rx={1.15} width={12} x={10.5} y={13} />
            <rect fill={`url(#${id}-ink)`} height={2.3} opacity={FAINT} rx={1.15} width={9} x={10.5} y={18} />
            <rect fill={RED} height={3.2} rx={1.6} width={7} x={10.5} y={24} />
        </g>
    );
}

function CapturesBody({ id }: { id: string }) {
    return (
        <g>
            <ReceiptBody id={id} />
            <RedCoin cx={29.6} cy={28.7} id={id} r={8.8} />
            <circle cx={29.6} cy={28.7} fill={CREAM} r={5} />
            <circle cx={29.6} cy={28.7} fill={`url(#${id}-ink)`} r={3.1} />
            <circle cx={28.6} cy={27.7} fill={CREAM} opacity={0.8} r={0.9} />
        </g>
    );
}

function CurrenciesBody({ id }: { id: string }) {
    return (
        <g>
            <circle cx={15} cy={16.6} fill={CREAM_SHADOW} r={12} />
            <circle cx={14.4} cy={15} fill={`url(#${id}-cream)`} r={12} />
            <circle cx={14.4} cy={15} fill="none" r={9} stroke="#D6CFBC" strokeWidth={1} />
            <text fill={`url(#${id}-ink)`} fontSize={15} fontWeight={800} textAnchor="middle" x={14.4} y={20.6}>
                $
            </text>
            <RedCoin cx={27} cy={26.8} id={id} r={10.6} />
            <circle cx={27} cy={26.8} fill="none" r={7.8} stroke={CREAM} strokeOpacity={0.35} strokeWidth={1} />
            <text fill={CREAM} fontSize={14} fontWeight={800} textAnchor="middle" x={27} y={32}>
                €
            </text>
        </g>
    );
}

function BankBody({ id }: { id: string }) {
    return (
        <g>
            <polygon fill={CREAM_SHADOW} points="2,27 20,37 38,27 38,30.5 20,40.5 2,30.5" />
            <polygon
                fill={`url(#${id}-cream)`}
                points="2,27 20,17 38,27 20,37"
                stroke={`url(#${id}-cream)`}
                strokeLinejoin="round"
                strokeWidth={2}
            />
            <g transform="rotate(-9 20 17)">
                <rect fill={CARD_SHADOW} height={21} rx={4.2} width={33} x={3.5} y={6.6} />
                <rect fill={`url(#${id}-red)`} height={21} rx={4.2} width={33} x={3.5} y={5} />
                <rect
                    fill={`url(#${id}-shine)`}
                    height={21}
                    opacity={0.7}
                    rx={4.2}
                    transform="skewX(-20) translate(6 0)"
                    width={33}
                    x={3.5}
                    y={5}
                />
                <rect fill={CARD_GOLD} height={5.8} rx={1.6} width={7.6} x={7.5} y={10.6} />
                <path d="M7.5 13.5h7.6M11.3 10.6v5.8" fill="none" stroke={CARD_GOLD_LINE} strokeWidth={0.7} />
                <rect fill={CREAM} height={1.8} opacity={0.8} rx={0.9} width={13} x={7.5} y={20.2} />
                <circle cx={31.4} cy={21} fill={CREAM} r={2.2} />
            </g>
        </g>
    );
}

function KeepsBody({ id }: { id: string }) {
    return (
        <g>
            <ReceiptBody id={id} />
            <RedCoin cx={29.6} cy={28.7} id={id} r={8.8} />
            <path
                d="M25.6 28.8l2.9 2.9 5.3-5.3"
                fill="none"
                stroke={CREAM}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2.1}
            />
        </g>
    );
}

function StopBody({ id }: { id: string }) {
    return (
        <g>
            <ReceiptBody id={id} />
            <RedCoin cx={29.6} cy={28.7} id={id} r={8.8} />
            <path d="M25.4 28.7h8.4" fill="none" stroke={CREAM} strokeLinecap="round" strokeWidth={2.1} />
        </g>
    );
}

const BODIES = {
    autolog: AutologBody,
    bank: BankBody,
    captures: CapturesBody,
    currencies: CurrenciesBody,
    keeps: KeepsBody,
    stop: StopBody,
    sync: SyncBody,
} as const satisfies Record<FeatureIconName, (props: { id: string }) => ReactElement>;

export function FeatureIcon({ name, size }: { name: FeatureIconName; size: number }) {
    const id = useGradientId();
    const Body = BODIES[name];
    return (
        <svg aria-hidden="true" height={size} viewBox="0 0 40 40" width={size}>
            <Gradients id={id} />
            <Body id={id} />
        </svg>
    );
}

/** The on-tint bolt that opens the band. */
export function BandBolt() {
    return (
        <span className="bg-primary-foreground text-app-tint flex size-6 items-center justify-center rounded-full">
            <svg aria-hidden="true" height={13} viewBox="0 0 20 20" width={13}>
                <path d={BOLT} fill="currentColor" />
            </svg>
        </span>
    );
}

/** The red sync arrows riding Ori's shoulder on the Pro tier. */
export function StickerSync({ size }: { size: number }) {
    const id = useGradientId();
    return (
        <svg aria-hidden="true" height={size} viewBox="0 0 70 70" width={size}>
            <Gradients id={id} />
            <circle cx={35} cy={36} fill={INK} opacity={0.25} r={31} />
            <circle cx={35} cy={34} fill={RED_DEEP} r={31} />
            <circle cx={34.2} cy={33} fill={`url(#${id}-red)`} r={31} />
            <path
                d="M20 30h28m-8-9 8 9-8 9M50 41H22"
                fill="none"
                stroke={CREAM}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={4}
                transform="translate(-1 -1.5)"
            />
        </svg>
    );
}

/** The red bank card riding Ori's shoulder on the Pro + Banking tier. */
export function StickerCard({ height, width }: { height: number; width: number }) {
    const id = useGradientId();
    return (
        <svg aria-hidden="true" height={height} viewBox="0 0 84 64" width={width}>
            <Gradients id={id} />
            <g transform="rotate(-10 42 32)">
                <rect fill={CARD_SHADOW} height={42} rx={9} width={66} x={6} y={14} />
                <rect fill={`url(#${id}-red)`} height={42} rx={9} width={66} x={6} y={11} />
                <rect
                    fill={`url(#${id}-shine)`}
                    height={42}
                    opacity={0.7}
                    rx={9}
                    transform="skewX(-20) translate(12 0)"
                    width={66}
                    x={6}
                    y={11}
                />
                <rect fill={CARD_GOLD} height={10.5} rx={3} width={14} x={14} y={20} />
                <path d="M14 25.2h14M21 20v10.5" fill="none" stroke={CARD_GOLD_LINE} strokeWidth={1} />
                <rect fill={CREAM} height={3.6} opacity={0.85} rx={1.8} width={30} x={14} y={40} />
                <circle cx={62} cy={43} fill={CREAM} r={4} />
            </g>
        </svg>
    );
}
