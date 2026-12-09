import Camera01Icon from "@hugeicons-pro/core-stroke-rounded/Camera01Icon";
import Image01Icon from "@hugeicons-pro/core-stroke-rounded/Image01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { serializeReceipt } from "@outlayr/money/receipt";
import type { RateTable } from "@outlayr/money/valuation";
import * as Effect from "effect/Effect";
import { Image } from "expo-image";
import { useNavigation, useRouter } from "expo-router";
import { Button } from "panelui-native/components/button";
import { Shimmer } from "panelui-native/components/shimmer";
import { useRef, useState } from "react";
import type React from "react";
import { ScrollView, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AiConsentPromptSheet, useRecordAiConsent } from "@/components/ai-consent";
import { LimitToast } from "@/components/limit-toast";
import { ModalClose } from "@/components/modal-close";
import { PhotoStage } from "@/components/receipt/photo-stage";
import type { StageBox } from "@/components/receipt/photo-stage";
import { ReceiptFrame } from "@/components/receipt/receipt-frame";
import { ReceiptLines } from "@/components/receipt/receipt-lines";
import { ThinkingOrb } from "@/components/thinking-orb/thinking-orb";
import { useDatabase } from "@/contexts/local-data-context";
import { useGlobalCurrency } from "@/data/app-meta";
import { Meta } from "@/data/app-meta-core";
import { getCategoryById } from "@/data/categories-core";
import { photoFileName } from "@/data/photo-store-core";
import { useAiConsent } from "@/data/settings";
import { useNow } from "@/data/use-now";
import { useValuationIn } from "@/data/use-valuation";
import type { Database } from "@/db/client";
import type { AuthGate } from "@/domain/auth-gate";
import { formatRelativeDay } from "@/domain/dates";
import { formatAmount } from "@/domain/money";
import { paywallHref } from "@/domain/paywall-trigger";
import { conversionOf, resolveReceipt, savableReceipt } from "@/domain/receipt-scan";
import type { Conversion, ResolvedReceipt } from "@/domain/receipt-scan";
import { formatRateFigure, pairQuotedInverse, pairUnitSymbols, quotePairRate } from "@/domain/transaction-entry-rate";
import { stillCurrent } from "@/domain/voice-entry";
import { useAiGate } from "@/hooks/use-ai-gate";
import { useCapturePool } from "@/hooks/use-capture-pool";
import { useLocaleTag } from "@/hooks/use-locale-tag";
import { useMerchantMark } from "@/hooks/use-merchant-mark";
import { useProEntitled } from "@/hooks/use-pro-locked";
import { useReceiptScan } from "@/hooks/use-receipt-scan";
import type { ScanFailure, ScanPhoto } from "@/hooks/use-receipt-scan";
import { useRegionCode } from "@/hooks/use-region-code";
import { isLimitRefusal, useLimitNotice } from "@/hooks/use-usage-limits";
import type { TranslatableKey } from "@/i18n/catalog";
import { useLanguage, useTranslation } from "@/i18n/context";
import type { Language } from "@/i18n/languages";
import { useMirror } from "@/lib/lifecycle";
import { persistAttachmentBytes } from "@/lib/photo-storage";
import { useHaptics } from "@/lib/use-haptics";
import { useScreenSize } from "@/navigation/screen-frame";
import { openAppSettings, voidFlowCommand } from "@/state/entry-commands";
import { commitEntry } from "@/state/entry-commit";
import { entryHref } from "@/state/entry-params";
import { logged } from "@/state/entry-save";
import { useAtomCommand } from "@/state/use-atom-command";
import { useColors } from "@/theme/use-colors";

import { scanEntryDraft } from "./entry-drafts";
import { usePromptLedger } from "./use-prompt-ledger";
import { useResolvedPhase } from "./use-resolved-phase";

