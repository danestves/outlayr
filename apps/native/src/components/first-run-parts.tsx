import { Stack } from "expo-router";
import { Button } from "panelui-native/components/button";
import { createContext, use } from "react";
import type { ReactNode } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
import Animated, {
    createAnimatedComponent,
    Easing,
    useAnimatedProps,
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { useCSSVariable } from "uniwind";

import { LARGEST_STANDARD_FONT_SCALE } from "@/hooks/use-accessibility-text-size";
import { useOnChange, useOnMount } from "@/lib/lifecycle";
import { useIsDark } from "@/theme/use-is-dark";

import { EASE_OUT } from "./first-run-motion";
import type { OriPose } from "./ori";
import { Text } from "./text";

// On short Android phones the three-button bar leaves no room for the keypad,
// so the step's spacing tightens.
export const AsideShownContext = createContext(false);

/** Step art that the receipt column already draws on a roomy landscape iPad. */
export function UnlessAside({ children }: { children: ReactNode }) {
    return use(AsideShownContext) ? null : children;
}

export const SHORT_SCREEN_HEIGHT = 700;

// Four 56dp Android keys and their gaps: past that the room goes to the step, so the keys stay by the thumb.
export const FIRST_RUN_KEYPAD = "android:max-h-62 android:grow";

const AnimatedPath = createAnimatedComponent(Path);

const SMILE_PATH = "M2 3 Q64 17 126 3";
const SMILE_WIDTH = 128;
const SMILE_HEIGHT = 14;
const SMILE_STROKE = 3;
const SMILE_MS = 500;
const SMILE_EASE = Easing.inOut(Easing.cubic);
let smileShown = 0;

function smileLength(): number {
    const from = { x: 2, y: 3 };
    const control = { x: 64, y: 17 };
    const to = { x: 126, y: 3 };
    const point = (t: number) => ({
        x: (1 - t) ** 2 * from.x + 2 * (1 - t) * t * control.x + t ** 2 * to.x,
        y: (1 - t) ** 2 * from.y + 2 * (1 - t) * t * control.y + t ** 2 * to.y,
    });
    let total = 0;
    let previous = point(0);
    for (let step = 1; step <= 96; step += 1) {
        const next = point(step / 96);
        total += Math.hypot(next.x - previous.x, next.y - previous.y);
        previous = next;
    }
    return total;
}

const SMILE_LENGTH = smileLength();

/** The step's arc sits in the OS header, beside its own back button. */
export function SmileProgress({ value }: { value: number }) {
    const reduced = useReducedMotion();
    const target = Math.min(Math.max(value, 0), 1);
    // SAFETY: both are declared in global.css for both schemes, so they always resolve.
    const [rule, vermilion] = useCSSVariable(["--color-fr-rule", "--color-fr-vermilion"]) as [string, string];
    const draw = useSharedValue(reduced ? target : Math.min(smileShown, target));

    useOnMount(() => {
        smileShown = target;
        if (!reduced) {
            draw.set(withTiming(target, { duration: SMILE_MS, easing: SMILE_EASE }));
        }
    });
    useOnChange([target, reduced], ([next, still]) => {
        smileShown = next;
        draw.set(still ? next : withTiming(next, { duration: SMILE_MS, easing: SMILE_EASE }));
    });

    const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: SMILE_LENGTH * (1 - draw.get()) }));

    return (
        <View
            accessibilityRole="progressbar"
            accessibilityValue={{ max: 1, min: 0, now: target }}
            style={{ height: SMILE_HEIGHT, width: SMILE_WIDTH }}
        >
            <Svg height={SMILE_HEIGHT} viewBox={`0 0 ${SMILE_WIDTH} ${SMILE_HEIGHT}`} width={SMILE_WIDTH}>
                <Path d={SMILE_PATH} fill="none" stroke={rule} strokeLinecap="round" strokeWidth={SMILE_STROKE} />
                <AnimatedPath
                    animatedProps={animatedProps}
                    d={SMILE_PATH}
                    fill="none"
                    stroke={vermilion}
                    strokeDasharray={[SMILE_LENGTH, SMILE_LENGTH]}
                    strokeLinecap="round"
                    strokeWidth={SMILE_STROKE}
                />
            </Svg>
        </View>
    );
}

