import Mic01Icon from "@hugeicons/core-free-icons/Mic01Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import type { SiteLocale } from "@outlayr/shared/i18n";
import type { ReactNode } from "react";

import { useCopy, useLocale } from "@/lib/copy";
import { HOME_CURRENCY } from "@/lib/money";

import { formatMoney, signedMoney } from "./money";
import { useNames } from "./use-names";

const FADE_IN =
    "transition-[opacity,translate] duration-200 ease-out motion-reduce:transition-none starting:translate-y-1 starting:opacity-0";

export const COFFEE_SHOP = {
    en: "Blue Bottle",
    de: "Balzac Coffee",
    es: "Juan Valdez",
    fr: "Columbus Café",
    it: "Illy Caffè",
    ja: "ドトール",
    ko: "스타벅스",
    nl: "Coffee Company",
    pt: "Starbucks",
} as const satisfies Record<SiteLocale, string>;

const AMOUNTS = {
    en: { coffee: 12.5, total: 54.28 },
    de: { coffee: 12.5, total: 54.28 },
    es: { coffee: 12.5, total: 54.28 },
    fr: { coffee: 12.5, total: 54.28 },
    it: { coffee: 4.5, total: 54.28 },
    ja: { coffee: 820, total: 5428 },
    ko: { coffee: 4500, total: 54_280 },
    nl: { coffee: 6.5, total: 54.28 },
    pt: { coffee: 12.5, total: 54.28 },
} as const satisfies Record<SiteLocale, { coffee: number; total: number }>;

const STORE = {
    en: "Target",
    de: "dm",
    es: "Walmart",
    fr: "Monoprix",
    it: "Tigotà",
    ja: "マツモトキヨシ",
    ko: "올리브영",
    nl: "Kruidvat",
    pt: "Drogasil",
} as const satisfies Record<SiteLocale, string>;

