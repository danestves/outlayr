import { useId } from "react";
import type { ReactElement } from "react";
import Svg, { Circle, Defs, G, LinearGradient, Path, Polygon, Rect, Stop, Text as SvgText } from "react-native-svg";

import { PAYWALL } from "./paywall-palette";

export type FeatureIconName = "sync" | "autolog" | "captures" | "currencies" | "bank" | "keeps" | "stop";

// The mock's set 1 "Objects": a cream object with an ink screen and one red badge, all dropped
// shadows drawn by hand because react-native-svg has no feDropShadow.
const BOLT = "M11.5 1 3 12h6l-1 7 9-12h-6z";
const RECEIPT = "M7 3h19v32.6l-3.17-2.6-3.17 2.6-3.16-2.6-3.17 2.6-3.16-2.6-3.17 2.6z";
const RECEIPT_SHADOW = "M8.6 4.4h19v32.6l-3.17-2.6-3.17 2.6-3.16-2.6-3.17 2.6-3.16-2.6-3.17 2.6z";
const CARD_SHADOW = "#7A1C0B";
const CARD_GOLD = "#F4E6B4";
const CARD_GOLD_LINE = "#A98A3F";
const WASH = 0.5;
const FAINT = 0.35;
const STRONG = 0.75;

function useGradientIds() {
    return useId().replaceAll(/[^a-zA-Z0-9]/g, "");
}

function Gradients({ id }: { id: string }) {
    return (
        <Defs>
            <LinearGradient id={`${id}-cream`} x1="0" x2="1" y1="0" y2="1">
                <Stop offset="0" stopColor={PAYWALL.cream} />
                <Stop offset="1" stopColor={PAYWALL.creamDeep} />
            </LinearGradient>
            <LinearGradient id={`${id}-ink`} x1="0" x2="1" y1="0" y2="1">
                <Stop offset="0" stopColor={PAYWALL.inkHi} />
                <Stop offset="1" stopColor={PAYWALL.ink} />
            </LinearGradient>
            <LinearGradient id={`${id}-red`} x1="0" x2="1" y1="0" y2="1">
                <Stop offset="0" stopColor={PAYWALL.redHi} />
                <Stop offset="0.55" stopColor={PAYWALL.red} />
                <Stop offset="1" stopColor={PAYWALL.redLo} />
            </LinearGradient>
            <LinearGradient id={`${id}-shine`} x1="0" x2="1" y1="0" y2="0">
                <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0} />
                <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity={0.38} />
                <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
            </LinearGradient>
        </Defs>
    );
}

function RedCoin({ cx, cy, id, r }: { cx: number; cy: number; id: string; r: number }) {
    return (
        <>
            <Circle cx={cx + 0.4} cy={cy + 0.8} fill={PAYWALL.redDeep} r={r} />
            <Circle cx={cx} cy={cy} fill={`url(#${id}-red)`} r={r} />
        </>
    );
}

function SyncBody({ id }: { id: string }) {
    return (
        <G>
            <Rect fill={PAYWALL.creamShadow} height={27} rx={4.5} width={16} x={17.2} y={3.6} />
            <Rect fill={`url(#${id}-cream)`} height={27} rx={4.5} width={16} x={16} y={2} />
            <Rect fill={`url(#${id}-ink)`} height={22} rx={2.6} width={12} x={18} y={4.5} />
            <Rect fill={PAYWALL.creamShadow} height={28} rx={5} width={17} x={6.4} y={10.6} />
            <Rect fill={`url(#${id}-cream)`} height={28} rx={5} width={17} x={5} y={9} />
            <Rect fill={`url(#${id}-ink)`} height={22.6} rx={2.9} width={12.6} x={7.2} y={11.6} />
            <Rect fill={PAYWALL.cream} height={2.2} opacity={0.85} rx={1.1} width={7} x={9.5} y={15} />
            <Rect fill={PAYWALL.cream} height={2.2} opacity={WASH} rx={1.1} width={5} x={9.5} y={19} />
            <RedCoin cx={30} cy={27.7} id={id} r={8.6} />
            <Path
                d="M26.2 26.5h8m-2.6-3 2.6 3-2.6 3M34.2 29.8h-8m2.6-3-2.6 3 2.6 3"
                fill="none"
                stroke={PAYWALL.cream}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.7}
                transform="translate(0 -.3)"
            />
        </G>
    );
}

