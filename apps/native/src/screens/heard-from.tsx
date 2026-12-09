import AiChat02Icon from "@hugeicons-pro/core-stroke-rounded/AiChat02Icon";
import AppStoreIcon from "@hugeicons-pro/core-stroke-rounded/AppStoreIcon";
import InstagramIcon from "@hugeicons-pro/core-stroke-rounded/InstagramIcon";
import Linkedin01Icon from "@hugeicons-pro/core-stroke-rounded/Linkedin01Icon";
import MoreHorizontalIcon from "@hugeicons-pro/core-stroke-rounded/MoreHorizontalIcon";
import NewTwitterIcon from "@hugeicons-pro/core-stroke-rounded/NewTwitterIcon";
import PlayStoreIcon from "@hugeicons-pro/core-stroke-rounded/PlayStoreIcon";
import RedditIcon from "@hugeicons-pro/core-stroke-rounded/RedditIcon";
import Search01Icon from "@hugeicons-pro/core-stroke-rounded/Search01Icon";
import TiktokIcon from "@hugeicons-pro/core-stroke-rounded/TiktokIcon";
import UserGroupIcon from "@hugeicons-pro/core-stroke-rounded/UserGroupIcon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import type { IconSvgElement } from "@hugeicons/react-native";
import * as Cause from "effect/Cause";
import { useRouter } from "expo-router";
import { Button } from "panelui-native/components/button";
import { Input } from "panelui-native/components/input";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import type { ScrollViewInstance } from "react-native";

import { CloseToolbar } from "@/components/close-toolbar";
import { Text } from "@/components/text";
import { useDatabase } from "@/contexts/local-data-context";
import { HEARD_FROM_DETAIL_MAX, heardFromOrder, heardFromProperties } from "@/domain/heard-from";
import type { HeardFromSource } from "@/domain/heard-from";
import type { TranslationKey } from "@/i18n/catalog";
import { useTranslation } from "@/i18n/context";
import { useOnMount } from "@/lib/lifecycle";
import { posthog } from "@/lib/posthog";
import { SILENT } from "@/state/atom-command";
import { appAtomRegistry } from "@/state/atom-registry";
import { clearHeardFromDueCommand } from "@/state/lifecycle-commands";
import { fireAtomCommand } from "@/state/use-atom-action";
import { useColors } from "@/theme/use-colors";

const ICONS: Record<HeardFromSource, IconSvgElement> = {
    ai_assistant: AiChat02Icon,
    app_store: Platform.OS === "android" ? PlayStoreIcon : AppStoreIcon,
    friend: UserGroupIcon,
    instagram: InstagramIcon,
    linkedin: Linkedin01Icon,
    other: MoreHorizontalIcon,
    reddit_hn: RedditIcon,
    search: Search01Icon,
    tiktok: TiktokIcon,
    x: NewTwitterIcon,
};

const LABELS = {
    ai_assistant: "onboarding.heardFrom.source.ai_assistant",
    app_store: "onboarding.heardFrom.source.app_store",
    friend: "onboarding.heardFrom.source.friend",
    instagram: "onboarding.heardFrom.source.instagram",
    linkedin: "onboarding.heardFrom.source.linkedin",
    other: "onboarding.heardFrom.source.other",
    reddit_hn: "onboarding.heardFrom.source.reddit_hn",
    search: "onboarding.heardFrom.source.search",
    tiktok: "onboarding.heardFrom.source.tiktok",
    x: "onboarding.heardFrom.source.x",
} as const satisfies Record<HeardFromSource, TranslationKey>;

export function HeardFrom() {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const colors = useColors();
    const [order] = useState(() => heardFromOrder());
    const [picked, setPicked] = useState<HeardFromSource | null>(null);
    const [detail, setDetail] = useState("");
    const answered = useRef(false);
    const scrollRef = useRef<ScrollViewInstance>(null);

    useOnMount(() => {
        fireAtomCommand(
            appAtomRegistry,
            clearHeardFromDueCommand,
            db,
            {
                onFailure: (cause) =>
                    console.warn("[outlayr] clearing the heard-from question failed", Cause.squash(cause)),
            },
            SILENT
        );
    });

    const close = () => {
        router.back();
    };

    const answer = (source: HeardFromSource) => {
        if (answered.current) {
            return;
        }
        answered.current = true;
        posthog?.capture("heard_from_answered", heardFromProperties(source, detail));
        close();
    };

    const choose = (source: HeardFromSource) => {
        setPicked(source);
        if (source !== "other") {
            answer(source);
        }
    };

    const revealField = () => {
        if (picked === "other") {
            scrollRef.current?.scrollToEnd();
        }
    };

    return (
        <KeyboardAvoidingView behavior="padding" className="bg-background flex-1">
            <CloseToolbar placement="left" />
            <ScrollView
                className="flex-1"
                contentContainerClassName="px-5 pt-4 pb-8"
                contentInsetAdjustmentBehavior="automatic"
                keyboardShouldPersistTaps="handled"
                onContentSizeChange={revealField}
                onLayout={revealField}
                ref={scrollRef}
            >
                <View accessibilityRole="radiogroup" className="border-border border-t">
                    {order.map((source) => (
                        <Pressable
                            accessibilityRole="radio"
                            accessibilityState={{ checked: picked === source }}
                            className="border-border flex-row items-center gap-3.5 border-b py-3.5 active:opacity-70"
                            key={source}
                            onPress={() => choose(source)}
                        >
                            <HugeiconsIcon
                                color={picked === source ? colors.tint : colors.muted}
                                icon={ICONS[source]}
                                size={20}
                            />
                            <View className="flex-1">
                                <Text className="text-body text-foreground">{t(LABELS[source])}</Text>
                                {source === "ai_assistant" ? (
                                    <Text className="text-footnote text-muted">
                                        {t("onboarding.heardFrom.source.ai_assistant.hint")}
                                    </Text>
                                ) : null}
                            </View>
                        </Pressable>
                    ))}
                </View>
                {picked === "other" ? (
                    <View className="gap-3 pt-4">
                        <Input
                            autoFocus
                            maxLength={HEARD_FROM_DETAIL_MAX}
                            onChangeText={setDetail}
                            onSubmitEditing={() => answer("other")}
                            placeholder={t("onboarding.heardFrom.detail")}
                            returnKeyType="done"
                            selectionColor={colors.tint}
                            value={detail}
                        />
                        <Button className="rounded-full" fullWidth onPress={() => answer("other")} variant="primary">
                            {t("common.done")}
                        </Button>
                    </View>
                ) : null}
                <Pressable accessibilityRole="button" className="items-center py-4 active:opacity-70" onPress={close}>
                    <Text className="text-muted text-subtitle font-sans-semibold">
                        {t("onboarding.heardFrom.skip")}
                    </Text>
                </Pressable>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}