const STAGE_GUTTER = 24;
const STAGE_MAX_HEIGHT_RATIO = 0.5;
const STAGE_MAX_HEIGHT = 480;
const THUMB_HEIGHT = 96;
const THUMB_MIN_WIDTH = 56;
const THUMB_MAX_WIDTH = 120;
const FRAME_WIDTH = 220;
const FRAME_HEIGHT = 268;
const MARK_SIZE = 24;
const MARK_RADIUS = 7;
const STATUS_SWEEP_MS = 1800;

export const FAILURE_KEY = {
    denied: "receipt.failed.denied",
    noCamera: "receipt.failed.noCamera",
    notConfigured: "receipt.failed.notConfigured",
    notEntitled: "receipt.failed.notEntitled",
    offline: "receipt.failed.offline",
    provider: "receipt.failed.provider",
    rateLimited: "receipt.failed.rateLimited",
    timeout: "receipt.failed.timeout",
    unauthenticated: "receipt.failed.unauthenticated",
    unclear: "receipt.failed.unclear",
    unreadable: "receipt.failed.unreadable",
} as const satisfies Record<ScanFailure, string>;

/** A failure the same photo may survive: nothing was wrong with the picture. */
export const RETRYABLE: ReadonlySet<ScanFailure> = new Set(["offline", "provider", "rateLimited", "timeout"]);

function fitPhoto(photo: ScanPhoto, maxWidth: number, maxHeight: number): StageBox {
    const aspect = photo.width > 0 && photo.height > 0 ? photo.width / photo.height : 0.7;
    const scale = Math.min(maxWidth / aspect, maxHeight);
    return { height: Math.round(scale), width: Math.round(scale * aspect) };
}

export function useStageBox(): (photo: ScanPhoto) => StageBox {
    const insets = useSafeAreaInsets();
    const { width: screenWidth, height: screenHeight } = useScreenSize();
    return (photo) =>
        fitPhoto(
            photo,
            screenWidth - STAGE_GUTTER * 2,
            Math.min(STAGE_MAX_HEIGHT, (screenHeight - insets.top - insets.bottom) * STAGE_MAX_HEIGHT_RATIO)
        );
}

function thumbBox(photo: ScanPhoto): StageBox {
    const aspect = photo.width > 0 && photo.height > 0 ? photo.width / photo.height : 0.7;
    const width = Math.min(THUMB_MAX_WIDTH, Math.max(THUMB_MIN_WIDTH, Math.round(THUMB_HEIGHT * aspect)));
    return { height: THUMB_HEIGHT, width };
}

export function ScanShell({
    bottom,
    children,
    closeDisabled = false,
    onClose,
    overlay,
    scroll = false,
}: {
    bottom: React.ReactNode;
    children: React.ReactNode;
    closeDisabled?: boolean;
    onClose: () => void;
    overlay?: React.ReactNode;
    scroll?: boolean;
}) {
    const t = useTranslation();
    const insets = useSafeAreaInsets();
    return (
        <View className="bg-background flex-1">
            <ModalClose accessibilityLabel={t("receipt.close")} disabled={closeDisabled} onPress={onClose} />
            {scroll ? (
                <ScrollView
                    className="flex-1"
                    contentContainerClassName="px-5 pb-6 pt-2"
                    showsVerticalScrollIndicator={false}
                >
                    {children}
                </ScrollView>
            ) : (
                <View className="flex-1 items-center justify-center gap-6 px-6">{children}</View>
            )}
            <View
                className={scroll ? "border-separator gap-2 border-t px-5 pt-3" : "gap-2 px-5"}
                style={{ paddingBottom: Math.max(insets.bottom, 20) }}
            >
                {bottom}
            </View>
            {overlay}
        </View>
    );
}