const RECEIPT = {
    en: [
        { left: "TARGET", mark: 1, right: "" },
        { left: "BROOKLYN, NY", mark: null, right: "" },
        { left: "09/21/2026", mark: 2, right: "14:32" },
        { left: "PAPER TOWELS", mark: null, right: "17.99" },
        { left: "LAUNDRY PODS", mark: null, right: "12.49" },
        { left: "BATH TOWEL", mark: null, right: "19.49" },
        { left: "SUBTOTAL", mark: null, right: "49.97" },
        { left: "TAX", mark: null, right: "4.31" },
        { left: "TOTAL", mark: 3, right: "54.28" },
        { left: "AMEX", mark: null, right: "•••• 1008" },
    ],
    de: [
        { left: "DM-DROGERIEMARKT", mark: 1, right: "" },
        { left: "FILIALE 214", mark: null, right: "" },
        { left: "21.09.2026", mark: 2, right: "14:32" },
        { left: "KÜCHENROLLE", mark: null, right: "17,99" },
        { left: "WASCHMITTEL PODS", mark: null, right: "12,49" },
        { left: "BADETUCH", mark: null, right: "19,49" },
        { left: "ZWISCHENSUMME", mark: null, right: "49,97" },
        { left: "MWST", mark: null, right: "4,31" },
        { left: "SUMME", mark: 3, right: "54,28" },
        { left: "EC-KARTE", mark: null, right: "•••• 1008" },
    ],
    es: [
        { left: "WALMART", mark: 1, right: "" },
        { left: "SUCURSAL 214", mark: null, right: "" },
        { left: "21/09/2026", mark: 2, right: "14:32" },
        { left: "TOALLAS DE PAPEL", mark: null, right: "17.99" },
        { left: "DETERGENTE", mark: null, right: "12.49" },
        { left: "TOALLA DE BAÑO", mark: null, right: "19.49" },
        { left: "SUBTOTAL", mark: null, right: "49.97" },
        { left: "IMPUESTO", mark: null, right: "4.31" },
        { left: "TOTAL", mark: 3, right: "54.28" },
        { left: "VISA", mark: null, right: "•••• 1008" },
    ],
    fr: [
        { left: "MONOPRIX", mark: 1, right: "" },
        { left: "MAGASIN 214", mark: null, right: "" },
        { left: "21/09/2026", mark: 2, right: "14:32" },
        { left: "ESSUIE-TOUT", mark: null, right: "17,99" },
        { left: "LESSIVE CAPSULES", mark: null, right: "12,49" },
        { left: "SERVIETTE DE BAIN", mark: null, right: "19,49" },
        { left: "SOUS-TOTAL", mark: null, right: "49,97" },
        { left: "TVA", mark: null, right: "4,31" },
        { left: "TOTAL", mark: 3, right: "54,28" },
        { left: "CB", mark: null, right: "•••• 1008" },
    ],
    it: [
        { left: "TIGOTÀ", mark: 1, right: "" },
        { left: "MILANO MI", mark: null, right: "" },
        { left: "21/09/2026", mark: 2, right: "14:32" },
        { left: "ROTOLI CUCINA", mark: null, right: "19,99" },
        { left: "DETERSIVO CAPSULE", mark: null, right: "14,30" },
        { left: "TELO BAGNO", mark: null, right: "19,99" },
        { left: "IMPONIBILE", mark: null, right: "44,49" },
        { left: "IVA 22%", mark: null, right: "9,79" },
        { left: "TOTALE EURO", mark: 3, right: "54,28" },
        { left: "BANCOMAT", mark: null, right: "•••• 1008" },
    ],
    ja: [
        { left: "マツモトキヨシ", mark: 1, right: "" },
        { left: "新宿東口店", mark: null, right: "" },
        { left: "2026/09/21", mark: 2, right: "14:32" },
        { left: "キッチンペーパー", mark: null, right: "¥1,980" },
        { left: "洗濯洗剤", mark: null, right: "¥1,498" },
        { left: "バスタオル", mark: null, right: "¥1,950" },
        { left: "小計", mark: null, right: "¥5,428" },
        { left: "内消費税10%", mark: null, right: "¥493" },
        { left: "合計", mark: 3, right: "¥5,428" },
        { left: "クレジット", mark: null, right: "•••• 1008" },
    ],
    ko: [
        { left: "올리브영", mark: 1, right: "" },
        { left: "강남역점", mark: null, right: "" },
        { left: "2026-09-21", mark: 2, right: "14:32" },
        { left: "키친타월", mark: null, right: "17,900" },
        { left: "세탁세제", mark: null, right: "16,900" },
        { left: "목욕수건", mark: null, right: "19,480" },
        { left: "과세물품가액", mark: null, right: "49,345" },
        { left: "부가세", mark: null, right: "4,935" },
        { left: "합계", mark: 3, right: "54,280" },
        { left: "신한카드", mark: null, right: "•••• 1008" },
    ],
    nl: [
        { left: "KRUIDVAT", mark: 1, right: "" },
        { left: "FILIAAL 214", mark: null, right: "" },
        { left: "21-09-2026", mark: 2, right: "14:32" },
        { left: "KEUKENROL", mark: null, right: "19,99" },
        { left: "WASCAPSULES", mark: null, right: "14,30" },
        { left: "BADHANDDOEK", mark: null, right: "19,99" },
        { left: "SUBTOTAAL", mark: null, right: "54,28" },
        { left: "WAARVAN BTW", mark: null, right: "9,42" },
        { left: "TOTAAL", mark: 3, right: "54,28" },
        { left: "PINPAS", mark: null, right: "•••• 1008" },
    ],
    pt: [
        { left: "DROGASIL", mark: 1, right: "" },
        { left: "LOJA 214", mark: null, right: "" },
        { left: "21/09/2026", mark: 2, right: "14:32" },
        { left: "PAPEL TOALHA", mark: null, right: "17,99" },
        { left: "SABAO EM CAPSULAS", mark: null, right: "12,49" },
        { left: "TOALHA DE BANHO", mark: null, right: "19,49" },
        { left: "SUBTOTAL", mark: null, right: "49,97" },
        { left: "IMPOSTOS", mark: null, right: "4,31" },
        { left: "TOTAL", mark: 3, right: "54,28" },
        { left: "VISA", mark: null, right: "•••• 1008" },
    ],
} as const satisfies Record<SiteLocale, readonly { left: string; mark: number | null; right: string }[]>;

