import { useIntlayer } from "react-intlayer";
import { Skeleton } from "skullet/react";

import { DropAnywhere, ImportTabs } from "./home";
import { Card, ImportBar, ImportPage } from "./parts";

const noop = () => undefined;
const ROWS = [0, 1, 2, 3, 4, 5] as const;

export function ImportPending() {
    const { flow, home } = useIntlayer("dashboard-import");
    const { loadingLabel } = useIntlayer("dashboard");
    return (
        <Skeleton label={loadingLabel.value} loading>
            <ImportPage>
                <ImportBar />
                <div className="border-b">
                    <ImportTabs count={0} onTab={noop} tab="new" />
                </div>
                <div className="mt-4 flex flex-col gap-4">
                    <Card footer={home.privacyText} title={flow.bringIn}>
                        <div>
                            {ROWS.map((row) => (
                                <div
                                    className="flex min-h-16 items-center gap-3 border-b px-4 last:border-b-0"
                                    key={row}
                                >
                                    <span className="bg-app-fill rounded-app-md size-10 flex-none" />
                                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                                        <span className="bg-app-fill h-2 w-32 rounded-full" />
                                        <span className="bg-app-fill h-2 w-20 rounded-full opacity-60" />
                                    </span>
                                    <span className="bg-app-fill h-2 w-16 rounded-full" />
                                </div>
                            ))}
                        </div>
                        <DropAnywhere onFile={noop} over={false} />
                    </Card>
                </div>
            </ImportPage>
        </Skeleton>
    );
}
