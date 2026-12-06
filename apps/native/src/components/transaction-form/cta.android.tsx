import Delete02Icon from "@hugeicons-pro/core-stroke-rounded/Delete02Icon";
import Search01Icon from "@hugeicons-pro/core-stroke-rounded/Search01Icon";
import { Stack } from "expo-router";
import { Pressable } from "react-native";

import { SheetHeader, SheetHeaderIconButton, SheetHeaderTextButton } from "@/components/sheet-header";
import { Text } from "@/components/text";
import { useTranslation } from "@/i18n/context";
import { useLatest } from "@/lib/lifecycle";
import { withAlpha } from "@/theme/shade";
import { useMaterialColors } from "@/theme/use-material-colors";

import type { TransactionFormCta as TransactionFormCtaBase, TransactionFormCtaProps } from "./cta";

const PRESSED_ALPHA = 0.1;

const BLOCKED_ALPHA = 0.38;

/** Stable handlers, so a keystroke in the form does not rebuild the bar. */
interface CtaHandlers {
    onDelete?: () => void;
    onLookup?: () => void;
    onSave?: () => void;
}

/** Primitives only, so an unchanged bar compares as unchanged. */
type CtaBarProps = Pick<TransactionFormCtaProps, "deleteLabel" | "lookupBusy" | "lookupLabel"> &
    CtaHandlers & {
        inSheet: boolean;
        saveBusy: boolean;
        saveLabel?: string;
        saveReady: boolean;
        sheetTitle?: string;
    };

// A blocked Save stays pressable, as on iOS: the press says what is missing.
function DialogSave({
    busy,
    label,
    onPress,
    ready,
}: {
    busy: boolean;
    label: string;
    onPress: () => void;
    ready: boolean;
}) {
    const m3 = useMaterialColors();
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: busy }}
            android_ripple={{ color: withAlpha(m3.primary, PRESSED_ALPHA) }}
            className="h-10 justify-center overflow-hidden rounded-full px-3"
            disabled={busy}
            onPress={onPress}
        >
            <Text
                className="font-sans-medium text-caption"
                style={{ color: ready && !busy ? m3.primary : withAlpha(m3.onSurface, BLOCKED_ALPHA) }}
            >
                {label}
            </Text>
        </Pressable>
    );
}

function CtaBar({
    deleteLabel,
    lookupBusy,
    lookupLabel,
    onDelete,
    onLookup,
    onSave,
    inSheet,
    saveBusy,
    saveLabel,
    saveReady,
    sheetTitle,
}: CtaBarProps) {
    const t = useTranslation();
    const label = saveLabel ?? t("common.save");
    if (inSheet) {
        return (
            <SheetHeader title={sheetTitle}>
                {onLookup ? (
                    <SheetHeaderIconButton
                        accessibilityLabel={lookupLabel ?? ""}
                        disabled={lookupBusy === true}
                        icon={Search01Icon}
                        onPress={onLookup}
                    />
                ) : null}
                {onDelete ? (
                    <SheetHeaderIconButton
                        accessibilityLabel={deleteLabel ?? ""}
                        destructive
                        icon={Delete02Icon}
                        onPress={onDelete}
                    />
                ) : null}
                {onSave ? <SheetHeaderTextButton disabled={saveBusy} label={label} onPress={onSave} /> : null}
            </SheetHeader>
        );
    }
    if (!onSave) {
        return null;
    }
    return (
        <Stack.Toolbar placement="right">
            <Stack.Toolbar.View>
                <DialogSave busy={saveBusy} label={label} onPress={onSave} ready={saveReady} />
            </Stack.Toolbar.View>
        </Stack.Toolbar>
    );
}

// A sheet (edit) has no app bar, so its actions go in the `SheetHeader` it draws first: render this before the
// form's scroller so that header lands on top.
export const TransactionFormCta: typeof TransactionFormCtaBase = (props) => {
    // The native app bar keeps the handlers it first registered, so they read the latest props through this ref.
    const handlers = useLatest(props);
    const remove = () => handlers.current.onDelete?.();
    const lookup = () => handlers.current.onLookup?.();
    const press = () => handlers.current.save?.onPress();
    return (
        <CtaBar
            deleteLabel={props.deleteLabel}
            inSheet={props.sheet !== undefined}
            lookupBusy={props.onLookup !== undefined && props.lookupBusy === true}
            lookupLabel={props.lookupLabel}
            onDelete={props.onDelete === undefined ? undefined : remove}
            onLookup={props.onLookup === undefined ? undefined : lookup}
            onSave={props.save === undefined ? undefined : press}
            saveBusy={props.save?.busy === true}
            saveLabel={props.save?.label}
            saveReady={props.save?.ready === true}
            sheetTitle={props.sheet?.title}
        />
    );
};