const CSV_FILE = {
    en: "chase-activity.csv",
    de: "sparkasse-umsaetze.csv",
    es: "bbva-movimientos.csv",
    fr: "boursorama-releve.csv",
    it: "intesa-movimenti.csv",
    ja: "rakuten-meisai.csv",
    ko: "shinhan-card.csv",
    nl: "ing-afschrift.csv",
    pt: "nubank-extrato.csv",
} as const satisfies Record<SiteLocale, string>;

const CSV_ROWS = {
    en: [
        { amount: "-142.18", category: "Groceries", date: "09/18", label: "COSTCO WHOLESALE #482", matchedAt: 1 },
        { amount: "-18.40", category: "Transport", date: "09/19", label: "LYFT *RIDE", matchedAt: 1 },
        { amount: "-4.00", category: "Subscriptions", date: "09/20", label: "GITHUB", matchedAt: 1 },
        { amount: "-6.25", category: "Coffee", date: "09/21", label: "SQ *BLUE BOTTLE COFFEE", matchedAt: 2 },
        { amount: "-38.90", category: "Dining Out", date: "09/22", label: "TST* SUSHI WAY", matchedAt: 2 },
    ],
    de: [
        { amount: "-142,18", category: "Shopping", date: "18.09.", label: "AMAZON.DE MKTP", matchedAt: 1 },
        { amount: "-18,40", category: "Transport", date: "19.09.", label: "DB VERTRIEB GMBH", matchedAt: 1 },
        { amount: "-4,00", category: "Subscriptions", date: "20.09.", label: "SPOTIFY", matchedAt: 1 },
        { amount: "-6,25", category: "Coffee", date: "21.09.", label: "BALZAC COFFEE 0412", matchedAt: 2 },
        { amount: "-38,90", category: "Dining Out", date: "22.09.", label: "LIEFERANDO*RESTAURANT", matchedAt: 2 },
    ],
    es: [
        { amount: "-142.18", category: "Shopping", date: "18/09", label: "MERCADOLIBRE*COMPRA", matchedAt: 1 },
        { amount: "-18.40", category: "Transport", date: "19/09", label: "DIDI *VIAJE", matchedAt: 1 },
        { amount: "-4.00", category: "Subscriptions", date: "20/09", label: "SPOTIFY", matchedAt: 1 },
        { amount: "-6.25", category: "Coffee", date: "21/09", label: "JUAN VALDEZ CAFE 0412", matchedAt: 2 },
        { amount: "-38.90", category: "Dining Out", date: "22/09", label: "RAPPI*RESTAURANTE", matchedAt: 2 },
    ],
    fr: [
        { amount: "-142,18", category: "Shopping", date: "18/09", label: "AMAZON MKTP FR", matchedAt: 1 },
        { amount: "-18,40", category: "Transport", date: "19/09", label: "SNCF INTERNET", matchedAt: 1 },
        { amount: "-4,00", category: "Subscriptions", date: "20/09", label: "SPOTIFY", matchedAt: 1 },
        { amount: "-6,25", category: "Coffee", date: "21/09", label: "COLUMBUS CAFE 0412", matchedAt: 2 },
        { amount: "-38,90", category: "Dining Out", date: "22/09", label: "DELIVEROO*RESTAURANT", matchedAt: 2 },
    ],
    it: [
        { amount: "-142,18", category: "Shopping", date: "18/09", label: "AMAZON.IT*MKTP", matchedAt: 1 },
        { amount: "-18,40", category: "Transport", date: "19/09", label: "TRENITALIA SPA", matchedAt: 1 },
        { amount: "-4,00", category: "Subscriptions", date: "20/09", label: "SPOTIFY", matchedAt: 1 },
        { amount: "-4,50", category: "Coffee", date: "21/09", label: "ILLYCAFFE 0412", matchedAt: 2 },
        { amount: "-38,90", category: "Dining Out", date: "22/09", label: "JUST EAT*RISTORANTE", matchedAt: 2 },
    ],
    ja: [
        { amount: "-3,980", category: "Shopping", date: "09/18", label: "AMAZON.CO.JP", matchedAt: 1 },
        { amount: "-1,460", category: "Transport", date: "09/19", label: "ﾓﾊﾞｲﾙSUICA", matchedAt: 1 },
        { amount: "-980", category: "Subscriptions", date: "09/20", label: "SPOTIFY", matchedAt: 1 },
        { amount: "-820", category: "Coffee", date: "09/21", label: "ﾄﾞﾄｰﾙ 0412", matchedAt: 2 },
        { amount: "-2,980", category: "Dining Out", date: "09/22", label: "ｳｰﾊﾞｰｲｰﾂ", matchedAt: 2 },
    ],
    ko: [
        { amount: "-38,900", category: "Shopping", date: "09.18", label: "쿠팡(주)", matchedAt: 1 },
        { amount: "-1,550", category: "Transport", date: "09.19", label: "티머니", matchedAt: 1 },
        { amount: "-10,900", category: "Subscriptions", date: "09.20", label: "SPOTIFY", matchedAt: 1 },
        { amount: "-4,500", category: "Coffee", date: "09.21", label: "스타벅스 강남R점", matchedAt: 2 },
        { amount: "-23,900", category: "Dining Out", date: "09.22", label: "배달의민족", matchedAt: 2 },
    ],
    nl: [
        { amount: "-142,18", category: "Shopping", date: "18-09", label: "BOL.COM*BESTELLING", matchedAt: 1 },
        { amount: "-18,40", category: "Transport", date: "19-09", label: "NS GROEP IZ NS REIZIGERS", matchedAt: 1 },
        { amount: "-4,00", category: "Subscriptions", date: "20-09", label: "SPOTIFY", matchedAt: 1 },
        { amount: "-6,50", category: "Coffee", date: "21-09", label: "COFFEE COMPANY 0412", matchedAt: 2 },
        { amount: "-38,90", category: "Dining Out", date: "22-09", label: "THUISBEZORGD.NL*RESTAURANT", matchedAt: 2 },
    ],
    pt: [
        { amount: "-142,18", category: "Shopping", date: "18/09", label: "MERCADOLIVRE*COMPRA", matchedAt: 1 },
        { amount: "-18,40", category: "Transport", date: "19/09", label: "UBER *TRIP", matchedAt: 1 },
        { amount: "-4,00", category: "Subscriptions", date: "20/09", label: "SPOTIFY", matchedAt: 1 },
        { amount: "-6,25", category: "Coffee", date: "21/09", label: "STARBUCKS 0412", matchedAt: 2 },
        { amount: "-38,90", category: "Dining Out", date: "22/09", label: "IFOOD *RESTAURANTE", matchedAt: 2 },
    ],
} as const satisfies Record<
    SiteLocale,
    readonly { amount: string; category: string; date: string; label: string; matchedAt: number }[]
