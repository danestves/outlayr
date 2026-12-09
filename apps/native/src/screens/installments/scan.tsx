import type { BottomSheetModal } from "@expo/ui/community/bottom-sheet";
import Image01Icon from "@hugeicons-pro/core-stroke-rounded/Image01Icon";
import { toAccountKind } from "@outlayr/money/account-kind";
import { useRouter } from "expo-router";
import { Button } from "panelui-native/components/button";
import { useRef, useState } from "react";
import { Text } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { AccountPickerSheet } from "@/components/account-picker-sheet";
import { AiConsentGate } from "@/components/ai-consent";
import { LimitToast } from "@/components/limit-toast";
import { PhotoStage } from "@/components/receipt/photo-stage";
import { useDatabase } from "@/contexts/local-data-context";
import { useBankAccounts } from "@/data/accounts";
import { getAccountById } from "@/data/accounts-core";
import type { Account } from "@/data/accounts-core";
import { useAiConsent } from "@/data/settings";
import { matchedAccount, PLAN_SCREENSHOT_LIMIT, planImport } from "@/domain/installment-scan";
import { paywallHref } from "@/domain/paywall-trigger";
import { boundedPromptNames } from "@/domain/prompt-budget";
import { useAiGate } from "@/hooks/use-ai-gate";
import { useCapturePool } from "@/hooks/use-capture-pool";
import { useLocaleTag } from "@/hooks/use-locale-tag";
import { useCreateLiability } from "@/hooks/use-pro-gate";
import { useProEntitled } from "@/hooks/use-pro-locked";
import { useImageScan } from "@/hooks/use-receipt-scan";
import type { ScanFailure, ScanPhoto } from "@/hooks/use-receipt-scan";
import { useRegionCode } from "@/hooks/use-region-code";
import { isLimitRefusal, useLimitNotice } from "@/hooks/use-usage-limits";
import type { TranslatableKey } from "@/i18n/catalog";
import { useTranslation } from "@/i18n/context";
import { installmentScanTransport } from "@/lib/cloud-ai";
import type { InstallmentScan } from "@/lib/cloud-ai";
import {
    BottomBar,
    FAILURE_KEY,
    RETRYABLE,
    ScanGateScreen,
    ScanShell,
    StatusLine,
    useStageBox,
} from "@/screens/transaction/scan";
import type { BarAction } from "@/screens/transaction/scan";
import { entryHref } from "@/state/entry-params";
import { useColors } from "@/theme/use-colors";

import { ScanReview } from "./scan-review";
import { handedOffPhotos } from "./use-screenshot-import";

const FAILURES = {
    ...FAILURE_KEY,
    notConfigured: "installments.scan.notConfigured",
    provider: "installments.scan.provider",
    unauthenticated: "installments.scan.unauthenticated",
    unclear: "installments.scan.unclear",
} as const satisfies Record<ScanFailure, TranslatableKey>;

function soleImport(scan: InstallmentScan | null, account: Account, accounts: readonly Account[]) {
    const [plan, ...others] = scan?.plans ?? [];
    const alone = plan !== undefined && others.length === 0 && scan?.skipped.length === 0;
    return alone && matchedAccount(plan, accounts, account).id === account.id ? planImport(plan, account) : null;
}

function useLiabilities() {
    return useBankAccounts(useDatabase()).filter((row) => toAccountKind(row.kind) === "liability");
}