function AutologBody({ id }: { id: string }) {
    return (
        <G>
            <Rect fill={PAYWALL.creamShadow} height={22} rx={6} width={33} x={4.4} y={9.6} />
            <Rect fill={`url(#${id}-cream)`} height={22} rx={6} width={33} x={3} y={8} />
            <Rect fill={`url(#${id}-ink)`} height={8} rx={2.4} width={8} x={7.5} y={12.5} />
            <Rect fill={`url(#${id}-ink)`} height={2.4} opacity={STRONG} rx={1.2} width={13} x={18.5} y={13} />
            <Rect fill={`url(#${id}-ink)`} height={2.4} opacity={FAINT} rx={1.2} width={9} x={18.5} y={18.4} />
            <RedCoin cx={29} cy={28.4} id={id} r={9} />
            <G transform="translate(22.6 22) scale(0.64)">
                <Path d={BOLT} fill={PAYWALL.cream} stroke={PAYWALL.cream} strokeLinejoin="round" strokeWidth={1} />
            </G>
        </G>
    );
}

function ReceiptBody({ id }: { id: string }) {
    return (
        <G>
            <Path d={RECEIPT_SHADOW} fill={PAYWALL.creamShadow} />
            <Path d={RECEIPT} fill={`url(#${id}-cream)`} />
            <Rect fill={`url(#${id}-ink)`} height={2.3} opacity={STRONG} rx={1.15} width={8} x={10.5} y={8} />
            <Rect fill={`url(#${id}-ink)`} height={2.3} opacity={FAINT} rx={1.15} width={12} x={10.5} y={13} />
            <Rect fill={`url(#${id}-ink)`} height={2.3} opacity={FAINT} rx={1.15} width={9} x={10.5} y={18} />
            <Rect fill={PAYWALL.red} height={3.2} rx={1.6} width={7} x={10.5} y={24} />
        </G>
    );
}

function CapturesBody({ id }: { id: string }) {
    return (
        <G>
            <ReceiptBody id={id} />
            <RedCoin cx={29.6} cy={28.7} id={id} r={8.8} />
            <Circle cx={29.6} cy={28.7} fill={PAYWALL.cream} r={5} />
            <Circle cx={29.6} cy={28.7} fill={`url(#${id}-ink)`} r={3.1} />
            <Circle cx={28.6} cy={27.7} fill={PAYWALL.cream} opacity={0.8} r={0.9} />
        </G>
    );
}

function CurrenciesBody({ id }: { id: string }) {
    return (
        <G>
            <Circle cx={15} cy={16.6} fill={PAYWALL.creamShadow} r={12} />
            <Circle cx={14.4} cy={15} fill={`url(#${id}-cream)`} r={12} />
            <Circle cx={14.4} cy={15} fill="none" r={9} stroke="#D6CFBC" strokeWidth={1} />
            <SvgText fill={`url(#${id}-ink)`} fontSize={15} fontWeight="800" textAnchor="middle" x={14.4} y={20.6}>
                $
            </SvgText>
            <RedCoin cx={27} cy={26.8} id={id} r={10.6} />
            <Circle cx={27} cy={26.8} fill="none" r={7.8} stroke={PAYWALL.cream} strokeOpacity={0.35} strokeWidth={1} />
            <SvgText fill={PAYWALL.cream} fontSize={14} fontWeight="800" textAnchor="middle" x={27} y={32}>
                €
            </SvgText>
        </G>
    );
}

function BankBody({ id }: { id: string }) {
    return (
        <G>
            <Polygon fill={PAYWALL.creamShadow} points="2,27 20,37 38,27 38,30.5 20,40.5 2,30.5" />
            <Polygon
                fill={`url(#${id}-cream)`}
                points="2,27 20,17 38,27 20,37"
                stroke={`url(#${id}-cream)`}
                strokeLinejoin="round"
                strokeWidth={2}
            />
            <G transform="rotate(-9 20 17)">
                <Rect fill={CARD_SHADOW} height={21} rx={4.2} width={33} x={3.5} y={6.6} />
                <Rect fill={`url(#${id}-red)`} height={21} rx={4.2} width={33} x={3.5} y={5} />
                <Rect
                    fill={`url(#${id}-shine)`}
                    height={21}
                    opacity={0.7}
                    rx={4.2}
                    transform="skewX(-20) translate(6 0)"
                    width={33}
                    x={3.5}
                    y={5}
                />
                <Rect fill={CARD_GOLD} height={5.8} rx={1.6} width={7.6} x={7.5} y={10.6} />
                <Path d="M7.5 13.5h7.6M11.3 10.6v5.8" fill="none" stroke={CARD_GOLD_LINE} strokeWidth={0.7} />
                <Rect fill={PAYWALL.cream} height={1.8} opacity={0.8} rx={0.9} width={13} x={7.5} y={20.2} />
                <Circle cx={31.4} cy={21} fill={PAYWALL.cream} r={2.2} />
            </G>
        </G>
    );
}

