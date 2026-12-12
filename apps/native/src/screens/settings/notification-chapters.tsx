import BankIcon from "@hugeicons-pro/core-stroke-rounded/BankIcon";
import Tick02Icon from "@hugeicons-pro/core-stroke-rounded/Tick02Icon";
import Wallet01Icon from "@hugeicons-pro/core-stroke-rounded/Wallet01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { View } from "react-native";

import { RowAmount } from "@/components/amount-text";
import { OutlayrMark } from "@/components/outlayr-mark";
import { Text } from "@/components/text";
import { useDatabase } from "@/contexts/local-data-context";
import { useGlobalCurrency } from "@/data/app-meta";
import { bankTextSample } from "@/domain/bank-text-sample";
import { useTranslation } from "@/i18n/context";
import { useColors } from "@/theme/use-colors";

function EnabledSwitch() {
    const colors = useColors();
    return (
        <View className="bg-tint h-8 w-13 justify-center rounded-full px-1">
            <View className="bg-background ml-auto size-6 items-center justify-center rounded-full">
                <HugeiconsIcon color={colors.tint} icon={Tick02Icon} size={16} strokeWidth={2.5} />
            </View>
        </View>
    );
}

function AccessVisual() {
    const t = useTranslation();
    return (
        <View className="flex-1 justify-center gap-3 px-4">
            <View className="flex-row items-center gap-3 px-2">
                <OutlayrMark size={32} />
                <Text className="text-foreground text-title font-sans-semibold">Outlayr</Text>
            </View>
            <View className="bg-surface flex-row items-center gap-2 rounded-2xl px-4 py-3">
                <Text className="text-foreground text-body font-sans-medium flex-1">
                    {t("settings.wallet.allowAccess")}
                </Text>
                <EnabledSwitch />
            </View>
        </View>
    );
}

function AppsVisual() {
    const t = useTranslation();
    const colors = useColors();
    return (
        <View className="flex-1 justify-center gap-2 px-4">
            <Text className="text-muted text-subtitle font-sans-medium px-2">
                {t("settings.wallet.sourcesSection")}
            </Text>
            <View className="bg-surface rounded-2xl px-3">
                <View className="border-border flex-row items-center gap-2 border-b py-2">
                    <HugeiconsIcon color={colors.foreground} icon={Wallet01Icon} size={19} />
                    <Text className="text-foreground text-body flex-1">Google Wallet</Text>
                    <EnabledSwitch />
                </View>
                <View className="flex-row items-center gap-2 py-2">
                    <HugeiconsIcon color={colors.foreground} icon={BankIcon} size={19} />
                    <Text className="text-foreground text-body flex-1">{t("settings.wallet.guide.bankApp")}</Text>
                    <EnabledSwitch />
                </View>
            </View>
        </View>
    );
}

function SendersVisual() {
    const t = useTranslation();
    return (
        <View className="flex-1 justify-center gap-2 px-4">
            <Text className="text-muted text-subtitle font-sans-medium px-2">{t("settings.wallet.messages")}</Text>
            <View className="bg-surface flex-row items-center gap-2 rounded-2xl px-4 py-3">
                <Text className="text-foreground text-body font-sans-semibold flex-1">1234</Text>
                <EnabledSwitch />
            </View>
        </View>
    );
}

const sample = bankTextSample(new Date(0));

function LogVisual({ texts = false }: { texts?: boolean }) {
    const t = useTranslation();
    const db = useDatabase();
    const currency = useGlobalCurrency(db);
    const colors = useColors();
    return (
        <View className="flex-1 justify-center gap-2 px-4">
            <Text className="text-foreground text-title font-sans-semibold px-2">{t("nav.tab.log")}</Text>
            <View className="bg-surface flex-row items-center gap-2 rounded-2xl px-3 py-4">
                <View className="bg-income size-7 items-center justify-center rounded-full">
                    <HugeiconsIcon color={colors.background} icon={Tick02Icon} size={17} strokeWidth={2.5} />
                </View>
                <Text className="text-foreground text-body flex-1" numberOfLines={1}>
                    {texts ? sample.name : t("settings.wallet.guide.purchase")}
                </Text>
                <RowAmount
                    amount={texts ? sample.amount : 12}
                    code={texts ? sample.currency : currency}
                    income={texts}
                    isFuture={false}
                />
            </View>
        </View>
    );
}

function TextLogVisual() {
    return <LogVisual texts />;
}

export const notificationChapters = [
    {
        direction: "settings.wallet.guide.accessDirection",
        label: "settings.wallet.guide.access",
        title: "settings.wallet.accessRow",
        visual: AccessVisual,
    },
    {
        direction: "settings.wallet.guide.appsDirection",
        label: "settings.wallet.guide.apps",
        title: "settings.wallet.guide.bankPickTitle",
        visual: AppsVisual,
    },
    {
        direction: "settings.wallet.guide.logDirection",
        label: "nav.tab.log",
        title: "settings.wallet.guide.linkedCheckTitle",
        visual: LogVisual,
    },
] as const;

export const textChapters = [
    {
        ...notificationChapters[0],
        direction: "settings.wallet.guide.textAccessDirection",
    },
    {
        direction: "settings.wallet.guide.senderDirection",
        label: "settings.wallet.sendersSection",
        title: "settings.wallet.guide.chooseSenders",
        visual: SendersVisual,
    },
    {
        direction: "settings.wallet.guide.textLogDirection",
        label: "nav.tab.log",
        title: "settings.wallet.guide.checkLog",
        visual: TextLogVisual,
    },
] as const;
