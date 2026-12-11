import type { BottomSheetModal } from "@expo/ui/community/bottom-sheet";
import { toAccountKind } from "@outlayr/money/account-kind";
import { parseReceipt } from "@outlayr/money/receipt";
import type { Allocation } from "@outlayr/money/split";
import { useField, useForm, useSelector } from "@tanstack/react-form";
import * as Effect from "effect/Effect";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { useRouter } from "expo-router";
import type { Href } from "expo-router";
import { PortalHost, PortalProvider } from "panelui-native/primitives/portal";
import type { ComponentProps, RefObject } from "react";
import { useRef, useState } from "react";
import { Keyboard, KeyboardAvoidingView, Pressable, View, useWindowDimensions } from "react-native";
import { useDerivedValue, useSharedValue } from "react-native-reanimated";

import { InlineFailure } from "@/components/form/inline-failure";
import { shallowEqual } from "@/components/form/shallow-equal";
import { holdSubmitting, pressSubmit } from "@/components/form/submit-guard";
import { SubscribeFields } from "@/components/form/subscribe-fields";
import type { IdentitySelection } from "@/components/identity-picker-shared";
import { ReceiptLines } from "@/components/receipt/receipt-lines";
import { useAppSettings, useSetting } from "@/contexts/display-settings-context";
import { useIdentityReads } from "@/contexts/identity-draft-context";
import { useBankAccounts, usePeople } from "@/data/accounts";
import type { Account } from "@/data/accounts-core";
import { useGlobalCurrency } from "@/data/app-meta";
import type { AttachmentDraft } from "@/data/attachments-core";
import { useCategoriesByNamespace } from "@/data/categories";
import { presetLabel } from "@/data/categories-core";
import type { Category } from "@/data/categories-core";
import { useFavouriteCurrencies } from "@/data/favourite-currencies";
import { useRecentMerchants } from "@/data/merchant-history";
import { useTagIdsFor, useTags } from "@/data/tags";
import type { Transaction } from "@/data/transactions-core";
import { useNow } from "@/data/use-now";
import type { Database } from "@/db/client";
import { rowAmountLabel } from "@/domain/amount-label";
import type { PendingCategory } from "@/domain/category-presets";
import { computeCurtainHues } from "@/domain/curtain-hues";
import { suggestMerchants } from "@/domain/merchant-suggest";
import { formatAmount, minorUnitsFor } from "@/domain/money";
import { numpadToNumber } from "@/domain/numpad";
import type { PeopleSplitDraft } from "@/domain/people-split";
import type { LogAgainDraft } from "@/domain/transaction-actions";
import { ctaKey, transactionWhenLabel, whenIsToday } from "@/domain/transaction-form-labels";
import { transactionFormErrors } from "@/domain/transaction-form-validate";
import { resolveTransactionIdentity } from "@/domain/transaction-identity";
import { useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";
import { useCreateAccount } from "@/hooks/use-pro-gate";
import type { SheetRest } from "@/hooks/use-resting-sheet";
import { useToggleFavouriteCurrency } from "@/hooks/use-toggle-favourite-currency";
import { useLanguage, useTranslation } from "@/i18n/context";
import type { TranslateFn } from "@/i18n/context";
import { celebration } from "@/lib/celebration";
import { useLatest, useLayoutMirror, useMirror } from "@/lib/lifecycle";
import { notifyFailure, notifySaved, notifySuccess } from "@/lib/notify";
import { useHaptics } from "@/lib/use-haptics";
import { useScreenSize, useTablet, useWideScreen } from "@/navigation/screen-frame";
import { voidAppFlowCommand } from "@/state/entry-commands";
import { moveEntryToProfile } from "@/state/entry-move";
import { useAtomCommand } from "@/state/use-atom-command";
import { glowFromEmoji } from "@/theme/glow";
import { useColors } from "@/theme/use-colors";

import { AccountTile } from "../account-tile";
import { AmountNumpad } from "../amount-numpad";
import { CategoryIcon } from "../category-icon";
import { IdentityFlyUpLayer } from "../identity-fly-up";
import type { SentenceSize } from "../sentence/sentence";
import { ThinkingOrb } from "../thinking-orb/thinking-orb";
import { TransactionFormAmountPad } from "./amount-pad";
import { AttachmentStrip } from "./attachment-strip";
import { TransactionFormCta } from "./cta";
import { formEntry } from "./entry-draft";
import { saveEntry } from "./entry-flows";
import { entryRateOf } from "./entry-rate";
import { FormScroll, FormScrollItem, FormScrollStageTarget } from "./form-scroll";
import { initialFormValues } from "./form-values";
import type { TransactionFormValues, TransactionSeed } from "./form-values";
import type { LookupSources } from "./merchant-lookup";
import { MerchantWebsiteSheet } from "./merchant-website-sheet";
import { NoteHost } from "./note-host";
import { PadTransactionLayout, padLeftWidth } from "./pad-layout";
import { TransactionSentenceBody } from "./sentence/sentence-body";
import { sentenceLabelsOf } from "./sentence/sentence-labels";
import { MetaLine } from "./stage/meta-line";
import { StagePartContext, TransactionStage } from "./stage/stage";
import type { StageFooter } from "./stage/stage";
import { advanceFrom, backStepOf, entryWhole, footerPlan, offersSaveDays, STEP_SLOTS } from "./stage/stage-steps";
import type { GuidedAnswers, StageNavigation, StagePosition, StageStep, StageStepContent } from "./stage/stage-steps";
import { StageTabs } from "./stage/stage-tabs";
import { StepAccount } from "./stage/step-account";
import type { OtherProfileAccounts } from "./stage/step-account";
import { StepAccountInstallments } from "./stage/step-account-installments";
import { StepCategory } from "./stage/step-category";
import { StepCurrency } from "./stage/step-currency";
import { StepDate } from "./stage/step-date";
import { MAX_NAME_LENGTH, MerchantChips } from "./stage/step-merchant";
import { StepWhen } from "./stage/step-when";
import { useAttachmentDraft } from "./use-attachment-draft";
import { useCardFee } from "./use-card-fee";
import { useEntryIdentity } from "./use-entry-identity";
import { useEntryMove } from "./use-entry-move";
import { useEntryNote } from "./use-entry-note";
import { useEntryRate } from "./use-entry-rate";
import { useEntrySchedule } from "./use-entry-schedule";
import { useEntryTags } from "./use-entry-tags";
import { useEntryUncleared } from "./use-entry-uncleared";
import { useInstallmentOrder } from "./use-installment-order";
import { useMerchantLookup } from "./use-merchant-lookup";
import { useMissingFlags } from "./use-missing-flags";
import { usePeopleSplit } from "./use-people-split";
import { useSplitDraft } from "./use-split-draft";
import {
    WideAmountFigure,
    WideAmountStage,
    WideStageAction,
    WideStageRightAction,
    WideSubmit,
    WideTransactionLayout,
} from "./wide-layout";

const HERO_REST_TOP = 88;
// The open Duo's modal card is ~669pt tall with its close and title over the top 72pt, so the wide form starts just
// below them and its keys shrink until the pad and submit fit above the card's bottom edge.
const WIDE_TOP = 76;
const WIDE_KEY_SIZE = 52;

// A stage body has no intrinsic height and an auto-sized list measures zero while the stage swaps, so the list needs
// a size from the first frame. A window fraction, since the sentence still sits above.
const CURRENCY_LIST_FRACTION = 0.34;

// Below this the keypad leaves the sentence three lines: the iPhone Duo folded, an iPhone SE.
const SHORT_WINDOW = 700;
/** The pad columns' keypad, figure and button don't scroll, so a shorter iPad window keeps the phone form. */
const PAD_MIN_WINDOW = 640;
const MERCHANT_SUGGESTION_LIMIT = 4;
const RECEIPT_VISIBLE_LINES = 8;

export interface TransactionFormDraft extends LookupSources {
    accountDeclined: boolean;
    attachments: AttachmentDraft[];
    identity: IdentitySelection;
    notes: string;
    people: PeopleSplitDraft;
    splitAllocations: Allocation[];
    values: TransactionFormValues;
}

interface TransactionFormShared {
    db: Database;
    onDelete?: () => void;
    onDirtyChange?: (dirty: boolean) => void;
    onDone: () => void;
    onHandOff?: (href: Href) => void;
    draftRef?: RefObject<(() => TransactionFormDraft) | null>;
    rest?: SheetRest;
    restore?: TransactionFormDraft;
}

type TransactionFormProps = TransactionFormShared &
    (
        | {
              copyOf?: LogAgainDraft;
              mode: "create";
              seed?: TransactionSeed;
          }
        | { initial: Transaction; mode: "edit" }
    );

function entrySources(props: TransactionFormProps) {
    return props.mode === "edit"
        ? { copyOf: undefined, initial: props.initial, seed: undefined }
        : { copyOf: props.copyOf, initial: undefined, seed: props.seed };
}

// A call, not a ternary at the hook: `TransactionForm` sits at its complexity ceiling.
function categoryIdOf(category: Category | null) {
    return category?.id ?? null;
}

function isFeeEntry(initial: Transaction | undefined) {
    return initial?.feeForId != null;
}

function offeredWebsiteMerchant(showCoach: boolean, identity: IdentitySelection, merchant: string | null) {
    return showCoach || identity.photoUri || identity.emoji || identity.icon ? null : merchant;
}

// oxlint-disable-next-line complexity -- the form coordinates every field, stage and save path, and the move branch adds one more
export function TransactionForm(props: TransactionFormProps) {
    const nowMs = useNow();
    const { db, draftRef, mode, onDelete, onDirtyChange, onDone, onHandOff, rest, restore } = props;
    const { copyOf, initial, seed } = entrySources(props);
    const resting = rest !== undefined;
    const colors = useColors();
    const haptics = useHaptics();
    const runFlow = useAtomCommand(voidAppFlowCommand);
    const t = useTranslation();
    const { language } = useLanguage();
    const { height: windowHeight } = useWindowDimensions();
    const { height: screenHeight, width: screenWidth } = useScreenSize();
    const largeText = useAccessibilityTextSize();
    // Large text keeps the phone form: the wide panes drop the outer scroll its account list relies on.
    const wideScreen = useWideScreen();
    const tablet = useTablet();
    const roomy = wideScreen && (!tablet || windowHeight >= PAD_MIN_WINDOW);
    const wide = roomy && !largeText && mode === "create";
    const padColumns = tablet && wide;
    // Swift's `.padding(.horizontal, 20)` content box, narrowed to the pad layout's left column.
    const contentWidth = padColumns ? padLeftWidth(screenWidth) : screenWidth - 40;
    const phoneSize = windowHeight < SHORT_WINDOW && !largeText ? "compact" : "default";
    const currencyListHeight = Math.round(screenHeight * CURRENCY_LIST_FRACTION);
    const globalCurrency = useGlobalCurrency(db);

    const [nameSeed] = useState(() => initial?.note ?? copyOf?.note ?? seed?.note ?? "");
    const [notesSeed] = useState(() => restore?.notes ?? initial?.details ?? copyOf?.details ?? seed?.details ?? "");
    const [storedReceipt] = useState(() => parseReceipt(initial?.receipt));
    const [saveFailure, setSaveFailure] = useState<string | null>(null);

    // Frozen at mount: `useForm` re-applies changed `defaultValues` while untouched, and `date`/`endDate` are
    // `new Date()` here, so an inline object would re-seed both to now every render.
    const [initialValues] = useState(
        () => restore?.values ?? initialFormValues({ copyOf, db, globalCurrency, initial, nameSeed, seed })
    );

    const formErrorsOf = (value: TransactionFormValues) =>
        transactionFormErrors({
            ...value,
            categoryDeferred: lookup.queueable(value.merchant),
            currency: value.txCurrency ?? globalCurrency,
            exchangeRate: entryRateOf(value.rateEntry, value.txCurrency ?? globalCurrency),
        });

    const identityReads = useIdentityReads();
    const submitEntry = (value: TransactionFormValues): Effect.Effect<boolean> | null => {
        setSaveFailure(null);

        const entry = formEntry(value, {
            allocations: split.allocations,
            details: note.read(),
            fee: cardFee.input,
            // Read fresh: a chip pick submits from the render before its logo committed.
            identity: identityReads.draft(),
            ledgerCurrency: globalCurrency,
            mine: (total) => peopleSplit.mine(total),
            paidVia: cardFee.savedPaidVia(value.paidVia),
            receipt: seed?.receipt,
        });
        const { amount, draft: entryDraft } = entry;
        const myShare = entryDraft.amount;
        const refusal =
            peopleSplit.refusal(amount) ?? split.refusal(myShare, entry.currency) ?? installmentOrder.problem(amount);
        if (refusal !== null) {
            haptics("error");
            setSaveFailure(refusal);
            return null;
        }

        if (move.selection !== null && initial !== undefined) {
            const { account: target, profileId, profileName } = move.selection;
            return moveEntryToProfile({
                accountId: target.id,
                commit: {
                    attachments,
                    db,
                    // The form carries only a fresh scan's receipt, so the move copies the stored one.
                    draft: { ...entry.draft, receipt: entry.draft.receipt ?? initial.receipt },
                    pendingCategory: entry.pendingCategory,
                    source: "form",
                    splits: entry.splits,
                    tags: tags.commitOf(value),
                },
                entryId: initial.id,
                profileId,
            }).pipe(
                Effect.as(true),
                Effect.tap(() =>
                    Effect.sync(() => {
                        haptics("success");
                        notifySuccess({ title: t("transaction.move.moved", { profile: profileName }) });
                        onDone();
                    })
                ),
                Effect.catchCause((cause) =>
                    Effect.logError("Entry move failed", cause).pipe(
                        Effect.andThen(
                            Effect.sync(() => {
                                haptics("error");
                                setSaveFailure(t("transaction.move.failed"));
                                return false;
                            })
                        )
                    )
                )
            );
        }

        return saveEntry<
            | Effect.Error<NonNullable<ReturnType<typeof lookup.carry>>>
            | Effect.Error<NonNullable<ReturnType<typeof installmentOrder.save>>>
        >({
            commit: {
                attachments,
                carry: (savedId) => lookup.carry(savedId, value, entry.currency),
                db,
                draft: entry.draft,
                initial,
                installments: (input, writeExtras) => installmentOrder.save(input, amount, writeExtras),
                pendingCategory: entry.pendingCategory,
                shares: peopleSplit.shares(amount),
                source: "form",
                splits: entry.splits,
                tags: tags.commitOf(value),
            },
            onMissingCategory: () => flags.flag("category"),
            onMissingRate: () => {
                haptics("error");
                setSaveFailure(t("transaction.people.missingRate"));
            },
            onSaveFailed: () => {
                // Say so: un-dimming the CTA in silence reads as a missed tap. Pinned under the header, since a toast
                // would sit under this sheet and the footer must stay pressable.
                haptics("error");
                setSaveFailure(t("transaction.save.failedBody"));
            },
            onSaved: () => {
                haptics("success");
                if (mode === "create") {
                    announceSaved(value, myShare);
                }
                onDone();
                return mode === "create" && !installmentOrder.afterDone();
            },
            onScheduleFailed: () => {
                haptics("error");
                // Raised before the dismissal: the root toast outlives this route, while an alert's presenter is gone
                // once the modal tears down.
                notifyFailure({
                    body: t("transaction.save.scheduleFailedBody"),
                    title: t("transaction.save.scheduleFailedTitle"),
                });
                onDone();
            },
        });
    };

    const form = useForm({
        defaultValues: initialValues,
        listeners: {
            onChange: ({ formApi, fieldApi }) => {
                if (fieldApi.name !== "income") {
                    return;
                }
                formApi.setFieldValue("category", null);
                formApi.setFieldValue("pendingCategory", null);
                lookup.releaseCategory();
            },
        },
        onSubmit: ({ value }) => {
            const submitting = submitEntry(value);
            if (submitting === null) {
                return;
            }
            return runFlow(submitting).then((result) =>
                AsyncResult.isSuccess(result) && result.value === true ? holdSubmitting() : undefined
            );
        },
        // The footer is never disabled, so a tap with no category lands here.
        onSubmitInvalid: ({ value }) => {
            const fields = formErrorsOf(value)?.fields ?? {};
            if (fields.amount !== undefined) {
                flags.flag("amount");
            }
            if (fields.category !== undefined) {
                flags.flag("category", fields.amount === undefined);
            }
            if (fields.exchangeRate !== undefined) {
                rate.flagMissing(fields.amount === undefined && fields.category === undefined);
            }
            if (fields.amount !== undefined) {
                enterStep("amount");
            } else if (fields.category !== undefined) {
                enterStep("category");
            } else if (fields.exchangeRate !== undefined) {
                enterStep("rateCustom");
            }
        },
        validators: {
            onChange: ({ value }) => formErrorsOf(value),
        },
    });
    // Names the fields: `values` gets a fresh identity on every write, so selecting it re-renders the screen per
    // keystroke.
    const {
        txCurrency,
        isSubscription,
        category,
        pendingCategory,
        income,
        recurringType,
        coefficient,
        account,
        date,
        endDate,
        hasEndDate,
        leadDays,
        rateEntry,
        exchangeRateType,
        fee,
        feeCategoryId,
        paidVia,
        pendingTagNamesNow,
        tagIdsNow,
        uncleared,
    } = useSelector(
        form.store,
        (s) => ({
            account: s.values.account,
            category: s.values.category,
            coefficient: s.values.coefficient,
            date: s.values.date,
            endDate: s.values.endDate,
            exchangeRateType: s.values.exchangeRateType,
            fee: s.values.fee,
            feeCategoryId: s.values.feeCategoryId,
            hasEndDate: s.values.hasEndDate,
            income: s.values.income,
            isSubscription: s.values.isSubscription,
            leadDays: s.values.leadDays,
            paidVia: s.values.paidVia,
            pendingCategory: s.values.pendingCategory,
            pendingTagNamesNow: s.values.pendingTagNames,
            rateEntry: s.values.rateEntry,
            recurringType: s.values.recurringType,
            tagIdsNow: s.values.tagIds,
            txCurrency: s.values.txCurrency,
            uncleared: s.values.uncleared,
        }),
        { compare: shallowEqual }
    );
    const hasAmount = useSelector(form.store, (s) => numpadToNumber(s.values.amount) > 0);

    const unclearedEntry = useEntryUncleared({
        form,
        // A card fee is not the check: only a plain expense or income can be outstanding.
        hidden: isFeeEntry(initial),
        uncleared,
    });

    const currency = txCurrency ?? globalCurrency;
    const minorUnits = minorUnitsFor(currency);

    // Registers a FieldApi so `listeners` fire: `setFieldValue` dispatches through the mounted field, so without it the
    // cascade is a silent no-op.
    useField({ form, name: "income" });

    // Buying in installments starts at the app: its terms decide the plan, and the ladder returns to the amount next.
    const [stage, setStage] = useState<StagePosition>(() => ({
        forward: true,
        step: mode === "create" && seed?.installments === true && !income && account == null ? "account" : "amount",
    }));
    const stageStep = stage.step;
    // The name's chips are one short row, so even at large text they stay pinned over the keyboard.
    const stageInline = largeText && stageStep !== "merchant" && stageStep !== "personName";
    const [stageTurn, setStageTurn] = useState(0);
    const stageTarget = `stage-${stageTurn}`;
    // Bumped by every tap and step change: a pending pick presses only while it is the latest thing the user did.
    const namePickRef = useRef(0);
    const goStage = (step: StageStep, forward: boolean) => {
        namePickRef.current += 1;
        // Unconditional: no step arrives focused, so a standing keyboard would cover the arriving one.
        Keyboard.dismiss();
        rest?.onWake();
        setStage({ forward, step });
        setStageTurn((turn) => turn + 1);
    };
    const enterStep = (step: StageStep) => goStage(step, true);
    const leaveTo = (step: StageStep) => goStage(step, false);
    const navigation: StageNavigation = { enter: enterStep, leave: leaveTo, step: stageStep };

    const flags = useMissingFlags();
    const rate = useEntryRate({
        currency,
        date,
        db,
        exchangeRateType,
        flagRate: (announce) => flags.flag("rate", announce),
        form,
        initial,
        ledgerCurrency: globalCurrency,
        mode,
        rateEntry,
        rateShake: flags.rateShake,
        stage: navigation,
    });

    const categoriesForNamespace = useCategoriesByNamespace(db, income);
    const allAccounts = useBankAccounts(db);
    const people = usePeople(db);
    const recentNames = useRecentMerchants(db, income);
    const allTags = useTags(db);
    const savedTagIds = useTagIdsFor(db, initial?.id ?? null);
    const lookup = useMerchantLookup({
        allTags,
        categories: categoriesForNamespace,
        categoryChosen: initialValues.category !== null,
        currency,
        db,
        form,
        globalCurrency,
        income,
        nameSeed,
        onCategoryFilled: () => flags.clear("category"),
        restored: restore,
        savedTagIds,
    });
    const { identitySource, tagsSource } = lookup.sources;
    const {
        identity,
        pickerOpen,
        tile: merchantTile,
        verb: iconVerb,
    } = useEntryIdentity({
        claim: lookup.claim,
        copyOf,
        initial,
        restored: restore,
        source: identitySource,
    });
    const tags = useEntryTags({
        allTags,
        claim: lookup.claim,
        db,
        form,
        pendingTagNames: pendingTagNamesNow,
        savedTagIds,
        source: tagsSource,
        tagIds: tagIdsNow,
    });

    const accountTile = account ? <AccountTile account={account} size={20} /> : undefined;
    const cardFee = useCardFee({
        account,
        accountTile,
        amountInUsd: rate.amountInUsd,
        categories: categoriesForNamespace,
        category,
        currency,
        date,
        db,
        fee,
        feeCategoryId,
        form,
        income,
        initial,
        mode,
        paidVia,
        stage: navigation,
    });
    const schedule = useEntrySchedule({
        coefficient,
        date,
        db,
        endDate,
        form,
        hasEndDate,
        income,
        isSubscription,
        leadDays,
        recurringType,
        stage: navigation,
    });

    const favouriteCurrencies = useFavouriteCurrencies(db);
    const toggleFavourite = useToggleFavouriteCurrency(db);
    const selectCategory = (picked: Category) => {
        form.setFieldValue("category", picked);
        form.setFieldValue("pendingCategory", null);
        lookup.claim("category");
        flags.clear("category");
    };
    const [edited, setEdited] = useState(restore !== undefined);
    const split = useSplitDraft({
        categoryId: category?.id ?? null,
        currency,
        db,
        hasAmount,
        income,
        initial,
        mode,
        onEdit: () => setEdited(true),
        readAmount: () => peopleSplit.mine(numpadToNumber(form.state.values.amount)),
        restored: restore?.splitAllocations,
    });
    const installmentsNarrowed = seed?.installments === true && !income;
    const installmentOrder = useInstallmentOrder({
        account,
        banks: allAccounts,
        categoryId: categoryIdOf(category),
        currency,
        date,
        db,
        entryRate: { rate: rate.inForce, type: rate.selection.exchangeRateType },
        handOff: onHandOff,
        hasPrice: hasAmount,
        income,
        initial,
        intent: seed?.installments === true,
        isSubscription,
        mode,
        readMerchant: () => form.state.values.merchant,
        seeded: seed?.installmentDraft,
        turn: stageTurn,
    });
    const installmentPrice = useSelector(form.store, (s) => numpadToNumber(s.values.amount));
    const [accountDeclined, setAccountDeclined] = useState(
        () => restore?.accountDeclined ?? (initial != null && initial.accountId == null)
    );
    const liabilities = allAccounts.filter((candidate) => toAccountKind(candidate.kind) === "liability");

    const celebrate = useAppSettings().state.get("confetti");
    const router = useRouter();
    const createAccount = useCreateAccount();
    const containerHeight = useSharedValue(0);
    const [layoutHeight, setLayoutHeight] = useState(0);
    const keyboardOffset = layoutHeight === 0 ? 0 : Math.max(windowHeight - layoutHeight, 0);
    const heroRestTop = useDerivedValue(() => HERO_REST_TOP);
    const announceSaved = (value: TransactionFormValues, amount: number) => {
        const chosen = value.category ?? value.pendingCategory;
        const categoryName = value.category?.name ?? presetLabel(value.pendingCategory?.name ?? "", t);
        const merchant = value.merchant.trim();
        const body = [merchant ? categoryName : "", value.account?.name ?? ""].filter(Boolean).join(" · ");
        const entryCode = value.txCurrency ?? globalCurrency;
        notifySaved({
            actionLabel: t("transaction.toast.another"),
            amount: {
                label: rowAmountLabel({ amount, code: entryCode, income: value.income }, t),
                text: `${value.income ? "+" : "-"}${formatAmount(amount, entryCode, true, language)}`,
            },
            body: body || undefined,
            onActionPress: () => router.push("/transactions/create"),
            stamp: t(value.isSubscription ? "transaction.toast.subscriptionAdded" : "transaction.toast.added"),
            title: merchant || categoryName,
            tone: {
                identity: resolveTransactionIdentity({
                    categoryColor: chosen?.color ?? null,
                    categoryEmoji: chosen?.emoji ?? null,
                    categoryIcon: chosen?.icon ?? null,
                    customColor: identity.color,
                    emoji: identity.emoji,
                    icon: identity.icon,
                    imageColor: identity.photoColor,
                }),
                imageUri: identity.photoUri,
                income: value.income,
                kind: "entry",
            },
        });
        if (celebrate) {
            celebration.fire();
        }
    };

    const lookUpMerchant = () => {
        rest?.onWake();
        haptics("light");
        lookup.lookUp();
    };

    const handleTypeChange = (next: "expense" | "income") => {
        const nextIncome = next === "income";
        if (nextIncome !== income) {
            form.setFieldValue("income", nextIncome);
        }
    };

    const move = useEntryMove({
        allocations: split.allocations,
        categories: categoriesForNamespace.flatMap((parent) => [parent, ...parent.children]),
        category,
        db,
        initial,
        installmentDrafting: installmentOrder.drafting,
        isCreate: mode === "create",
        isSubscription,
    });
    const peopleSplit = usePeopleSplit({
        account,
        currency,
        db,
        income,
        initial,
        installmentDrafting: installmentOrder.drafting,
        installmentPurchase: installmentOrder.planned,
        isSubscription,
        moveSelected: move.selection !== null,
        onEdit: () => setEdited(true),
        reportSaveFailure: (message) => {
            haptics("error");
            setSaveFailure(message);
        },
        restored: restore?.people ?? copyOf?.people,
        stage: navigation,
    });
    const displayAccount = move.selection?.account ?? account;
    const displayAccountTile = displayAccount ? <AccountTile account={displayAccount} size={20} /> : undefined;

    const ctaLabel = move.selection === null ? t(ctaKey(mode, isSubscription)) : t("transaction.move.cta");

    const curtainHues = computeCurtainHues(
        {
            categoryColor: category?.color,
            foregroundColor: colors.foreground,
            identity,
            income,
            incomeColor: colors.income,
        },
        glowFromEmoji
    );

    const formDirty = useSelector(form.store, (state) => state.isDirty);
    const attachmentDraft = useAttachmentDraft({
        db,
        initial,
        mode,
        onEdit: () => setEdited(true),
        onFailure: (message) => {
            haptics("error");
            setSaveFailure(message);
        },
        restored: restore?.attachments,
        seeded: seed?.attachment,
    });
    const { attachments } = attachmentDraft;
    const dirty = formDirty || edited || identitySource === "user";
    useMirror([dirty], () => {
        onDirtyChange?.(dirty);
    });

    const note = useEntryNote({
        contentWidth,
        hidden: resting,
        onEdit: () => setEdited(true),
        seeded: notesSeed,
    });

    const readDraft = () => ({
        ...lookup.sources,
        accountDeclined,
        attachments,
        identity,
        notes: note.read(),
        people: peopleSplit.draft,
        splitAllocations: split.allocations,
        values: form.state.values,
    });
    const latestRead = useLatest(readDraft);
    // The sheet's swipe-dismiss listener reads the snapshot; the reader it holds always sees the latest commit.
    useLayoutMirror([draftRef], () => {
        if (draftRef === undefined) {
            return;
        }
        draftRef.current = () => latestRead.current();
        return () => {
            draftRef.current = null;
        };
    });

    // Narrow subscription: `useAppSettings().state` would re-render the form on every unrelated setting write.
    const coachSeen = useSetting("sentenceCoachSeen");
    const setSetting = useAppSettings().actions.setBool;
    const showCoach = mode === "create" && !coachSeen;
    const dismissCoach = () => setSetting("sentenceCoachSeen", true);

    const categorySlot = categorySlotOf({ category, pendingCategory, searching: lookup.categoryPending }, colors, t);

    const answersFor = (
        amountNumber: number,
        merchant: string,
        chosen: Category | PendingCategory | null = category ?? pendingCategory
    ): GuidedAnswers => ({
        account:
            move.selection !== null ||
            account != null ||
            accountDeclined ||
            (allAccounts.length === 0 && !seed?.accountUnresolved && !installmentsNarrowed),
        amount: amountNumber > 0,
        category: chosen !== null || lookup.queueable(merchant),
        merchant: merchant.trim() !== "",
    });

    const advance = (step: StageStep, amountNumber: number, merchant: string) => {
        const next = advanceFrom(answersFor(amountNumber, merchant), step);
        goStage(next, next !== "amount");
    };

    const stageFooter = (
        amountNumber: number,
        merchant: string,
        chosen: Category | PendingCategory | null = category ?? pendingCategory
    ): StageFooter => {
        const { onward, saves } = footerPlan(answersFor(amountNumber, merchant, chosen), stageStep);
        return {
            label: saves ? ctaLabel : t("common.next"),
            lead:
                saves &&
                offersSaveDays({
                    create: mode === "create",
                    repeating: schedule.interval !== null,
                    step: stageStep,
                }) ? (
                    <StepWhen
                        date={date}
                        daysOffered={2}
                        now={new Date(nowMs)}
                        onPick={() => enterStep("date")}
                        onSelect={(next) => {
                            namePickRef.current += 1;
                            rate.handleDateChange(next);
                        }}
                        pickLabel={t("transaction.sentence.when.pick")}
                    />
                ) : undefined,
            onPress: () => {
                if (onward === null) {
                    pressSubmit(form);
                    return;
                }
                enterStep(onward);
            },
            tone: saves ? "primary" : "muted",
        };
    };

    // `merchantSeed` is left alone: re-seeding that field mid-keystroke would take the caret with it.
    const handleMerchantChange = (next: string) => {
        form.setFieldValue("merchant", next);
        lookup.onMerchantChange(next);
    };

    // The sentence's field is uncontrolled, so moving it means re-seeding it.
    const handleStageMerchantChange = (next: string) => {
        form.setFieldValue("merchantSeed", next);
        handleMerchantChange(next);
    };

    const handleAmountChange = (next: string) => {
        form.setFieldValue("amount", next);
        flags.clear("amount");
    };

    const whenLabel = transactionWhenLabel(t, {
        date,
        interval: schedule.interval,
        language,
        now: new Date(nowMs),
    });

    const moduleSteps = { ...cardFee.steps, ...rate.steps, ...schedule.steps, ...peopleSplit.steps };

    const pickAccount = (picked: Account | null, amountNumber: number, merchant: string) => {
        move.clear();
        form.setFieldValue("account", picked);
        setAccountDeclined(picked === null);
        advance("account", amountNumber, merchant);
    };

    const pickOtherAccount = (
        profile: OtherProfileAccounts,
        picked: Account,
        amountNumber: number,
        merchant: string
    ) => {
        move.pick(profile, picked);
        setAccountDeclined(false);
        advance("account", amountNumber, merchant);
    };

    const accountStep = (amountNumber: number, merchant: string): StageStepContent => {
        const apps = income ? null : (
            <StepAccountInstallments
                accounts={allAccounts}
                onPick={(picked) => pickAccount(picked, amountNumber, merchant)}
                searchable={installmentsNarrowed}
            />
        );
        return {
            body:
                installmentsNarrowed && liabilities.length === 0 ? (
                    apps
                ) : (
                    <StepAccount
                        accounts={installmentsNarrowed ? liabilities : allAccounts}
                        after={apps}
                        allowNone={!installmentsNarrowed}
                        moveBlock={peopleSplit.hidesMove ? "hidden" : move.block}
                        onOtherSelect={(profile, picked) => pickOtherAccount(profile, picked, amountNumber, merchant)}
                        onSelect={(picked) => pickAccount(picked, amountNumber, merchant)}
                        otherProfiles={move.targets}
                        people={installmentsNarrowed ? undefined : people}
                        selectedId={displayAccount?.id ?? null}
                    />
                ),
            title: t("transaction.field.account"),
        };
    };

    const stageStepContent = (
        step: Exclude<StageStep, "amount">,
        amountNumber: number,
        merchant: string
    ): StageStepContent => {
        switch (step) {
            case "account": {
                return accountStep(amountNumber, merchant);
            }
            case "category": {
                return {
                    body: (
                        <StepCategory
                            categories={categoriesForNamespace}
                            onCreate={() => router.push("/settings/categories/create")}
                            onSelect={(picked) => {
                                selectCategory(picked);
                                advance("category", amountNumber, merchant);
                            }}
                            selectedId={category?.id ?? null}
                            wide={wide}
                        />
                    ),
                    title: t("transaction.field.category"),
                };
            }
            case "currency": {
                return {
                    body: (
                        <StepCurrency
                            favourites={favouriteCurrencies}
                            listMinHeight={currencyListHeight}
                            onSelect={(next) => {
                                rate.handleCurrencyChange(next);
                                leaveTo("amount");
                            }}
                            onToggleFavourite={toggleFavourite}
                            searchPlaceholder={t("onboarding.currency.picker.searchPlaceholder")}
                            selected={currency}
                            wide={wide}
                        />
                    ),
                    title: t("onboarding.currency.picker.title"),
                };
            }
            case "date": {
                return {
                    body: <StepDate date={date} onChange={rate.handleDateChange} withTime />,
                    title: t("transaction.field.date"),
                };
            }
            case "merchant": {
                return {
                    bare: true,
                    body: (
                        <MerchantChips
                            names={merchantNames(merchant, recentNames)}
                            onPick={(name) => {
                                form.setFieldValue("merchantSeed", name);
                                form.setFieldValue("merchant", name);
                                namePickRef.current += 1;
                                const pick = namePickRef.current;
                                // Pressed after the lookup lands, or the save outruns the category and logo.
                                void lookup.settleMerchant(name).then((open) => {
                                    const {
                                        category: settled,
                                        merchant: current,
                                        pendingCategory: pending,
                                    } = form.state.values;
                                    if (open && pick === namePickRef.current && current === name) {
                                        stageFooter(amountNumber, name, settled ?? pending).onPress();
                                    }
                                });
                            }}
                            value={merchant}
                        />
                    ),
                    title: t("transaction.field.name"),
                };
            }
            case "when": {
                return {
                    body: (
                        <StepWhen
                            date={date}
                            now={new Date(nowMs)}
                            onPick={() => enterStep("date")}
                            onSelect={(next) => {
                                rate.handleDateChange(next);
                                advance("when", amountNumber, merchant);
                            }}
                            pickLabel={t("transaction.sentence.when.pick")}
                        />
                    ),
                    title: t("transaction.field.date"),
                };
            }
            default: {
                return moduleSteps[step](amountNumber);
            }
        }
    };

    const renderStage = (amountText: string, merchant: string) => {
        const amountNumber = numpadToNumber(amountText);
        if (stageStep === "amount") {
            return (
                <TransactionFormAmountPad
                    code={currency}
                    footer={stageFooter(amountNumber, merchant)}
                    forward={stage.forward}
                    label={t("transaction.field.amount")}
                    minorUnits={minorUnits}
                    onChange={(next) => {
                        form.setFieldValue("amount", next);
                        flags.clear("amount");
                    }}
                    onCodePress={() => enterStep("currency")}
                    // Inline, the sentence that shows the amount has scrolled away.
                    showDisplay={stageInline}
                    stepKey="amount"
                    value={amountText}
                />
            );
        }
        const { bare, body, footer, rightAction, title } = stageStepContent(stageStep, amountNumber, merchant);
        return (
            <TransactionStage
                bare={bare}
                backLabel={t("common.back")}
                footer={
                    footer ??
                    (stageStep === "account" &&
                    allAccounts.length === 0 &&
                    move.selection === null &&
                    !installmentsNarrowed
                        ? {
                              label: t("transaction.account.create"),
                              onPress: createAccount,
                              tone: "primary",
                          }
                        : stageFooter(amountNumber, merchant))
                }
                forward={stage.forward}
                onBack={() => leaveTo(backStepOf(stageStep))}
                rightAction={rightAction}
                stepKey={stageStep}
                title={title}
            >
                {body}
            </TransactionStage>
        );
    };

    const stageFields = (
        <SubscribeFields
            selector={(s) => ({ amount: s.values.amount, merchant: s.values.merchant })}
            store={form.store}
        >
            {({ amount, merchant }) => renderStage(amount, merchant)}
        </SubscribeFields>
    );

    const websiteSheetRef = useRef<BottomSheetModal>(null);
    const [websiteMerchant, setWebsiteMerchant] = useState("");
    const unfoundMerchant = useSelector(form.store, (s) =>
        lookup.unfoundMerchant(s.values.merchant) ? s.values.merchant.trim() : null
    );
    const offeredMerchant = offeredWebsiteMerchant(showCoach, identity, unfoundMerchant);
    const websiteOffer =
        offeredMerchant === null ? undefined : (
            <Pressable
                accessibilityRole="button"
                onPress={() => {
                    Keyboard.dismiss();
                    setWebsiteMerchant(offeredMerchant);
                    websiteSheetRef.current?.present();
                }}
            >
                <MetaLine
                    qualifier={t("transaction.website.add")}
                    qualifierIsAction
                    statement={t("transaction.website.offer", { merchant: offeredMerchant })}
                />
            </Pressable>
        );

    const sentenceProps = {
        moveNote: move.note,
        coach: showCoach ? (
            <Pressable
                accessibilityLabel={t("transaction.sentence.coachDismiss")}
                accessibilityRole="button"
                onPress={dismissCoach}
            >
                <MetaLine
                    qualifier={t("transaction.sentence.coachDismiss")}
                    qualifierIsAction
                    statement={t("transaction.sentence.coach")}
                />
            </Pressable>
        ) : (
            websiteOffer
        ),
        extras: [rate.line, split.line, note.line].filter((line) => line !== null),
        onAccountPress: () => enterStep("account"),
        onAmountPress: () => leaveTo("amount"),
        onCategoryPress: () => enterStep("category"),
        onCurrencyPress: () => enterStep("currency"),
        onFeePress: () => enterStep("fee"),
        onKindPress: () => {
            if (rest !== undefined) {
                rest.onWake();
                return;
            }
            handleTypeChange(income ? "expense" : "income");
        },
        onMerchantPress: () => enterStep("merchant"),
        onWhenPress: () => enterStep("when"),
        paidVia: cardFee.paidVia,
        rest:
            rest === undefined
                ? undefined
                : {
                      addAccessibilityLabel: t("transaction.sentence.add.moreLabel"),
                      addLabel: t("transaction.sentence.add.more"),
                      onWake: rest.onWake,
                  },
        // Installments sits up front: in the last row it wrapped below the fold and people never found it.
        verbs: [
            iconVerb,
            ...(peopleSplit.hidesInstallments ? [] : installmentOrder.verbs(hasAmount, installmentPrice)),
            tags.verb,
            split.verb,
            ...(peopleSplit.verb === null ? [] : [peopleSplit.verb]),
            schedule.verb,
            note.verb,
            attachmentDraft.verb,
            ...(move.selection === null ? cardFee.verbs : []),
            ...rate.verbs,
            ...unclearedEntry.verbs,
        ],
    } satisfies Partial<ComponentProps<typeof TransactionSentenceBody>>;

    const sentenceBody = (amount: string, merchantSeed: string, size: SentenceSize) => {
        const amountNumber = numpadToNumber(amount);
        return (
            <TransactionSentenceBody
                {...sentenceProps}
                account={displayAccount?.name ?? null}
                accountTile={displayAccountTile}
                amount={amountNumber <= 0 ? null : formatAmount(amountNumber, currency, true, language)}
                amountFigure={{ amount: amountNumber, code: currency }}
                category={categorySlot.label}
                categoryFlagged={flags.category.flagged}
                categoryPending={lookup.categoryPending}
                categoryShake={flags.category.shake}
                categoryTile={categorySlot.tile}
                column={padColumns}
                contentWidth={contentWidth}
                activeSlot={resting ? null : STEP_SLOTS[stageStep]}
                onLayout={rest?.onHeight}
                feeLine={move.selection === null ? cardFee.line(amountNumber) : undefined}
                people={peopleSplit.clause(amountNumber)}
                rate={rate.clause(amountNumber)}
                amountFlagged={flags.amount.flagged}
                amountShake={flags.amount.shake}
                fee={move.selection === null ? cardFee.label(amountNumber) : null}
                labels={sentenceLabelsOf(t, {
                    accountDeclined,
                    currency,
                    feeTitle: cardFee.title,
                    income,
                    language,
                })}
                merchant={merchantSeed.length === 0 ? null : merchantSeed}
                merchantField={
                    stageStep === "merchant" && !resting
                        ? {
                              maxLength: MAX_NAME_LENGTH,
                              onChange: handleStageMerchantChange,
                          }
                        : undefined
                }
                merchantTile={merchantTile}
                size={size}
                when={whenLabel}
                whenDefault={whenIsToday({
                    date,
                    interval: schedule.interval,
                    now: new Date(nowMs),
                })}
            />
        );
    };

    return (
        // Its own PortalProvider: PanelUI's host sits above `LanguageProvider`, so a sheet portalled there loses it and
        // `useTranslation` throws.
        <PortalProvider>
            <View
                className="flex-1"
                onLayout={(e) => {
                    containerHeight.set(e.nativeEvent.layout.height);
                    setLayoutHeight(e.nativeEvent.layout.height);
                }}
            >
                {/* First, so an Android sheet's own header (`cta.android.tsx`) lands above the scroller. */}
                <SubscribeFields
                    selector={(s) => ({
                        amount: s.values.amount,
                        busy: s.isSubmitting,
                        merchant: s.values.merchant,
                    })}
                    store={form.store}
                >
                    {({ amount, busy, merchant }) => (
                        <TransactionFormCta
                            deleteLabel={t("common.delete")}
                            deleteTint={colors.danger}
                            lookupBusy={lookup.pending}
                            lookupLabel={t("transaction.cta.lookup")}
                            onDelete={onDelete}
                            onLookup={mode === "edit" ? lookUpMerchant : undefined}
                            sheet={
                                mode === "edit"
                                    ? { title: resting ? undefined : t("transaction.edit.title") }
                                    : undefined
                            }
                            save={{
                                blockedTint: colors.subtle,
                                busy,
                                label: ctaLabel,
                                onPress: () => pressSubmit(form),
                                ready: entryWhole(answersFor(numpadToNumber(amount), merchant)),
                            }}
                        />
                    )}
                </SubscribeFields>

                {wide ? (
                    <SubscribeFields
                        selector={(s) => ({
                            amount: s.values.amount,
                            busy: s.isSubmitting,
                            merchant: s.values.merchant,
                            merchantSeed: s.values.merchantSeed,
                        })}
                        store={form.store}
                    >
                        {({ amount, busy, merchant, merchantSeed }) => {
                            const amountNumber = numpadToNumber(amount);
                            // The pad's columns keep the amount on the right, so the left calls its step the category.
                            const shownStep = padColumns && stageStep === "amount" ? "category" : stageStep;
                            const stageContent =
                                shownStep === "amount"
                                    ? undefined
                                    : stageStepContent(shownStep, amountNumber, merchant);
                            const stageAction =
                                stageContent?.footer ??
                                (shownStep === "account" &&
                                allAccounts.length === 0 &&
                                move.selection === null &&
                                !installmentsNarrowed
                                    ? {
                                          label: t("transaction.account.create"),
                                          onPress: createAccount,
                                          tone: "primary" as const,
                                      }
                                    : undefined);
                            const cta = (
                                <WideSubmit
                                    busy={busy}
                                    label={ctaLabel}
                                    onPress={() => pressSubmit(form)}
                                    ready={entryWhole(answersFor(amountNumber, merchant))}
                                />
                            );
                            const sentence = (
                                <View className="gap-4">
                                    <InlineFailure message={saveFailure} />
                                    {sentenceBody(amount, merchantSeed, padColumns ? "default" : "wide")}
                                    {attachments.length > 0 && !resting ? (
                                        <View style={{ width: contentWidth }}>
                                            <AttachmentStrip
                                                attachments={attachments}
                                                menu={attachmentDraft.menu}
                                                onPreview={attachmentDraft.preview}
                                                onRemove={attachmentDraft.remove}
                                            />
                                        </View>
                                    ) : null}
                                    {storedReceipt !== null && initial && !resting ? (
                                        <View style={{ width: contentWidth }}>
                                            <ReceiptLines
                                                {...storedReceipt}
                                                currency={initial.currency ?? globalCurrency}
                                                total={peopleSplit.initialTotal}
                                                visibleLines={RECEIPT_VISIBLE_LINES}
                                            />
                                        </View>
                                    ) : null}
                                    {note.item === null ? null : <NoteHost width={contentWidth}>{note.item}</NoteHost>}
                                </View>
                            );
                            const stageNode = (
                                <View className={stageOwnsPad(shownStep) ? undefined : "flex-1"}>
                                    <StageTabs active={shownStep} hideAmount={padColumns} onSelect={enterStep} wide />
                                    {stageContent?.rightAction ? (
                                        <View className="flex-row justify-end pt-3">
                                            <WideStageRightAction
                                                label={stageContent.rightAction.label}
                                                onPress={stageContent.rightAction.onPress}
                                            />
                                        </View>
                                    ) : null}
                                    <View className={stageOwnsPad(shownStep) ? "pt-4" : "flex-1 pt-4"}>
                                        {shownStep === "amount" ? (
                                            <WideAmountStage
                                                amount={amountNumber}
                                                code={currency}
                                                onChangeCurrency={() => enterStep("currency")}
                                            />
                                        ) : (
                                            <>
                                                {stageContent?.body}
                                                {stageAction ? (
                                                    <WideStageAction
                                                        label={stageAction.label}
                                                        onPress={stageAction.onPress}
                                                        tone={stageAction.tone}
                                                    />
                                                ) : null}
                                            </>
                                        )}
                                    </View>
                                </View>
                            );
                            const stageTypes =
                                shownStep !== "merchant" &&
                                stageTakesTyping(shownStep, installmentsNarrowed) &&
                                !note.focused;
                            if (padColumns) {
                                return (
                                    <PadTransactionLayout
                                        amount={amountNumber}
                                        code={currency}
                                        cta={cta}
                                        minorUnits={minorUnits}
                                        onChangeAmount={handleAmountChange}
                                        onChangeCurrency={() => enterStep("currency")}
                                        padHidden={widePadHidden(stageStep, installmentsNarrowed)}
                                        sentence={sentence}
                                        stage={stageNode}
                                        stageMeasured={stageOwnsPad(shownStep)}
                                        stageTypes={stageTypes}
                                        top={WIDE_TOP}
                                        value={amount}
                                    />
                                );
                            }
                            return (
                                <WideTransactionLayout
                                    cta={cta}
                                    pad={
                                        widePadHidden(stageStep, installmentsNarrowed) ? (
                                            <WideAmountFigure
                                                amount={amountNumber}
                                                code={currency}
                                                label={t("transaction.field.amount")}
                                            />
                                        ) : (
                                            <AmountNumpad
                                                code={currency}
                                                glyphSize={24}
                                                keyRadius={18}
                                                keySize={WIDE_KEY_SIZE}
                                                minorUnits={minorUnits}
                                                onChange={handleAmountChange}
                                                showDisplay={false}
                                                value={amount}
                                            />
                                        )
                                    }
                                    sentence={sentence}
                                    stage={stageNode}
                                    stageMeasured={stageOwnsPad(shownStep)}
                                    stageTypes={stageTypes}
                                    top={WIDE_TOP}
                                />
                            );
                        }}
                    </SubscribeFields>
                ) : (
                    <>
                        <FormScroll
                            blurred={pickerOpen}
                            bottomInset={resting ? 0 : 40}
                            curtainHues={curtainHues}
                            failure={saveFailure}
                            followsStage={stageInline}
                            sheet={mode === "edit"}
                        >
                            <SubscribeFields
                                selector={(s) => ({ amount: s.values.amount, merchantSeed: s.values.merchantSeed })}
                                store={form.store}
                            >
                                {({ amount, merchantSeed }) => (
                                    <FormScrollItem>{sentenceBody(amount, merchantSeed, phoneSize)}</FormScrollItem>
                                )}
                            </SubscribeFields>

                            {attachments.length > 0 && !resting ? (
                                <FormScrollItem>
                                    <View style={{ width: contentWidth }}>
                                        <AttachmentStrip
                                            attachments={attachments}
                                            menu={attachmentDraft.menu}
                                            onPreview={attachmentDraft.preview}
                                            onRemove={attachmentDraft.remove}
                                        />
                                    </View>
                                </FormScrollItem>
                            ) : null}

                            {storedReceipt !== null && initial && !resting ? (
                                <FormScrollItem>
                                    <View style={{ width: contentWidth }}>
                                        <ReceiptLines
                                            {...storedReceipt}
                                            currency={initial.currency ?? globalCurrency}
                                            total={peopleSplit.initialTotal}
                                            visibleLines={RECEIPT_VISIBLE_LINES}
                                        />
                                    </View>
                                </FormScrollItem>
                            ) : null}

                            {note.item}

                            {stageInline && !resting ? (
                                <>
                                    <FormScrollStageTarget id={stageTarget} key={stageTarget} />
                                    <FormScrollItem>
                                        <View style={{ width: contentWidth }}>
                                            <StagePartContext value="inline">{stageFields}</StagePartContext>
                                        </View>
                                    </FormScrollItem>
                                </>
                            ) : null}
                        </FormScroll>

                        {/* Only steps with a text field lift over the keyboard. Hidden, not unmounted,
                        while the note types. Directly in the sheet, offset by its top: the keyboard's
                        screen position is compared to its frame. */}
                        {resting ? null : (
                            <KeyboardAvoidingView
                                behavior="padding"
                                className={note.focused ? "hidden" : undefined}
                                keyboardVerticalOffset={keyboardOffset}
                                enabled={stageTakesTyping(stageStep, installmentsNarrowed) && !stageInline}
                            >
                                {/* With no inline part to hold the body, the pinned one draws the whole step. */}
                                <StagePartContext value={stageInline ? "pinned" : null}>{stageFields}</StagePartContext>
                            </KeyboardAvoidingView>
                        )}
                    </>
                )}

                <SubscribeFields selector={(s) => ({ amount: s.values.amount })} store={form.store}>
                    {({ amount }) => (
                        <>
                            {installmentOrder.sheet(numpadToNumber(amount))}
                            {split.sheet(peopleSplit.mine(numpadToNumber(amount)))}
                        </>
                    )}
                </SubscribeFields>
                {tags.sheet}

                {schedule.sheet}

                <IdentityFlyUpLayer
                    color={identity.color}
                    containerHeight={containerHeight}
                    emoji={identity.emoji}
                    icon={identity.icon}
                    income={income}
                    onDismiss={router.back}
                    photoUri={identity.photoUri}
                    restTop={heroRestTop}
                    variant="transaction"
                />

                <PortalHost />
                <MerchantWebsiteSheet merchant={websiteMerchant} onUse={lookup.applyWebsite} ref={websiteSheetRef} />
            </View>
        </PortalProvider>
    );
}

// The user's own names first, narrowed by what is typed, then the catalogue's.
function merchantNames(query: string, recent: readonly string[]) {
    const needle = query.trim().toLocaleLowerCase();
    const own = needle === "" ? recent : recent.filter((name) => name.toLocaleLowerCase().includes(needle));
    return [...new Set([...own, ...suggestMerchants(query, MERCHANT_SUGGESTION_LIMIT, recent)])];
}

function stageTakesTyping(step: StageStep, installmentsNarrowed: boolean) {
    return (
        step === "merchant" ||
        step === "personName" ||
        step === "currency" ||
        (step === "account" && installmentsNarrowed)
    );
}

function stageOwnsPad(step: StageStep) {
    return step === "rate" || step === "rateCustom" || step === "rateUsd" || step === "fee" || step === "share";
}

// These steps own the keyboard or a pad of their own, so the docked one would fight them.
function widePadHidden(step: StageStep, installmentsNarrowed: boolean) {
    return stageTakesTyping(step, installmentsNarrowed) || stageOwnsPad(step);
}

function categorySlotOf(
    {
        category,
        pendingCategory,
        searching,
    }: { category: Category | null; pendingCategory: PendingCategory | null; searching: boolean },
    colors: ReturnType<typeof useColors>,
    t: TranslateFn
) {
    const label = category?.name ?? (pendingCategory == null ? null : presetLabel(pendingCategory.name, t));
    if (searching) {
        return { label, tile: <ThinkingOrb state="searching" /> };
    }
    if (!category && !pendingCategory) {
        return { label, tile: undefined };
    }
    const chosenCategoryTint = category?.income ? colors.income : (category?.color ?? colors.foreground);
    const categoryGlyphTint = category ? chosenCategoryTint : (pendingCategory?.color ?? colors.muted);
    return {
        label,
        tile: (
            <CategoryIcon color={categoryGlyphTint} name={category ? category.icon : pendingCategory?.icon} size={20} />
        ),
    };
}
