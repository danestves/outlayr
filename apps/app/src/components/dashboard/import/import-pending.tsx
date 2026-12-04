import { useIntlayer } from "react-intlayer";
import { Skeleton } from "skullet/react";

import { ImportTabs } from "./home";
import { Card, ImportBar, ImportPage } from "./parts";

const noop = () => undefined;
const ROWS = [0, 1, 2, 3, 4, 5] as const;
const STEPS = [0, 1, 2] as const;

export function ImportPending() {
    const { loadingLabel } = useIntlayer("dashboard");
    return (
        <Skeleton label={loadingLabel.value} loading>
            <ImportPage>
                <ImportBar />
                <div className="border-b">
                    <ImportTabs count={0} onTab={noop} tab="new" />
                </div>
                <div className="mt-4">
                    <Card>
                        <div className="grid min-w-0 lg:grid-cols-[340px_minmax(0,1fr)]">
                            <div className="border-border flex min-w-0 flex-col border-b lg:border-e lg:border-b-0">
                                {ROWS.map((row) => (
                                    <div className="border-border flex items-center gap-3 border-b px-4 py-3" key={row}>
                                        <span className="bg-app-fill rounded-app-md size-10 flex-none" />
                                        <span className="flex min-w-0 flex-1 flex-col gap-1">
                                            <span className="bg-app-fill h-2 w-32 rounded-full" />
                                            <span className="bg-app-fill h-2 w-20 rounded-full opacity-60" />
                                        </span>
                                        <span className="bg-app-fill h-2 w-10 rounded-full" />
                                    </div>
                                ))}
                                <div className="flex items-center gap-2 px-4 py-3">
                                    <span className="bg-app-fill rounded-app-xs size-4" />
                                    <span className="bg-app-fill h-2 w-36 rounded-full" />
                                </div>
                            </div>
                            <div className="min-w-0 p-5 lg:p-7">
                                <div className="max-w-[640px]">
                                    <div className="flex items-center gap-3">
                                        <span className="bg-app-fill rounded-app-md size-12 flex-none" />
                                        <div className="flex flex-col gap-1.5">
                                            <span className="bg-app-fill h-3 w-36 rounded-full" />
                                            <span className="bg-app-fill h-2 w-48 rounded-full opacity-60" />
                                        </div>
                                    </div>
                                    <div className="mt-6 flex flex-col gap-3">
                                        {STEPS.map((step) => (
                                            <div className="flex items-center gap-3" key={step}>
                                                <span className="bg-app-fill h-2 w-4 rounded-full" />
                                                <span className="bg-app-fill h-2 w-full max-w-64 rounded-full" />
                                            </div>
                                        ))}
                                    </div>
                                    <div className="border-border mt-6 flex items-center justify-between border-t pt-3">
                                        <span className="bg-app-fill h-2 w-16 rounded-full" />
                                        <span className="bg-app-fill h-2 w-24 rounded-full" />
                                    </div>
                                    <div className="border-app-strong rounded-app-lg mt-6 flex min-h-28 items-center justify-center border border-dashed">
                                        <span className="bg-app-fill h-2 w-40 rounded-full" />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </Card>
                </div>
            </ImportPage>
        </Skeleton>
    );
}