const GLOW_HEIGHT = 420;
const GLOW_TOP = "#EDAE3C";
const GLOW_MID = "#C2371B";

/** A static wash of the icon's own amber, brighter in light where the paper would otherwise stay flat. */
export function FirstRunGlow() {
    const dark = useIsDark();
    const opacity = dark ? 0.5 : 1;
    return (
        <View
            pointerEvents="none"
            style={{ height: GLOW_HEIGHT, left: "-10%", position: "absolute", right: "-10%", top: 0 }}
        >
            <Svg height={GLOW_HEIGHT} width="100%">
                <Defs>
                    <RadialGradient cx="50%" cy="0%" id="first-run-glow" rx="60%" ry="45%">
                        <Stop offset="0" stopColor={GLOW_TOP} stopOpacity={0.34 * opacity} />
                        <Stop offset="0.5" stopColor={GLOW_MID} stopOpacity={0.1 * opacity} />
                        <Stop offset="1" stopColor={GLOW_MID} stopOpacity={0} />
                    </RadialGradient>
                </Defs>
                <Rect fill="url(#first-run-glow)" height={GLOW_HEIGHT} width="100%" />
            </Svg>
        </View>
    );
}

export interface FirstRunAction {
    disabled?: boolean;
    label: string;
    onPress: () => void;
}

export interface FirstRunSkip {
    label: string;
    onPress: () => void;
}

export interface FirstRunLink {
    label: string;
    onPress: () => void;
}

export type FirstRunLayout = "cover" | "stage" | "beside" | "plain";

export interface FirstRunOri {
    hop?: number;
    onPress?: () => void;
    pose: OriPose;
    wave?: boolean;
}

export interface FirstRunProps {
    action?: FirstRunAction;
    /** Shown in place of Ori and the head in the landscape split's left column on roomy screens. */
    aside?: ReactNode;
    body?: string;
    children?: ReactNode;
    /** A quiet line the cover layout draws under Ori, above the title. */
    coverLine?: ReactNode;
    /** Shown above the buttons, or in space reserved below them, so it never moves them under the thumb. */
    error?: string | null;
    footerHidden?: boolean;
    footnote?: ReactNode;
    layout?: FirstRunLayout;
    /** Ghost buttons stacked under the action. */
    links?: readonly FirstRunLink[];
    ori?: FirstRunOri;
    progress?: number;
    skip?: FirstRunSkip;
    /** The children bring their own entrances, row by row. */
    staggered?: boolean;
    /** Left out by the plan, whose receipt is its own heading. */
    title?: string;
}

export const STEP_TITLE_CLASS =
    "font-sans-semibold text-fr-ink text-center text-[28px] leading-[33px] tracking-[-0.5px]";
export const STEP_TITLE_LEFT_CLASS = "font-sans-semibold text-fr-ink text-[28px] leading-[33px] tracking-[-0.5px]";
export const COVER_TITLE_CLASS =
    "font-sans-semibold text-fr-ink text-center text-[36px] leading-[42px] tracking-[-0.5px]";
export const STEP_TITLE_LEADING = 33;
export const COVER_TITLE_LEADING = 42;
export const WIDE_TITLE_CLASS = "font-sans-semibold text-fr-ink text-[34px] leading-[40px] tracking-[-0.5px]";

const DISABLED_OPACITY = 0.35;

