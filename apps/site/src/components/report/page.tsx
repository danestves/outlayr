import Unlink01Icon from "@hugeicons/core-free-icons/Unlink01Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { wallNoon } from "@outlayr/money/ledger-zone";
import { LANGUAGES, localeFromParam } from "@outlayr/shared/i18n";
import type { ReactNode } from "react";

import { LocalizedLink } from "@/components/localized-link";
import { LogoMark } from "@/components/logo-mark";
import { useIntlayer, useLocale } from "@/lib/intlayer";
import { formatMoney, formatPercent } from "@/lib/money";
import type { Arrangement, Measure, Report, SharedReport } from "@/lib/report/model";
import { monthsOf, reportWords } from "@/lib/report/reading";
import type { Reading } from "@/lib/report/reading";

import { ReportCard, reportFigures, riseFigure } from "./card";
import type { Figure } from "./card";

const BUTTON =
    "focus-visible:ring-ring/40 relative inline-flex h-9 shrink-0 items-center justify-center rounded-lg px-4 text-sm font-medium whitespace-nowrap shadow-xs transition-[background-color,color,border-color,box-shadow,scale] duration-150 outline-none select-none focus-visible:ring-[3px] active:scale-[0.97] motion-reduce:active:scale-100";
const PRIMARY = `${BUTTON} bg-primary text-primary-foreground hover:bg-primary/90 inset-shadow-[0_1px_0_rgb(255_255_255/0.12)]`;
const OUTLINE = `${BUTTON} bg-background text-foreground hover:bg-accent hover:text-accent-foreground dark:bg-input/30 border`;
const COLUMN = "mx-auto w-full max-w-[1192px] px-4";

// The web frames read "Oct 28"; the site's en-GB date locale would flip it.
const datedLocale = (locale: string) => {
    const { date } = LANGUAGES[localeFromParam(locale)];
    return date === "en-GB" ? "en-US" : date;
};

export function useSharedReading({ currency, unit }: Pick<SharedReport, "currency" | "unit">): Reading {
    const { report: copy } = useIntlayer("shared-report");
    const { locale } = useLocale();
    const dated = datedLocale(locale);
    const monthDay = new Intl.DateTimeFormat(dated, { day: "numeric", month: "short", timeZone: "UTC" });
    const shortMonth = new Intl.DateTimeFormat(dated, { month: "short", timeZone: "UTC" });
    const compact = new Intl.NumberFormat(dated, { maximumFractionDigits: 1, notation: "compact" });
    const percent = unit === "percent";
    const words = reportWords({
        copy,
        fmt: {
            axis: (value) => (percent ? formatPercent(value, dated) : compact.format(value).toLowerCase()),
            percent: (value) => formatPercent(value, dated),
            date: (day) => monthDay.format(wallNoon(day)).replace(".", ""),
            month: (key) => shortMonth.format(wallNoon(`${key}-15`)),
            whole: (value) => formatMoney(value, currency, dated, value !== 0 && Math.abs(value) < 0.5 ? undefined : 0),
        },
        locale,
    });
    return percent
        ? { ...words, measureValue: (_measure: Measure, value: number) => formatPercent(value, dated, 1) }
        : words;
}

function TopBar() {
    const page = useIntlayer("shared-report");
    return (
        <header className="border-border h-14 border-b sm:h-16">
            <div className={`${COLUMN} flex h-full items-center justify-between`}>
                <LocalizedLink
                    aria-label={page.home}
                    className="flex items-center gap-[9px] text-[15px] font-semibold"
                    to="/"
                >
                    <LogoMark className="text-app-tint size-6" />
                    Outlayr
                </LocalizedLink>
                <LocalizedLink className={PRIMARY} to="/">
                    {page.try}
                </LocalizedLink>
            </div>
        </header>
    );
}

interface SharedReportPageProps {
    children?: ReactNode;
    definition: Arrangement;
    report: Report;
    shared: SharedReport;
    updatedAt: number;
    words: Reading;
}

/** `children` is the chart, the page's one island. */
export function SharedReportPage({ children, definition, report, shared, updatedAt, words }: SharedReportPageProps) {
    const page = useIntlayer("shared-report");
    const { locale } = useLocale();
    const { copy } = words;
    const percent = shared.unit === "percent";
    const date = new Intl.DateTimeFormat(datedLocale(locale), {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
        year: "numeric",
    }).format(updatedAt);
    const [largest] = report.rows.toSorted((a, b) => b.total - a.total);
    const figures: readonly Figure[] = percent
        ? [
              {
                  label: page.largest({ dimension: copy.dimensions[definition.rows].toLocaleLowerCase() }),
                  value: largest
                      ? `${largest.label.name} ${words.measureValue(definition.measure, largest.total)}`
                      : "–",
              },
              riseFigure({ definition, report, words }),
          ]
        : reportFigures({ definition, report, words });
    const subtitle = [
        copy.measures[definition.measure],
        words.rowsBy(definition),
        words.rangeName(monthsOf(report.columns, "")),
        ...(percent ? [page.percentages] : []),
    ].join(" · ");
    return (
        <div className="app-shell ph-no-capture flex min-h-dvh flex-col">
            <TopBar />
            <main className={COLUMN} id="main">
                <div className="flex flex-col pt-6 pb-4 sm:flex-row sm:items-end sm:justify-between sm:gap-4 sm:pt-8 sm:pb-5">
                    <div className="min-w-0">
                        <h1 className="text-[22px] leading-7 font-semibold tracking-[-0.02em] sm:text-2xl sm:leading-8">
                            {shared.name}
                        </h1>
                        <p className="text-muted-foreground mt-0.5">{subtitle}</p>
                    </div>
                    <span className="dash-figure text-muted-foreground shrink-0 text-[13px] max-sm:mt-2">
                        {page.updated({ date })}
                    </span>
                </div>
                <ReportCard chart={children} definition={definition} figures={figures} report={report} words={words} />
                <footer className="text-muted-foreground flex flex-col gap-1.5 pt-4 pb-8 text-[13px] sm:flex-row sm:items-center sm:justify-between sm:pt-5">
                    <span>{page.footer({ date })}</span>
                    <LocalizedLink className="text-app-tint font-medium" to="/">
                        tryoutlayr.com
                    </LocalizedLink>
                </footer>
            </main>
        </div>
    );
}

export function SharedReportOff() {
    const { off } = useIntlayer("shared-report");
    return (
        <div className="app-shell flex min-h-dvh flex-col">
            <TopBar />
            <main className="flex flex-1 flex-col items-center justify-center px-4 pb-16 text-center" id="main">
                <HugeiconsIcon className="text-muted-foreground mb-4" icon={Unlink01Icon} size={32} strokeWidth={1.5} />
                <h1 className="text-2xl leading-8 font-semibold tracking-[-0.02em]">{off.title}</h1>
                <p className="text-muted-foreground mt-1 mb-5">{off.body}</p>
                <LocalizedLink className={OUTLINE} to="/">
                    {off.home}
                </LocalizedLink>
            </main>
        </div>
    );
}