>;

interface PanelProps {
    frame: number;
}

export const CAPTURE_MODES = [
    { Panel: SayPanel, durations: [1400, 1100, 2400, 1300, 1000, 2400, 2800], id: "say" },
    { Panel: ScanPanel, durations: [1400, 900, 900, 900, 1200, 2800], id: "scan" },
    { Panel: ImportPanel, durations: [1500, 1600, 1800, 3000], id: "import" },
] as const;

function Frame({ children, status, tag }: { children: ReactNode; status: ReactNode; tag?: string }) {
    return (
        <>
            <div className="border-border flex h-11 items-center justify-between gap-4 border-b">
                <p className="text-muted truncate text-sm">{status}</p>
                {tag === undefined ? null : (
                    <span className="text-tint shrink-0 font-mono text-xs tracking-widest uppercase">{tag}</span>
                )}
            </div>
            <div className="flex h-[22rem] flex-col pt-5">{children}</div>
        </>
    );
}

function Logged({ amount, category, merchant }: { amount: number; category: string; merchant: string }) {
    const { log } = useCopy("demo");
    const { locale } = useLocale();
    const nameOf = useNames();
    return (
        <div className={`mt-auto ${FADE_IN}`}>
            <p className="text-muted border-border border-b pb-2 font-mono text-xs tracking-widest uppercase">{log}</p>
            <div className="border-border flex items-baseline justify-between gap-4 border-b py-3">
                <div className="min-w-0">
                    <p className="truncate font-semibold">{merchant}</p>
                    <p className="text-muted mt-0.5 text-sm">{nameOf(category)}</p>
                </div>
                <span className="shrink-0 font-mono tabular-nums">
                    {signedMoney(amount, HOME_CURRENCY[locale], false, locale)}
                </span>
            </div>
        </div>
    );
}

