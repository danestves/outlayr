import Agreement01Icon from "@hugeicons-pro/core-stroke-rounded/Agreement01Icon";
import BankIcon from "@hugeicons-pro/core-stroke-rounded/BankIcon";
import CalendarClockIcon from "@hugeicons-pro/core-stroke-rounded/CalendarClockIcon";
import CalendarSyncIcon from "@hugeicons-pro/core-stroke-rounded/CalendarSyncIcon";
import DeletePutBackIcon from "@hugeicons-pro/core-stroke-rounded/DeletePutBackIcon";
import FileExportIcon from "@hugeicons-pro/core-stroke-rounded/FileExportIcon";
import FileInputIcon from "@hugeicons-pro/core-stroke-rounded/FileInputIcon";
import FlaskConicalIcon from "@hugeicons-pro/core-stroke-rounded/FlaskConicalIcon";
import LifebuoyIcon from "@hugeicons-pro/core-stroke-rounded/LifebuoyIcon";
import LightbulbIcon from "@hugeicons-pro/core-stroke-rounded/LightbulbIcon";
import Message02Icon from "@hugeicons-pro/core-stroke-rounded/Message02Icon";
import MoneyBagTimeIcon from "@hugeicons-pro/core-stroke-rounded/MoneyBagTimeIcon";
import NotebookPenIcon from "@hugeicons-pro/core-stroke-rounded/NotebookPenIcon";
import PieChartIcon from "@hugeicons-pro/core-stroke-rounded/PieChartIcon";
import PiggyBankIcon from "@hugeicons-pro/core-stroke-rounded/PiggyBankIcon";
import Settings01Icon from "@hugeicons-pro/core-stroke-rounded/Settings01Icon";
import SmartphoneNfcIcon from "@hugeicons-pro/core-stroke-rounded/SmartphoneNfcIcon";
import Tag01Icon from "@hugeicons-pro/core-stroke-rounded/Tag01Icon";
import Wallet01Icon from "@hugeicons-pro/core-stroke-rounded/Wallet01Icon";
import WebhookIcon from "@hugeicons-pro/core-stroke-rounded/WebhookIcon";
import type { IconSvgElement } from "@hugeicons/react-native";
import type { Href } from "expo-router";
import { useRouter } from "expo-router";
import { Platform } from "react-native";

import { BALANCES_ACCOUNTS, BALANCES_CATEGORIES } from "@/domain/balances";
import type { ToolId } from "@/domain/explore";
import { matchSettings } from "@/domain/settings-search";
import { useBankEntry } from "@/hooks/use-bank-overview";
import { useWebhooksOpen } from "@/hooks/use-webhooks-open";
import { useTranslation } from "@/i18n/context";
import { emailSupport } from "@/lib/support-link";
import { usePurchaseListener } from "@/lib/use-purchase-listener";
import { TRIGGERS_IN_SHORTCUTS } from "@/lib/wallet-shortcut";

import { useRecordVisit } from "./preferences";

export interface Tool {
    id: ToolId;
    title: string;
    icon: IconSvgElement;
    onPress: () => void;
    keywords?: string;
}