function KeepsBody({ id }: { id: string }) {
    return (
        <G>
            <ReceiptBody id={id} />
            <RedCoin cx={29.6} cy={28.7} id={id} r={8.8} />
            <Path
                d="M25.6 28.8l2.9 2.9 5.3-5.3"
                fill="none"
                stroke={PAYWALL.cream}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2.1}
            />
        </G>
    );
}

function StopBody({ id }: { id: string }) {
    return (
        <G>
            <ReceiptBody id={id} />
            <RedCoin cx={29.6} cy={28.7} id={id} r={8.8} />
            <Path d="M25.4 28.7h8.4" fill="none" stroke={PAYWALL.cream} strokeLinecap="round" strokeWidth={2.1} />
        </G>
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
    const id = useGradientIds();
    const Body = BODIES[name];
    return (
        <Svg height={size} viewBox="0 0 40 40" width={size}>
            <Gradients id={id} />
            <Body id={id} />
        </Svg>
    );
}

/** The orange bolt in an ink circle that opens the band. */
export function BoltMark({ size }: { size: number }) {
    return (
        <Svg height={size} viewBox="0 0 26 26" width={size}>
            <Circle cx={13} cy={13} fill={PAYWALL.ink} r={13} />
            <G transform="translate(4.4 4.4) scale(0.86)">
                <Path d={BOLT} fill={PAYWALL.orange} />
            </G>
        </Svg>
    );
}

/** The orange check on a selected tier tile. */
export function TileCheck({ size }: { size: number }) {
    return (
        <Svg height={size} viewBox="0 0 24 24" width={size}>
            <Circle cx={12} cy={12} fill={PAYWALL.orange} r={12} />
            <Path
                d="M6.8 12.3l3.1 3.1 7-7"
                fill="none"
                stroke={PAYWALL.ink}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2.1}
            />
        </Svg>
    );
}

/** The red sync arrows riding Ori's shoulder on the Pro tier. */
export function StickerSync({ size }: { size: number }) {
    const id = useGradientIds();
    return (
        <Svg height={size} viewBox="0 0 70 70" width={size}>
            <Gradients id={id} />
            <Circle cx={35} cy={36} fill={PAYWALL.ink} opacity={0.25} r={31} />
            <Circle cx={35} cy={34} fill={PAYWALL.redDeep} r={31} />
            <Circle cx={34.2} cy={33} fill={`url(#${id}-red)`} r={31} />
            <Path
                d="M20 30h28m-8-9 8 9-8 9M50 41H22"
                fill="none"
                stroke={PAYWALL.cream}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={4}
                transform="translate(-1 -1.5)"
            />
        </Svg>
    );
}

/** The red bank card riding Ori's shoulder on the Pro + Banking tier. */
export function StickerCard() {
    const id = useGradientIds();
    return (
        <Svg height={64} viewBox="0 0 84 64" width={84}>
            <Gradients id={id} />
            <G transform="rotate(-10 42 32)">
                <Rect fill={CARD_SHADOW} height={42} rx={9} width={66} x={6} y={14} />
                <Rect fill={`url(#${id}-red)`} height={42} rx={9} width={66} x={6} y={11} />
                <Rect
                    fill={`url(#${id}-shine)`}
                    height={42}
                    opacity={0.7}
                    rx={9}
                    transform="skewX(-20) translate(12 0)"
                    width={66}
                    x={6}
                    y={11}
                />
                <Rect fill={CARD_GOLD} height={10.5} rx={3} width={14} x={14} y={20} />
                <Path d="M14 25.2h14M21 20v10.5" fill="none" stroke={CARD_GOLD_LINE} strokeWidth={1} />
                <Rect fill={PAYWALL.cream} height={3.6} opacity={0.85} rx={1.8} width={30} x={14} y={40} />
                <Circle cx={62} cy={43} fill={PAYWALL.cream} r={4} />
            </G>
        </Svg>
    );
}
