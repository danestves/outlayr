import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import DatabaseIcon from "@hugeicons/core-free-icons/DatabaseIcon";
import RepeatIcon from "@hugeicons/core-free-icons/RepeatIcon";
import ShoppingCart01Icon from "@hugeicons/core-free-icons/ShoppingCart01Icon";
import Tag01Icon from "@hugeicons/core-free-icons/Tag01Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { useIntlayer } from "react-intlayer";

import { AppScreen } from "@/components/app-ui/canvas";

import { Mono, ScreenStage, brandFor, streamFor, useScreenMoney, useScreenPlay } from "./kit";
import type { ScreenProps } from "./kit";
import { dayMonth, monthYear } from "./timing";

export function NotionScreen({ locale, theme }: ScreenProps) {
    const copy = useIntlayer("landing-feature-screens");
    const { cast, format, local, signedLocal } = useScreenMoney();
    const { play, ref } = useScreenPlay();
    const { grocery } = cast.merchants;
    const coffee = brandFor(cast, "store", "grocery2", "grocery");
    const stream = streamFor(cast);
    const streamAmount = stream.price ?? local(15.49);
    const second = dayMonth(new Date(Date.UTC(2025, 11, 2)), locale);
    const first = dayMonth(new Date(Date.UTC(2025, 11, 1)), locale);
    const rows = [
        {
            amount: local(-86.4),
            category: copy.common.groceries.value,
            color: cast.colors[grocery.logo] ?? "#499262",
            icon: ShoppingCart01Icon,
            merchant: grocery.name,
            when: second,
        },
        {
            amount: local(-4.5),
            category: copy.common.coffee.value,
            color: cast.colors[coffee.logo] ?? "#AC7137",
            icon: Tag01Icon,
            merchant: coffee.name,
            when: second,
        },
        {
            amount: -streamAmount,
            category: copy.common.subscriptions.value,
            color: cast.colors[stream.brand.logo] ?? "#B4647A",
            icon: RepeatIcon,
            merchant: stream.brand.name,
            when: first,
        },
    ] as const;
    const total = rows.reduce((sum, row) => sum + -row.amount, 0);

    return (
        <AppScreen fit label={copy.notion.description.value} locale={locale} theme={theme}>
            <ScreenStage play={play} stageRef={ref}>
                <div className="ld-fy-notion-b">
                    <div className="ld-fy-notion-b__head ld-fy-rise" style={{ animationDelay: "0.1s" }}>
                        <span className="ld-fy-notion-b__word">Notion</span>
                        <span className="ld-fy-notion-b__meta">{copy.notion.meta.value}</span>
                    </div>

                    <div className="ld-fy-table-card ld-fy-rise" style={{ animationDelay: "0.2s" }}>
                        <div className="ld-fy-table-card__title">
                            <HugeiconsIcon icon={DatabaseIcon} size={14} strokeWidth={2} />
                            {copy.notion.database.value}
                        </div>
                        <div className="ld-fy-table-grid">
                            <span className="ld-fy-table-grid__head">{copy.notion.date.value}</span>
                            <span className="ld-fy-table-grid__head ld-fy-table-grid__merchant">
                                {copy.notion.merchant.value}
                            </span>
                            <span className="ld-fy-table-grid__head ld-fy-table-grid__amount">
                                {copy.notion.amount.value}
                            </span>
                            {rows.map((row) => (
                                <div className="ld-fy-table-line" key={row.merchant}>
                                    <span>{row.when}</span>
                                    <span className="ld-fy-table-grid__merchant">{row.merchant}</span>
                                    <span className="ld-fy-table-grid__amount">{format(-row.amount)}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="ld-fy-lift ld-fy-rise" style={{ animationDelay: "0.75s" }}>
                        <span className="ld-fy-lift__label">
                            <Mono>{copy.notion.import.value}</Mono>
                            <HugeiconsIcon icon={ArrowDown01Icon} size={13} strokeWidth={2.2} />
                        </span>
                    </div>

                    <div className="ld-fy-log-card">
                        <div className="ld-fy-log-card__head">
                            <span>{copy.notion.log.value}</span>
                            <Mono>{monthYear(11, 2025, locale)}</Mono>
                        </div>
                        {rows.map((row, index) => (
                            <div
                                className="ld-fy-log-line ld-fy-rise"
                                key={row.merchant}
                                style={{ animationDelay: `${1.15 + index * 0.16}s` }}
                            >
                                <span
                                    className="ld-fy-log-line__tile"
                                    style={{ background: `${row.color}22`, color: row.color }}
                                >
                                    <HugeiconsIcon icon={row.icon} size={16} strokeWidth={2} />
                                </span>
                                <span className="ld-fy-log-line__text">
                                    {row.merchant}
                                    <span className="ld-fy-log-line__note">{row.category}</span>
                                </span>
                                <span className="ld-fy-log-line__amount">{signedLocal(row.amount)}</span>
                            </div>
                        ))}
                    </div>

                    <div className="ld-fy-notion-summary ld-fy-rise" style={{ animationDelay: "1.8s" }}>
                        <div className="ld-fy-notion-summary__head">{copy.notion.summary.value}</div>
                        <div className="ld-fy-notion-summary__row">
                            <span>{copy.notion.rowsRead.value}</span>
                            <Mono>3</Mono>
                        </div>
                        <div className="ld-fy-notion-summary__row">
                            <span>{copy.notion.rowsAdded.value}</span>
                            <Mono>3</Mono>
                        </div>
                        <div className="ld-fy-notion-summary__row">
                            <span>{copy.notion.duplicates.value}</span>
                            <Mono>0</Mono>
                        </div>
                        <div className="ld-fy-notion-summary__row">
                            <span>{copy.notion.total.value}</span>
                            <Mono>{format(total)}</Mono>
                        </div>
                    </div>

                    <div className="ld-fy-primary ld-fy-notion-open ld-fy-rise" style={{ animationDelay: "2.1s" }}>
                        {copy.notion.openLog.value}
                    </div>
                    <p className="ld-fy-hint ld-fy-rise" style={{ animationDelay: "2.2s" }}>
                        {copy.notion.hint.value}
                    </p>

                    {rows.map((row, index) => (
                        <div
                            className="ld-fy-packet"
                            key={row.merchant}
                            style={{
                                "--ld-fy-fly": `${170 + index * 16}px`,
                                animationDelay: `${0.85 + index * 0.12}s`,
                                top: `${153 + index * 29}px`,
                            }}
                        >
                            {row.merchant}
                            <span>{format(-row.amount)}</span>
                        </div>
                    ))}
                </div>
            </ScreenStage>
        </AppScreen>
    );
}