export function StatusLine({
    children,
    thinking = false,
    waiting = false,
}: {
    children: string;
    thinking?: boolean;
    waiting?: boolean;
}) {
    const colors = useColors();
    return (
        <Animated.View
            className="flex-row items-center justify-center gap-2"
            entering={FadeIn.duration(220)}
            exiting={FadeOut.duration(160)}
            key={children}
        >
            {thinking ? <ThinkingOrb state="searching" /> : null}
            {waiting ? (
                <Shimmer
                    as="text"
                    baseColor={colors.muted}
                    duration={STATUS_SWEEP_MS}
                    shimmerColor={colors.foreground}
                    textClassName="font-sans-medium text-center text-lg"
                >
                    {children}
                </Shimmer>
            ) : (
                <Text className="font-sans-medium text-muted text-center text-lg">{children}</Text>
            )}
        </Animated.View>
    );
}

export interface BarAction {
    icon?: typeof Camera01Icon;
    label: string;
    onPress: () => void;
}

export function BottomBar({
    disabled = false,
    primary,
    secondary,
    tertiary,
}: {
    disabled?: boolean;
    primary: BarAction | null;
    secondary: BarAction | null;
    tertiary?: BarAction | null;
}) {
    const colors = useColors();
    return (
        <Animated.View className="gap-1" entering={FadeIn.duration(220)}>
            <View className="flex-row items-center gap-2.5">
                {secondary ? (
                    <View className="flex-1">
                        <Button
                            className="rounded-full"
                            disabled={disabled}
                            fullWidth
                            onPress={secondary.onPress}
                            size="md"
                            startContent={
                                secondary.icon ? (
                                    <HugeiconsIcon
                                        color={colors.foreground}
                                        icon={secondary.icon}
                                        size={18}
                                        strokeWidth={1.9}
                                    />
                                ) : undefined
                            }
                            variant="secondary"
                        >
                            {secondary.label}
                        </Button>
                    </View>
                ) : null}
                {primary ? (
                    <View className="flex-1">
                        <Button
                            className="rounded-full"
                            disabled={disabled}
                            fullWidth
                            onPress={primary.onPress}
                            size="md"
                            startContent={
                                primary.icon ? (
                                    <HugeiconsIcon
                                        color={colors.accentForeground}
                                        icon={primary.icon}
                                        size={18}
                                        strokeWidth={1.9}
                                    />
                                ) : undefined
                            }
                            variant="primary"
                        >
                            {primary.label}
                        </Button>
                    </View>
                ) : null}
            </View>
            {tertiary ? (
                <Button
                    className="rounded-full"
                    disabled={disabled}
                    onPress={tertiary.onPress}
                    size="md"
                    variant="ghost"
                >
                    {tertiary.label}
                </Button>
            ) : null}
        </Animated.View>
    );
}

function ConversionLine({
    conversion,
    language,
    ledgerCurrency,
    receipt,
}: {
    conversion: Conversion | null;
    language: Language;
    ledgerCurrency: string;
    receipt: ResolvedReceipt;
}) {
    const t = useTranslation();
    if (receipt.currency === ledgerCurrency) {
        return null;
    }
    if (conversion === null) {
        return (
            <Text className="text-subtle text-footnote font-sans">
                {t("receipt.review.noRate", { currency: receipt.currency })}
            </Text>
        );
    }
    const inverse = pairQuotedInverse(receipt.currency, ledgerCurrency, conversion.rate);
    return (
        <View className="gap-0.5">
            <Text className="font-sans-medium text-muted text-title tabular-nums">
                ≈ {formatAmount(conversion.amount, ledgerCurrency, true, language)}
            </Text>
            <Text className="text-subtle text-footnote font-sans tabular-nums">
                {t("receipt.review.rate", {
                    ...pairUnitSymbols(receipt.currency, ledgerCurrency, inverse),
                    rate: formatRateFigure(quotePairRate(inverse, conversion.rate), language),
                })}
                {receipt.currencySource === "inferred" ? (
                    <>
                        <Text> · </Text>
                        {t("receipt.review.inferredCurrency")}
                    </>
                ) : null}
            </Text>
        </View>
    );
}