export function useExploreSections(query: string) {
    const t = useTranslation();
    const router = useRouter();
    const banks = useBankEntry();
    const webhooks = useWebhooksOpen();
    const [listener] = usePurchaseListener();
    const recordVisit = useRecordVisit();

    function tool(id: ToolId, title: string, icon: IconSvgElement, target: Href | "support", keywords?: string): Tool {
        return {
            id,
            title,
            icon,
            keywords,
            onPress: () => {
                recordVisit(id);
                if (target === "support") {
                    emailSupport(t("settings.support.subject"));
                } else {
                    router.navigate(target);
                }
            },
        };
    }

    const automation: Tool[] = [];
    if (banks.shown) {
        automation.push(
            tool("banks", t("explore.banks"), BankIcon, "/settings/integrations/banks", t("nav.settings.banks"))
        );
    }
    automation.push(
        tool(
            "wallet",
            t("nav.settings.wallet"),
            SmartphoneNfcIcon,
            "/settings/integrations/wallet",
            t("settings.search.keywords.integrations")
        )
    );
    if (Platform.OS === "ios" && TRIGGERS_IN_SHORTCUTS) {
        automation.push(
            tool("messages", t("settings.wallet.bankSection"), Message02Icon, "/settings/integrations/bank")
        );
    }
    if (Platform.OS === "android" && listener.enabled && listener.senders.some((sender) => sender.from !== null)) {
        automation.push(
            tool("messages", t("settings.wallet.messages"), Message02Icon, "/settings/integrations/messages")
        );
    }
    if (webhooks) {
        automation.push(tool("webhooks", t("nav.settings.webhooks"), WebhookIcon, "/settings/integrations/webhooks"));
    }

    const sections: { kind: "money" | "grid" | "rows" | "data"; title: string; tools: Tool[] }[] = [
        {
            kind: "money",
            title: t("explore.manage"),
            tools: [
                tool("accounts", t("accounts.title"), Wallet01Icon, BALANCES_ACCOUNTS),
                tool(
                    "categories",
                    t("nav.categories"),
                    Tag01Icon,
                    "/settings/categories",
                    t("settings.search.keywords.categories")
                ),
                tool("budgets", t("explore.budgets"), PieChartIcon, BALANCES_CATEGORIES, t("balances.add.limits")),
                tool("goals", t("explore.goals"), PiggyBankIcon, "/goals"),
                tool("debts", t("debts.title"), Agreement01Icon, "/debts", t("explore.debtKeywords")),
                tool("installments", t("accounts.installments.title"), MoneyBagTimeIcon, "/installments"),
            ],
        },
        {
            kind: "grid",
            title: t("explore.plan"),
            tools: [
                tool(
                    "upcoming",
                    t("explore.upcoming"),
                    CalendarClockIcon,
                    "/settings/upcoming",
                    t("settings.search.keywords.upcoming")
                ),
                tool(
                    "subscriptions",
                    t("insights.answers.subs.kicker"),
                    CalendarSyncIcon,
                    "/settings/upcoming",
                    t("explore.subscriptionKeywords")
                ),
                tool("year", t("explore.year"), NotebookPenIcon, "/insights/plan"),
            ],
        },
        { kind: "rows", title: t("explore.automate"), tools: automation },
        {
            kind: "data",
            title: t("explore.data"),
            tools: [
                tool(
                    "import",
                    t("settings.controls.import"),
                    FileInputIcon,
                    "/import",
                    t("settings.search.keywords.import")
                ),
                tool(
                    "export",
                    t("settings.controls.export"),
                    FileExportIcon,
                    "/settings/export",
                    t("settings.search.keywords.export")
                ),
                tool(
                    "deleted",
                    t("settings.row.deleted"),
                    DeletePutBackIcon,
                    "/settings/deleted",
                    t("settings.search.keywords.deleted")
                ),
            ],
        },
        {
            kind: "rows",
            title: "Outlayr",
            tools: [
                tool(
                    "lab",
                    t("settings.row.featureLab"),
                    FlaskConicalIcon,
                    "/settings/feature-lab",
                    t("settings.search.keywords.featureLab")
                ),
                tool("suggest", t("settings.row.suggest"), LightbulbIcon, "/settings/suggest"),
                tool("help", t("explore.help"), LifebuoyIcon, "support", t("settings.search.keywords.contactSupport")),
                tool("settings", t("settings.screenTitle"), Settings01Icon, "/settings"),
            ],
        },
    ];
    if (!query.trim()) {
        return sections;
    }
    return sections.flatMap(({ kind, title, tools }) => {
        const matches = matchSettings(
            tools.map((item) => ({ id: item.title, title: item.title, context: [title, item.keywords].join(" ") })),
            query
        );
        return matches.length ? [{ kind, title, tools: tools.filter((item) => matches.includes(item.title)) }] : [];
    });
}