function sayStatus(frame: number) {
    switch (frame) {
        case 0:
        case 3: {
            return "listening";
        }
        case 1:
        case 4: {
            return "writing";
        }
        case 2: {
            return "draft";
        }
        case 5: {
            return "updated";
        }
        default: {
            return "saved";
        }
    }
}

export function SayPanel({ frame }: PanelProps) {
    const { day, said, status, voiceAt } = useCopy("demo");
    const { locale } = useLocale();
    const nameOf = useNames();
    const shop = COFFEE_SHOP[locale];
    const heard = frame === 2 || frame >= 5;
    const coffee = nameOf("Coffee");
    return (
        <Frame status={status[sayStatus(frame)]}>
            <div className="flex h-28 shrink-0 flex-col justify-center">
                {heard ? (
                    <div className={FADE_IN}>
                        <p className="text-4xl font-semibold tracking-tight tabular-nums">
                            {formatMoney(AMOUNTS[locale].coffee, HOME_CURRENCY[locale], locale)}
                        </p>
                        <p className="mt-1 text-lg">
                            <span className="text-muted">{voiceAt}</span> {shop}
                        </p>
                        <p className="text-muted mt-0.5 text-sm">
                            {coffee} · {frame >= 5 ? day.yesterday : day.today}
                        </p>
                    </div>
                ) : (
                    <MicGlyph />
                )}
            </div>
            {frame === 2 || frame === 5 ? (
                <ol className="mt-4 flex flex-col gap-1.5 text-sm">
                    <Said>{said.first}</Said>
                    <Proposed
                        detail={
                            <>
                                {coffee} · {day.today}
                            </>
                        }
                        label={status.draft}
                    />
                    {frame === 5 ? (
                        <>
                            <Said>{said.fix}</Said>
                            <Proposed detail={status.fieldDate} label={status.updated} />
                        </>
                    ) : null}
                </ol>
            ) : null}
            {frame >= 6 ? <Logged amount={AMOUNTS[locale].coffee} category="Coffee" merchant={shop} /> : null}
        </Frame>
    );
}

function Said({ children }: { children: ReactNode }) {
    return <li className={`bg-surface max-w-[86%] self-end px-2.5 py-1.5 ${FADE_IN}`}>{children}</li>;
}