function ReviewSheet({
    categoryName,
    ledgerCurrency,
    photo,
    rates,
    receipt,
    tint,
}: {
    categoryName: string | null;
    ledgerCurrency: string;
    photo: ScanPhoto;
    rates: RateTable;
    receipt: ResolvedReceipt;
    tint: string;
}) {
    const nowMs = useNow();
    const t = useTranslation();
    const { language } = useLanguage();
    const mark = useMerchantMark(receipt.merchant.trim().length > 0 ? receipt.merchant : null, receipt.domain);
    const conversion = conversionOf(receipt, ledgerCurrency, rates);
    const day = formatRelativeDay(receipt.date, new Date(nowMs), language);
    const preposition = t(receipt.income ? "receipt.review.from" : "receipt.review.at");
    const amountClass = receipt.income ? "text-income" : "text-foreground";
    const money = (value: number) => formatAmount(value, receipt.currency, true, language);

    return (
        <View className="gap-6">
            <View className="flex-row items-start gap-4">
                <PhotoStage box={thumbBox(photo)} scanning={false} tint={tint} uri={photo.uri} />
                <Animated.View className="flex-1 gap-1 pt-1" entering={FadeIn.delay(120).duration(260)}>
                    <View className="flex-row items-center gap-2">
                        <Text className="font-sans-medium text-grammar text-title">{preposition}</Text>
                        {mark ? (
                            <Animated.View entering={FadeIn.duration(200)}>
                                <Image
                                    contentFit="cover"
                                    source={{ uri: mark }}
                                    style={{ borderRadius: MARK_RADIUS, height: MARK_SIZE, width: MARK_SIZE }}
                                />
                            </Animated.View>
                        ) : null}
                        <Text className="font-sans-medium text-foreground text-title shrink" numberOfLines={2}>
                            {receipt.merchant.trim().length > 0 ? receipt.merchant : t("receipt.review.noMerchant")}
                        </Text>
                    </View>
                    <Text className="text-muted font-sans text-base" numberOfLines={1}>
                        {categoryName ?? t("receipt.review.noCategory")}
                        <Text className="text-subtle"> · </Text>
                        {day}
                    </Text>
                    {receipt.paymentMethod ? (
                        <Text className="text-subtle text-footnote font-sans" numberOfLines={1}>
                            {t("receipt.review.paid", { method: receipt.paymentMethod })}
                        </Text>
                    ) : null}
                </Animated.View>
            </View>

            <Animated.View className="gap-1" entering={FadeIn.delay(180).duration(280)}>
                <Text className={`font-sans-semibold text-hero tabular-nums ${amountClass}`}>
                    {money(receipt.amount)}
                </Text>
                <ConversionLine
                    conversion={conversion}
                    language={language}
                    ledgerCurrency={ledgerCurrency}
                    receipt={receipt}
                />
            </Animated.View>

            <ReceiptLines
                currency={receipt.currency}
                items={receipt.items}
                staggered
                subtotal={receipt.subtotal}
                tax={receipt.tax}
                tip={receipt.tip}
                total={receipt.amount}
            />
        </View>
    );
}

export function ScanGateScreen({
    failures = FAILURE_KEY,
    gate,
}: {
    failures?: Readonly<Record<ScanFailure, TranslatableKey>>;
    gate: Exclude<AuthGate, "signed-in">;
}) {
    const router = useRouter();
    const t = useTranslation();
    const colors = useColors();
    let status = t("receipt.state.preparing");
    if (gate === "unconfigured") {
        status = t(failures.notConfigured);
    } else if (gate === "signed-out") {
        status = t(failures.unauthenticated);
    }
    return (
        <ScanShell bottom={null} onClose={() => router.back()}>
            <ReceiptFrame
                height={FRAME_HEIGHT}
                ink={colors.foreground}
                paper={colors.surface}
                tint={colors.muted}
                width={FRAME_WIDTH}
            />
            <StatusLine waiting={gate === "restoring"}>{status}</StatusLine>
        </ScanShell>
    );
}

