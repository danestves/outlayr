import { Frame } from "panelui-web/frame";
import { Kpi } from "panelui-web/kpi";
import { Table } from "panelui-web/table";
import { useIntlayer } from "react-intlayer";

import { DashboardContext } from "@/components/dashboard/shell/dashboard";
import { useSample } from "@/components/dashboard/shell/sampled";
import { DashboardShell } from "@/components/dashboard/shell/shell";

import { CardFrame } from "./card-frame";

const CHIPS = ["w-20", "w-24"] as const;
const DAYS = 31;
const BUDGETS = ["w-16", "w-24", "w-20"] as const;
const TABLE_ROWS = ["w-14", "w-10", "w-16", "w-14", "w-10"] as const;
const COLUMNS = ["w-10", "w-12", "w-8", "w-14"] as const;
const UPCOMING = ["w-14", "w-12"] as const;
const CELL = "h-12 px-3 first:ps-3.5 last:pe-3.5";

function Block({ band = false, className }: { band?: boolean; className: string }) {
    return (
        <i aria-hidden className={`${band ? "bg-app-strong/50" : "bg-app-fill"} rounded-app-xs block ${className}`} />
    );
}

function Chevron() {
    return <Block className="size-2.5 rotate-45" />;
}

function Row({ widths }: { widths: readonly string[] }) {
    // A function that returns no JSX of its own is not a component to the compiler, which skips it silently.
    return (
        <>
            {widths.map((width) => (
                <div className="flex h-10 items-center gap-2.5" key={width}>
                    <Block className="rounded-app-sm size-6.5" />
                    <Block className={`h-3 ${width}`} />
                    <Block className="ms-auto h-3 w-20" />
                </div>
            ))}
        </>
    );
}