function Proposed({ detail, label }: { detail: ReactNode; label: ReactNode }) {
    return (
        <li className={`text-muted truncate ${FADE_IN}`}>
            {label} · <span className="text-foreground font-medium">{detail}</span>
        </li>
    );
}

function scanStatus(frame: number) {
    if (frame >= 5) {
        return "saved";
    }
    return frame >= 4 ? "review" : "reading";
}

export function ScanPanel({ frame }: PanelProps) {
    const { scan, status } = useCopy("demo");
    const { locale } = useLocale();
    const nameOf = useNames();
    const fields = [
        { id: "store", label: scan.store, shownAt: 1, value: STORE[locale] },
        { id: "date", label: scan.date, shownAt: 2, value: scan.dateValue },
        {
            id: "total",
            label: scan.total,
            shownAt: 3,
            value: formatMoney(AMOUNTS[locale].total, HOME_CURRENCY[locale], locale),
        },
        { id: "category", label: scan.category, shownAt: 4, value: nameOf("Shopping") },
    ];
    return (
        <Frame status={status[scanStatus(frame)]}>
            <div className="grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)] gap-5">
                <div
                    aria-hidden="true"
                    className="border-border bg-surface self-start border px-2.5 py-3 font-mono text-[0.625rem] leading-4"
                >
                    {RECEIPT[locale].map((line) => (
                        <p
                            className={`flex justify-between gap-2 transition-colors duration-150 ease-out ${line.mark === frame ? "bg-tint text-background" : ""}`}
                            key={line.left}
                        >
                            <span className="truncate">{line.left}</span>
                            <span className="shrink-0 tabular-nums">{line.right}</span>
                        </p>
                    ))}
                </div>
                <dl className="border-foreground self-start border-t">
                    {fields.map((field) => (
                        <div className="border-border border-b py-2" key={field.id}>
                            <dt className="text-muted font-mono text-xs tracking-widest uppercase">{field.label}</dt>
                            <dd className="mt-0.5 truncate font-medium tabular-nums">
                                {frame >= field.shownAt ? (
                                    <span className={`inline-block ${FADE_IN}`}>{field.value}</span>
                                ) : (
                                    <Blank />
                                )}
                            </dd>
                        </div>
                    ))}
                </dl>
            </div>
            {frame >= 5 ? <Logged amount={AMOUNTS[locale].total} category="Shopping" merchant={STORE[locale]} /> : null}
        </Frame>
    );
}

function ImportPanel({ frame }: PanelProps) {
    const { importFootnote, importStatus } = useCopy("demo");
    const { locale } = useLocale();
    const nameOf = useNames();
    return (
        <Frame status={importStatus[frame] ?? importStatus[0]} tag={frame === 2 ? "Pro" : undefined}>
            <p className="text-muted border-border border-b pb-2 font-mono text-xs tracking-widest uppercase">
                {CSV_FILE[locale]}
            </p>
            <ol>
                {CSV_ROWS[locale].map((row) => (
                    <li
                        className="border-border grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 border-b py-2"
                        key={row.label}
                    >
                        <p className="truncate font-mono text-xs leading-5">
                            <span className="text-muted">{row.date}</span> {row.label}
                        </p>
                        <p className="text-right font-mono text-xs leading-5 tabular-nums">{row.amount}</p>
                        <p className="col-span-2 text-sm">
                            {frame >= row.matchedAt ? (
                                <span className={`inline-block ${FADE_IN}`}>{nameOf(row.category)}</span>
                            ) : (
                                <Blank />
                            )}
                        </p>
                    </li>
                ))}
            </ol>
            <p className="text-muted mt-auto text-xs">{importFootnote}</p>
        </Frame>
    );
}

function Blank() {
    return <span className="border-border inline-block h-3 w-10 border-b-2 border-dashed" />;
}

function MicGlyph() {
    return <HugeiconsIcon aria-hidden="true" className="text-muted size-9" icon={Mic01Icon} strokeWidth={1.5} />;
}