function pairRates(paid: RateTable, ledger: RateTable, paidCode: string): RateTable {
    return {
        earliest: (code) => (code === paidCode ? paid.earliest(code) : ledger.earliest(code)),
        get: (code, dateKey) => (code === paidCode ? paid.get(code, dateKey) : ledger.get(code, dateKey)),
        p2p: (coin, quote, dateKey) =>
            coin === paidCode ? paid.p2p(coin, quote, dateKey) : ledger.p2p(coin, quote, dateKey),
    };
}

function keptScan(image: ArrayBuffer): string | null {
    try {
        return persistAttachmentBytes(new Uint8Array(image));
    } catch (error) {
        console.error("Failed to keep the scanned receipt", error);
        return null;
    }
}

interface WriteEntryInput {
    attachment: string | null;
    categoryId: string | null;
    draft: ResolvedReceipt;
    onFailed: () => void;
    onSaved: () => void;
}

const writeEntry = Effect.fn("ReceiptScan.writeEntry")(function* writeEntry(db: Database, input: WriteEntryInput) {
    const { attachment, draft } = input;
    const outcome = yield* commitEntry({
        attachments: attachment === null ? [] : [{ id: null, imageKey: null, imageUri: attachment, name: null }],
        db,
        draft: scanEntryDraft(draft, input.categoryId),
        pendingCategory: draft.pendingCategory ?? undefined,
        source: "scan",
    });
    if (outcome.kind === "failed") {
        // The row did not land; the form has the failure strip this screen lacks.
        input.onFailed();
        return;
    }
    yield* logged("Failed to flag a review ask")(Meta.set(db, "reviewPending", true));
    input.onSaved();
});

export interface ScanFlowScreenProps {
    limitFallback?: BarAction;
    onNeedsForm?: (draft: ResolvedReceipt, attachment: string | null) => void;
    onSaved?: () => void;
}