export function InkButton({ action }: { action: FirstRunAction }) {
    const reduced = useReducedMotion();
    const disabled = action.disabled === true;
    const shade = useSharedValue(disabled ? DISABLED_OPACITY : 1);
    useOnChange([disabled], ([off]) => {
        shade.set(withTiming(off ? DISABLED_OPACITY : 1, { duration: 180, easing: EASE_OUT }));
    });
    const shadeStyle = useAnimatedStyle(() => ({ opacity: shade.get() }));

    return (
        <Animated.View style={shadeStyle}>
            <Button
                className="bg-fr-ink rounded-full border-0 opacity-100 shadow-none"
                disabled={disabled}
                fullWidth
                onPress={action.onPress}
                pressScale={reduced ? 1 : undefined}
                size="lg"
            >
                <Text
                    className="font-sans-semibold text-body text-fr-ground text-center"
                    maxFontSizeMultiplier={LARGEST_STANDARD_FONT_SCALE}
                >
                    {action.label}
                </Text>
            </Button>
        </Animated.View>
    );
}

function GhostButton({ label, onPress }: FirstRunLink) {
    const reduced = useReducedMotion();
    return (
        <Button
            className="rounded-full"
            fullWidth
            onPress={onPress}
            pressScale={reduced ? 1 : undefined}
            size="md"
            variant="ghost"
        >
            <Text
                className="font-sans-medium text-body text-fr-ink text-center"
                maxFontSizeMultiplier={LARGEST_STANDARD_FONT_SCALE}
            >
                {label}
            </Text>
        </Button>
    );
}

export function ErrorLine({ compact, error }: { compact: boolean; error: string | null | undefined }) {
    if (error === undefined || (compact && !error)) {
        return null;
    }
    return (
        <View className={`justify-start ${compact ? "pt-1" : "min-h-9 pt-2"}`}>
            {error ? (
                <Text
                    accessibilityLiveRegion="polite"
                    className="text-danger text-subtitle text-center leading-snug"
                    role="alert"
                >
                    {error}
                </Text>
            ) : null}
        </View>
    );
}

export function Footer({
    footerHidden,
    footnote,
    links,
    skip,
}: {
    footerHidden: boolean;
    footnote?: ReactNode;
    links?: readonly FirstRunLink[];
    skip?: FirstRunSkip;
}) {
    const ghosts = skip ? [skip, ...(links ?? [])] : (links ?? []);
    return (
        <View
            accessibilityElementsHidden={footerHidden}
            className={footerHidden ? "opacity-0" : undefined}
            importantForAccessibility={footerHidden ? "no-hide-descendants" : "auto"}
            pointerEvents={footerHidden ? "none" : "auto"}
        >
            {ghosts.length > 0 ? (
                <View className={footnote ? "pt-1" : "-mb-2 pt-1"}>
                    {ghosts.map((ghost) => (
                        <GhostButton key={ghost.label} {...ghost} />
                    ))}
                </View>
            ) : null}
            {/* Padding on the Text itself would shift its links' tap areas off the drawn words. */}
            {footnote ? (
                <View className="pt-3">
                    <Text className="text-footnote text-fr-muted text-center">{footnote}</Text>
                </View>
            ) : null}
        </View>
    );
}

export function Title({ className, leading, title }: { className: string; leading?: number; title: string }) {
    const { fontScale } = useWindowDimensions();
    // Android scales the line height by the whole font scale, past the cap on the glyphs.
    const overscaled = Platform.OS === "android" && leading !== undefined && fontScale > LARGEST_STANDARD_FONT_SCALE;
    return (
        <Text
            accessibilityRole="header"
            className={className}
            maxFontSizeMultiplier={LARGEST_STANDARD_FONT_SCALE}
            style={overscaled ? { lineHeight: (leading * LARGEST_STANDARD_FONT_SCALE) / fontScale } : undefined}
        >
            {title}
        </Text>
    );
}

function HeaderArc({ value }: { value: number }) {
    return <SmileProgress value={value} />;
}

const headerArcFor = (value: number) => HeaderArc.bind(null, { value });

/** The arc replaces the header's title, so the step's own progress sits beside the OS back button. */
export function ProgressHeader({ value }: { value: number }) {
    return <Stack.Screen options={{ headerTitle: headerArcFor(value), headerTitleAlign: "center" }} />;
}