export function HomePending() {
    const { loadingLabel } = useIntlayer("dashboard");
    const copy = useIntlayer("dashboard-home");
    const sample = useSample();
    const { columns } = copy.transactions;
    return (
        <DashboardContext value={sample}>
            <main aria-busy aria-label={loadingLabel.value} className="@container min-w-0 px-4 pb-5 sm:px-6">
                <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 py-3">
                    <div className="min-w-0 flex-1">
                        <Block className="h-6 w-40" />
                        <div className="mt-2 flex flex-wrap gap-2">
                            <Block className="h-3 w-24" />
                            <Block className="h-3 w-20" />
                            <Block className="h-3 w-16" />
                        </div>
                        <div className="mt-3 flex gap-2">
                            {CHIPS.map((width) => (
                                <Block className={`h-7 rounded-full ${width}`} key={width} />
                            ))}
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <Block className="h-8 w-28 rounded-full" />
                        <Block band className="rounded-app-md h-9 w-24" />
                    </div>
                </div>
                <Kpi.Group className="rounded-app-xl @3xl:grid @3xl:auto-cols-fr @3xl:grid-flow-col" surface>
                    {[copy.kpi.netWorth, copy.kpi.income, copy.kpi.spent, copy.kpi.kept].map((label) => (
                        <Kpi className="min-w-0 gap-0" key={label.value}>
                            <Kpi.Header>
                                <Kpi.Title className="text-app-label">{label}</Kpi.Title>
                                <Kpi.Actions>
                                    <Block className="h-3 w-10" />
                                </Kpi.Actions>
                            </Kpi.Header>
                            <Block className="mt-3 h-7 w-36" />
                            <Block className="mt-2 h-3 w-24" />
                            <Block className="mt-4 h-11 w-full opacity-50" />
                        </Kpi>
                    ))}
                </Kpi.Group>
                <Frame className="rounded-app-xl mt-4 min-w-0" variant="band">
                    <Frame.Panel className="grid min-w-0 grid-cols-1 @4xl:grid-cols-2">
                        <div className="flex min-w-0 flex-col p-4 @4xl:p-5">
                            <Block className="h-4 w-28" />
                            <Block className="mt-4 h-12 w-52" />
                            <Block className="mt-3 h-3 w-40" />
                            <Block className="mt-5 h-2.5 w-full rounded-full" />
                            <div className="mt-4 grid grid-cols-2 gap-y-3 @2xl:grid-cols-4">
                                {COLUMNS.map((width, index) => (
                                    <div
                                        className="border-app-rule min-w-0 border-s ps-3 odd:border-s-0 odd:ps-0 @2xl:first:border-s-0 @2xl:first:ps-0 @2xl:odd:border-s @2xl:odd:ps-3"
                                        key={index}
                                    >
                                        <Block className="h-3 w-8" />
                                        <Block className={`mt-2 h-3 ${width}`} />
                                        <Block className="mt-1.5 h-3 w-16" />
                                    </div>
                                ))}
                            </div>
                        </div>
                        <div className="border-app-rule min-w-0 border-t @4xl:border-s @4xl:border-t-0">
                            <div className="flex items-baseline justify-between gap-3 px-4 pt-4">
                                <h2 className="text-app-title font-semibold">{copy.everyDay.title}</h2>
                                <Block className="h-3 w-20" />
                            </div>
                            <div className="grid w-full grid-cols-7 gap-1 p-4">
                                {Array.from({ length: DAYS }, (_, index) => (
                                    <span className="flex aspect-square items-center justify-center" key={index}>
                                        <Block className="size-2.5 rounded-full" />
                                    </span>
                                ))}
                            </div>
                            <div className="flex gap-1.5 px-4 pb-4">
                                {Array.from({ length: 5 }, (_, index) => (
                                    <Chevron key={index} />
                                ))}
                                <Block className="ms-auto h-3 w-16" />
                            </div>
                        </div>
                    </Frame.Panel>
                </Frame>
                <div className="mt-4 grid grid-cols-1 gap-4 @4xl:grid-cols-3">
                    <CardFrame className="@4xl:col-span-2" title={copy.transactions.title}>
                        <Table aria-label={copy.transactions.title.value} maxHeight="none">
                            <Table.Header>
                                <Table.Row className="border-0">
                                    <Table.Head className={CELL}>{columns.merchant}</Table.Head>
                                    <Table.Head className={CELL}>{columns.category}</Table.Head>
                                    <Table.Head className={`${CELL} hidden @2xl:table-cell`}>{columns.date}</Table.Head>
                                    <Table.Head align="end" className={CELL}>
                                        {columns.amount}
                                    </Table.Head>
                                </Table.Row>
                            </Table.Header>
                            <Table.Body>
                                {TABLE_ROWS.map((width, index) => (
                                    <Table.Row aria-hidden key={index}>
                                        <Table.Cell className={CELL}>
                                            <span className="flex items-center gap-2.5">
                                                <Block className="rounded-app-sm size-6.5" />
                                                <Block className={`h-3 ${width}`} />
                                            </span>
                                        </Table.Cell>
                                        <Table.Cell className={CELL}>
                                            <Block className="h-5 w-20 rounded-full" />
                                        </Table.Cell>
                                        <Table.Cell className={`${CELL} hidden @2xl:table-cell`}>
                                            <Block className="h-3 w-10" />
                                        </Table.Cell>
                                        <Table.Cell className={CELL}>
                                            <Block className="ms-auto h-3 w-16" />
                                        </Table.Cell>
                                    </Table.Row>
                                ))}
                            </Table.Body>
                        </Table>
                    </CardFrame>
                    <div className="flex min-w-0 flex-col gap-4">
                        <CardFrame action={<Block band className="h-4 w-16" />} title={copy.panel.budgets}>
                            <div className="flex flex-col gap-3 px-4 pt-1 pb-2">
                                {BUDGETS.map((width, index) => (
                                    <div className="flex flex-col gap-1.5" key={index}>
                                        <div className="flex justify-between">
                                            <Block className={`h-3 ${width}`} />
                                            <Block className="h-3 w-16" />
                                        </div>
                                        <Block className="h-[3px] w-full rounded-full" />
                                    </div>
                                ))}
                            </div>
                        </CardFrame>
                        <CardFrame title={copy.panel.upcoming}>
                            <div className="px-4 pt-1.5 pb-2">
                                <Row widths={UPCOMING} />
                            </div>
                        </CardFrame>
                    </div>
                </div>
            </main>
        </DashboardContext>
    );
}

export function HomeFirstVisit() {
    return (
        <DashboardShell>
            <HomePending />
        </DashboardShell>
    );
}