function ScanFlow({ account, photos }: { account: Account; photos: readonly ScanPhoto[] }) {
    const router = useRouter();
    const liabilities = useLiabilities();
    const t = useTranslation();
    const colors = useColors();
    const entitled = useProEntitled();
    const localeTag = useLocaleTag();
    const regionCode = useRegionCode();
    const stageBox = useStageBox();
    const [api] = useState(installmentScanTransport);
    const pool = useCapturePool();
    const { chooseFromLibrary, phase, reset, retry } = useImageScan<null, InstallmentScan>({
        context: null,
        initialPhotos: photos,
        onReview: (scan) => {
            const sole = soleImport(scan, account, liabilities);
            if (sole?.kind === "ready") {
                const { order } = sole;
                router.replace(
                    entryHref({
                        accountId: account.id,
                        amount: order.price,
                        currency: account.currency,
                        date: order.purchaseDay,
                        installmentDraft: order,
                        installments: true,
                    })
                );
            }
        },
        owner: "installment-scan",
        pool,
        selectionLimit: PLAN_SCREENSHOT_LIMIT,
        send: (image, today, moreImages) =>
            api({
                accounts: boundedPromptNames({
                    accounts: [
                        account.name,
                        ...liabilities.filter((row) => row.id !== account.id).map((row) => row.name),
                    ],
                    categoryTree: [],
                }).accounts,
                currency: account.currency,
                image,
                language: localeTag,
                moreImages,
                regionCode,
                today,
            }),
    });
    const limit = useLimitNotice(
        "receiptScan",
        phase.kind === "failed" && isLimitRefusal(phase.reason) ? phase.reason : null
    );
    const limitToast = <LimitToast feature="receiptScan" {...limit} />;

    const scan = phase.kind === "review" ? phase.draft : null;
    const sole = soleImport(scan, account, liabilities);

    const close = () => router.back();
    const choose: BarAction = { icon: Image01Icon, label: t("installments.scan.choose"), onPress: chooseFromLibrary };
    const shown = phase.kind === "idle" || phase.kind === "picking" ? null : phase.photo;

    if (scan !== null && sole === null) {
        return (
            <ScanReview
                accounts={liabilities}
                fallback={account}
                onClose={close}
                onDone={close}
                plans={scan.plans}
                skipped={scan.skipped}
            />
        );
    }

    if (phase.kind === "scanning" || sole?.kind === "ready") {
        return (
            <ScanShell
                bottom={
                    <Button className="rounded-full" onPress={reset} size="md" variant="ghost">
                        {t("common.cancel")}
                    </Button>
                }
                onClose={close}
                overlay={limitToast}
            >
                {shown ? <PhotoStage box={stageBox(shown)} scanning tint={colors.tint} uri={shown.uri} /> : null}
                <StatusLine thinking waiting>
                    {t("installments.scan.reading")}
                </StatusLine>
            </ScanShell>
        );
    }

    if (phase.kind === "failed" || phase.kind === "review") {
        let primary: BarAction | null = choose;
        let secondary: BarAction | null = null;
        let message: string | null = null;
        if (phase.kind === "review") {
            message =
                sole?.kind === "foreign"
                    ? t("installments.scan.currency", {
                          account: account.name,
                          currency: account.currency,
                          plan: sole.currency,
                      })
                    : t(FAILURES.unclear);
        } else {
            message = isLimitRefusal(phase.reason) ? null : t(FAILURES[phase.reason]);
            if (phase.reason === "notEntitled" && !entitled) {
                primary = { label: t("pro.action.see"), onPress: () => router.push(paywallHref("captures")) };
            } else if (phase.photo !== null && (phase.reason === "notEntitled" || RETRYABLE.has(phase.reason))) {
                primary = { label: t("receipt.action.retry"), onPress: retry };
                secondary = choose;
            }
        }
        return (
            <ScanShell
                bottom={<BottomBar primary={primary} secondary={secondary} />}
                onClose={close}
                overlay={limitToast}
            >
                {shown ? (
                    <PhotoStage box={stageBox(shown)} dimmed scanning={false} tint={colors.tint} uri={shown.uri} />
                ) : null}
                {message === null ? null : <StatusLine>{message}</StatusLine>}
            </ScanShell>
        );
    }

    return (
        <ScanShell
            bottom={<BottomBar disabled={phase.kind === "picking"} primary={choose} secondary={null} />}
            onClose={close}
            overlay={limitToast}
        >
            <Intro />
        </ScanShell>
    );
}

function Intro() {
    const t = useTranslation();
    return (
        <Animated.View className="items-center gap-2 px-4" entering={FadeIn.duration(260)}>
            <Text className="font-sans-semibold text-foreground text-title text-center">
                {t("installments.scan.import")}
            </Text>
            <Text className="text-muted text-center font-sans text-base">{t("installments.scan.intro")}</Text>
        </Animated.View>
    );
}

// A link without a usable `accountId` (the bare URL scheme, or a deleted account) asks which liability owns the plan.
function AccountChoice({ photos }: { photos: readonly ScanPhoto[] }) {
    const router = useRouter();
    const t = useTranslation();
    const db = useDatabase();
    const sheet = useRef<BottomSheetModal>(null);
    const createLiability = useCreateLiability();
    const liabilities = useLiabilities();
    const [account, setAccount] = useState<Account | null>(null);
    // Latched, so a second liability arriving through sync mid-scan cannot unmount the flow.
    const [onlyLiability] = liabilities;
    if (account === null && liabilities.length === 1 && onlyLiability !== undefined) {
        setAccount(onlyLiability);
    }

    const addLiability: BarAction = {
        label: t("accounts.nav.newLiability"),
        // Pushed over the scan: the editor's `router.back()` on save lands here, and the new liability is picked up.
        onPress: createLiability,
    };
    let body = (
        <ScanShell bottom={<BottomBar primary={addLiability} secondary={null} />} onClose={() => router.back()}>
            <StatusLine>{t("installments.scan.noCard")}</StatusLine>
        </ScanShell>
    );
    if (account) {
        body = <ScanFlow account={account} photos={photos} />;
    } else if (liabilities.length > 1) {
        const pick: BarAction = { label: t("installments.scan.pickAccount"), onPress: () => sheet.current?.present() };
        body = (
            <ScanShell bottom={<BottomBar primary={pick} secondary={null} />} onClose={() => router.back()}>
                <Intro />
            </ScanShell>
        );
    }
    // Stays mounted after a pick: the sheet is still animating its dismissal when the flow takes over.
    return (
        <>
            {body}
            {liabilities.length > 1 ? (
                <AccountPickerSheet
                    accounts={liabilities}
                    allowNone={false}
                    db={db}
                    onCreate={addLiability.onPress}
                    onSelect={setAccount}
                    ref={sheet}
                    selectedId={account?.id ?? null}
                />
            ) : null}
        </>
    );
}

export function InstallmentScanScreen({ accountId, photo }: { accountId?: string; photo?: string }) {
    const db = useDatabase();
    const gate = useAiGate();
    const consent = useAiConsent(db, "aiConsentPlanScan");
    const [account] = useState(() => (accountId === undefined ? null : getAccountById(db, accountId)));
    const [picked] = useState(() => handedOffPhotos(photo));
    if (gate !== "signed-in") {
        return <ScanGateScreen failures={FAILURES} gate={gate} />;
    }
    if (consent !== "allowed") {
        return <AiConsentGate ask="plan" />;
    }
    if (account === null) {
        return <AccountChoice photos={picked} />;
    }
    return <ScanFlow account={account} photos={picked} />;
}