export function ScanFlowScreen({ limitFallback, onNeedsForm, onSaved }: ScanFlowScreenProps = {}) {
    const router = useRouter();
    const entitled = useProEntitled();
    const db = useDatabase();
    const runFlow = useAtomCommand(voidFlowCommand);
    const t = useTranslation();
    const colors = useColors();
    const haptics = useHaptics();
    const localeTag = useLocaleTag();
    const regionCode = useRegionCode();
    const currency = useGlobalCurrency(db);
    const { bounded, context, live } = usePromptLedger(db, currency);
    const [saving, setSaving] = useState(false);
    const navigation = useNavigation();

    const request = {
        accounts: bounded.accounts,
        categoryTree: bounded.categoryTree,
        currency,
        language: localeTag,
        regionCode,
    };

    const consent = useAiConsent(db);
    const recordAiConsent = useRecordAiConsent();
    const pool = useCapturePool();
    const { allow, phase, takePhoto, chooseFromLibrary, retry, reset } = useReceiptScan({
        askFirst: consent !== "allowed",
        context,
        pool,
        request,
    });
    const limit = useLimitNotice(
        "receiptScan",
        phase.kind === "failed" && isLimitRefusal(phase.reason) ? phase.reason : null
    );
    const limitToast = <LimitToast feature="receiptScan" linked={limitFallback === undefined} {...limit} />;

    const receipt = useResolvedPhase(phase, (next) =>
        next.kind === "review" ? resolveReceipt({ ...next.context, draft: next.draft, now: new Date() }) : null
    );
    const paidCurrency = receipt?.currency ?? currency;
    const paidValuation = useValuationIn(db, paidCurrency);
    const ledgerValuation = useValuationIn(db, currency);
    const rates = pairRates(paidValuation.rates, ledgerValuation.rates, paidCurrency);
    const savable = receipt && stillCurrent(receipt, live) ? savableReceipt(receipt) : null;
    const categoryName = receipt?.categoryId
        ? (getCategoryById(db, receipt.categoryId)?.name ?? null)
        : (receipt?.pendingCategory?.name ?? null);

    const close = () => {
        router.back();
    };

    const openForm = (draft: ResolvedReceipt, attachment: string | null) => {
        // An account sync removed is a question for the form, not a seed to swap for the last used.
        const accountLive = draft.accountId === null || live.accountIds.has(draft.accountId);
        router.replace(
            entryHref({
                accountId: accountLive ? (draft.accountId ?? undefined) : undefined,
                accountUnresolved: draft.accountUnresolved || !accountLive,
                amount: draft.amount,
                attachment: attachment === null ? undefined : photoFileName(attachment),
                categoryId: draft.categoryId ?? undefined,
                currency: draft.currency,
                date: draft.date,
                income: draft.income,
                newCategory: draft.pendingCategory
                    ? { name: draft.pendingCategory.name, parentName: draft.pendingCategory.parentName }
                    : undefined,
                note: draft.merchant,
                receipt: serializeReceipt(draft) ?? undefined,
            })
        );
    };

    const needsForm = (draft: ResolvedReceipt, attachment: string | null) => {
        if (onNeedsForm) {
            onNeedsForm(draft, attachment);
        } else {
            openForm(draft, attachment);
        }
    };

    const save = (draft: ResolvedReceipt, categoryId: string | null, image: ArrayBuffer) => {
        setSaving(true);
        const attachment = keptScan(image);
        void runFlow(
            writeEntry(db, {
                attachment,
                categoryId,
                draft,
                onFailed: () => {
                    setSaving(false);
                    if (navigation.isFocused()) {
                        needsForm(draft, attachment);
                    }
                },
                onSaved: () => {
                    haptics("success");
                    // A modal gesture can dismiss this mid-write; popping again would take the screen beneath.
                    if (navigation.isFocused()) {
                        if (onSaved) {
                            onSaved();
                        } else {
                            router.back();
                        }
                    }
                },
            })
        );
    };

    // One answer per held photo: the sheet closing must not count as a second, declining one.
    const consentAnswered = useRef(false);
    useMirror([phase.kind === "asking"], ([asking]) => {
        if (asking) {
            consentAnswered.current = false;
        }
    });
    const answerConsent = (allowed: boolean) => {
        if (consentAnswered.current) {
            return;
        }
        consentAnswered.current = true;
        recordAiConsent(db, allowed);
        if (allowed) {
            allow();
        } else {
            reset();
        }
    };

    const stageBox = useStageBox();

    const cameraAction: BarAction = { icon: Camera01Icon, label: t("receipt.action.camera"), onPress: takePhoto };
    const libraryAction: BarAction = {
        icon: Image01Icon,
        label: t("receipt.action.library"),
        onPress: chooseFromLibrary,
    };

    let screen: React.ReactElement;
    // The photo is already taken: it stays here, dimmed, and nothing is read until the person says yes.
    if (phase.kind === "asking") {
        screen = (
            <ScanShell bottom={null} onClose={close} overlay={limitToast}>
                <PhotoStage
                    box={stageBox(phase.photo)}
                    dimmed
                    scanning={false}
                    tint={colors.tint}
                    uri={phase.photo.uri}
                />
            </ScanShell>
        );
    } else if (phase.kind === "review" && receipt) {
        screen = (
            <ScanShell
                bottom={
                    <BottomBar
                        disabled={saving}
                        primary={
                            savable === null
                                ? {
                                      label: t("receipt.action.finish"),
                                      onPress: () => needsForm(receipt, keptScan(phase.image)),
                                  }
                                : {
                                      label: t("receipt.action.save"),
                                      onPress: () => save(receipt, savable.categoryId, phase.image),
                                  }
                        }
                        secondary={{
                            label: t("receipt.action.edit"),
                            onPress: () => needsForm(receipt, keptScan(phase.image)),
                        }}
                        tertiary={{ label: t("receipt.action.another"), onPress: reset }}
                    />
                }
                closeDisabled={saving}
                onClose={close}
                overlay={limitToast}
                scroll
            >
                <ReviewSheet
                    categoryName={categoryName}
                    ledgerCurrency={currency}
                    photo={phase.photo}
                    rates={rates}
                    receipt={receipt}
                    tint={colors.tint}
                />
            </ScanShell>
        );
    } else if (phase.kind === "scanning") {
        screen = (
            <ScanShell
                bottom={
                    <Button className="rounded-full" onPress={reset} size="md" variant="ghost">
                        {t("common.cancel")}
                    </Button>
                }
                onClose={close}
                overlay={limitToast}
            >
                <PhotoStage box={stageBox(phase.photo)} scanning tint={colors.tint} uri={phase.photo.uri} />
                <StatusLine thinking waiting>
                    {t("receipt.state.reading")}
                </StatusLine>
            </ScanShell>
        );
    } else if (phase.kind === "failed") {
        let primary: BarAction | null = libraryAction;
        let secondary: BarAction | null = null;
        if (phase.reason === "notEntitled" && !entitled) {
            primary = limitFallback ?? {
                label: t("pro.action.see"),
                onPress: () => router.push(paywallHref("captures")),
            };
        } else if (phase.reason === "notEntitled") {
            primary = phase.photo === null ? cameraAction : { label: t("receipt.action.retry"), onPress: retry };
            secondary = libraryAction;
        } else if (phase.reason === "denied") {
            primary = { label: t("receipt.action.settings"), onPress: () => runFlow(openAppSettings) };
            secondary = libraryAction;
        } else if (phase.reason === "noCamera") {
            primary = libraryAction;
        } else if (phase.photo !== null && RETRYABLE.has(phase.reason)) {
            primary = { label: t("receipt.action.retry"), onPress: retry };
            secondary = libraryAction;
        } else {
            primary = cameraAction;
            secondary = libraryAction;
        }
        screen = (
            <ScanShell
                bottom={<BottomBar primary={primary} secondary={secondary} />}
                onClose={close}
                overlay={limitToast}
            >
                {phase.photo ? (
                    <PhotoStage
                        box={stageBox(phase.photo)}
                        dimmed
                        scanning={false}
                        tint={colors.tint}
                        uri={phase.photo.uri}
                    />
                ) : (
                    <ReceiptFrame
                        height={FRAME_HEIGHT}
                        ink={colors.foreground}
                        paper={colors.surface}
                        tint={colors.danger}
                        width={FRAME_WIDTH}
                    />
                )}
                {isLimitRefusal(phase.reason) ? null : <StatusLine>{t(FAILURE_KEY[phase.reason])}</StatusLine>}
            </ScanShell>
        );
    } else {
        const picking = phase.kind === "picking";
        screen = (
            <ScanShell
                bottom={<BottomBar disabled={picking} primary={cameraAction} secondary={libraryAction} />}
                onClose={close}
                overlay={limitToast}
            >
                <ReceiptFrame
                    height={FRAME_HEIGHT}
                    ink={colors.foreground}
                    paper={colors.surface}
                    tint={colors.tint}
                    width={FRAME_WIDTH}
                />
                <Animated.View className="items-center gap-2 px-4" entering={FadeIn.duration(260)}>
                    <Text className="font-sans-semibold text-foreground text-title text-center">
                        {t("receipt.title")}
                    </Text>
                    <Text className="text-muted text-center font-sans text-base">{t("receipt.intro")}</Text>
                </Animated.View>
            </ScanShell>
        );
    }

    // Mounted in every phase so an answer closes it with its exit animation instead of unmounting it.
    return (
        <>
            {screen}
            <AiConsentPromptSheet ask="receipt" onAnswer={answerConsent} open={phase.kind === "asking"} />
        </>
    );
}

/** An account or a Pro guest: the action authenticates on that session. Consent is asked over the photo. */
export function ReceiptScanScreen() {
    const gate = useAiGate();
    if (gate !== "signed-in") {
        return <ScanGateScreen gate={gate} />;
    }
    return <ScanFlowScreen />;
}
