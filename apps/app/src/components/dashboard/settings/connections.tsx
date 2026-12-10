import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import BotIcon from "@hugeicons/core-free-icons/BotIcon";
import Copy01Icon from "@hugeicons/core-free-icons/Copy01Icon";
import WebhookIcon from "@hugeicons/core-free-icons/WebhookIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { api } from "@outlayr/backend/convex/_generated/api";
import { LEDGER_MCP_ORIGIN } from "@outlayr/shared/urls";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { Dialog } from "panelui-web/dialog";
import { Table } from "panelui-web/table";
import { useToast } from "panelui-web/toast";
import { useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";
import { Skeleton } from "skullet/react";

import { Empty } from "@/components/dashboard/home/empty";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DialogContent } from "@/components/ui/dialog-content";
import { LoadError, StaleLine, useKeptFailure } from "@/components/ui/load-error";
import { connectionsQuery } from "@/lib/account-state";
import { convexClient } from "@/lib/convex";
import { webhooksOpen } from "@/lib/webhooks";

import { Banks } from "./banks";
import { Row, SectionHead, SettingsCard } from "./parts";

const SERVER = `${LEDGER_MCP_ORIGIN}/mcp`;

interface Agent {
    createdAt: number;
    id: string;
    lastUsedAt?: number;
    name?: string;
    scopes: readonly string[];
}

function useCopyServer() {
    const copy = useIntlayer("dashboard-connections");
    const toast = useToast();
    return async () => {
        try {
            await navigator.clipboard.writeText(SERVER);
            toast.add({ title: copy.copied.value });
        } catch {
            toast.add({ title: copy.copyFailed.value, type: "destructive" });
        }
    };
}

function ServerLine() {
    const copy = useIntlayer("dashboard-connections");
    const write = useCopyServer();
    return (
        <span className="flex min-w-0 items-center gap-2">
            <span className="text-muted-foreground">{copy.server}</span>
            <span className="text-app-label font-app-mono min-w-0 truncate select-all">{SERVER}</span>
            <Button aria-label={copy.copyServer.value} onClick={write} size="icon-sm" variant="ghost">
                <HugeiconsIcon icon={Copy01Icon} size={15} />
            </Button>
        </span>
    );
}

function ConnectBody() {
    const copy = useIntlayer("dashboard-connections");
    const write = useCopyServer();
    return (
        <>
            <Dialog.Header>
                <Dialog.Title>{copy.connect}</Dialog.Title>
                <Dialog.Description>{copy.connectBody}</Dialog.Description>
            </Dialog.Header>
            <Dialog.Body>
                <Row
                    hint={<span className="text-app-label font-mono break-all select-all">{SERVER}</span>}
                    label={copy.server}
                >
                    <Button aria-label={copy.copyServer.value} onClick={write} size="icon-sm" variant="outline">
                        <HugeiconsIcon icon={Copy01Icon} size={15} />
                    </Button>
                </Row>
            </Dialog.Body>
            <Dialog.Footer>
                <Dialog.Close render={<Button variant="secondary" />}>{copy.done}</Dialog.Close>
            </Dialog.Footer>
        </>
    );
}

function ConnectDialog({ onClose, open }: { onClose: () => void; open: boolean }) {
    return (
        <Dialog onOpenChange={(next) => next || onClose()} open={open}>
            <DialogContent>
                <ConnectBody />
            </DialogContent>
        </Dialog>
    );
}

function DisconnectDialog({
    agent,
    onClose,
    onConfirm,
    open,
}: {
    agent: Agent | null;
    onClose: () => void;
    onConfirm: (agent: Agent) => void;
    open: boolean;
}) {
    const copy = useIntlayer("dashboard-connections");
    return (
        <ConfirmDialog
            action={copy.disconnect}
            body={copy.disconnectBody}
            cancel={copy.cancel}
            onAction={() => {
                if (agent) {
                    onConfirm(agent);
                }
            }}
            onOpenChange={(next) => next || onClose()}
            open={open}
            title={copy.disconnectTitle({ name: agent?.name ?? copy.agent.value })}
            tone="destructive"
        />
    );
}

function ConnectionsHead({ action }: { action: ReactNode }) {
    const { sections } = useIntlayer("dashboard-settings");
    return <SectionHead action={action} title={sections.connections} />;
}

function useAccessLabel() {
    const copy = useIntlayer("dashboard-connections");
    const labels = useIntlayer("connect").scopes;
    return (scopes: readonly string[]) => {
        const reads = scopes.includes("ledger:read");
        const logs = scopes.includes("ledger:write");
        const access = [];
        if (reads && logs) {
            access.push(copy.readLog);
        } else if (reads) {
            access.push(copy.read);
        } else if (logs) {
            access.push(copy.logOnly);
        }
        if (scopes.includes("ledger:goals:read")) {
            access.push(labels["ledger:goals:read"].title);
        }
        if (scopes.includes("ledger:manage")) {
            access.push(labels["ledger:manage"].title);
        }
        if (scopes.includes("ledger:edit")) {
            access.push(labels["ledger:edit"].title);
        }
        if (access.length === 0) {
            access.push(copy.read);
        }
        return access.map((label) => (
            <span className="block" key={label.value}>
                {label}
            </span>
        ));
    };
}

export function Connections() {
    const copy = useIntlayer("dashboard-connections");
    const webhooks = useIntlayer("dashboard-webhooks");
    const { locale } = useLocale();
    const toast = useToast();
    const access = useAccessLabel();
    const [connecting, setConnecting] = useState(false);
    const [target, setTarget] = useState<Agent | null>(null);
    const [disconnecting, setDisconnecting] = useState(false);
    const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
    const [thisYear] = useState(() => new Date().getFullYear());
    const [webhooksOn] = useState(() => webhooksOpen(Date.now()));
    const query = useQuery(connectionsQuery);
    const { data } = query;
    const firstLoad = useKeptFailure(query.error, query.isPending);
    const failedFirstLoad = firstLoad.error !== null && data === undefined;
    const failure = firstLoad.error ?? new Error("The agents did not load");
    const agents: readonly Agent[] = (data ?? []).filter(({ id }) => !gone.has(id));

    const day = (at: number) =>
        new Date(at).toLocaleDateString(locale, {
            day: "numeric",
            month: "short",
            year: new Date(at).getFullYear() === thisYear ? undefined : "numeric",
        });

    const disconnect = async (agent: Agent) => {
        const disconnected = { title: copy.disconnected({ name: agent.name ?? copy.agent.value }).value };
        setDisconnecting(false);
        setGone((current) => new Set(current).add(agent.id));
        try {
            await convexClient().mutation(api.mcp.revokeConnection, { id: agent.id });
            toast.add(disconnected);
        } catch {
            setGone((current) => {
                const next = new Set(current);
                next.delete(agent.id);
                return next;
            });
            toast.add({ title: copy.disconnectFailed.value, type: "destructive" });
        }
    };

    return (
        <>
            <Banks header={ConnectionsHead}>
                <SettingsCard
                    action={
                        data === undefined ? null : (
                            <span className="text-app-muted text-app-caption font-app-mono tabular-nums">
                                {copy.agentsCount({ count: agents.length })}
                            </span>
                        )
                    }
                    footer={
                        <div className="flex w-full flex-wrap items-center gap-3">
                            <ServerLine />
                            <Button className="ms-auto" onClick={() => setConnecting(true)} size="sm" variant="outline">
                                {copy.connect}
                            </Button>
                        </div>
                    }
                    title={copy.agents}
                >
                    <Skeleton loading={data === undefined && !failedFirstLoad}>
                        {failedFirstLoad ? (
                            <LoadError
                                error={failure}
                                kind="dock"
                                onRetry={() => query.refetch()}
                                retrying={firstLoad.retrying}
                                title={copy.loadFailed}
                                works={copy.works}
                            />
                        ) : (
                            <>
                                {query.isError ? (
                                    <StaleLine
                                        at={query.dataUpdatedAt}
                                        error={failure}
                                        onRetry={() => query.refetch()}
                                        retrying={query.isFetching}
                                        works={copy.works}
                                    />
                                ) : null}
                                {agents.length === 0 ? (
                                    <Empty body={copy.emptyBody} kind="dock" title={copy.emptyTitle} />
                                ) : (
                                    <Table aria-label={copy.agents.value} data-rows-enter framed maxHeight="none">
                                        <Table.Header className="in-data-[sticky]:bg-card">
                                            <Table.Row>
                                                <Table.Head>{copy.agent}</Table.Head>
                                                <Table.Head>{copy.access}</Table.Head>
                                                <Table.Head className="max-sm:hidden">{copy.connected}</Table.Head>
                                                <Table.Head className="max-sm:hidden">{copy.lastUsed}</Table.Head>
                                                <Table.Head />
                                            </Table.Row>
                                        </Table.Header>
                                        <Table.Body>
                                            {agents.map((agent) => {
                                                const name = agent.name ?? copy.agent.value;
                                                return (
                                                    <Table.Row key={agent.id}>
                                                        <Table.Cell>
                                                            <span className="flex items-center gap-2.5 font-medium">
                                                                <span className="bg-app-fill text-app-muted rounded-app-sm grid size-8 shrink-0 place-items-center">
                                                                    <HugeiconsIcon icon={BotIcon} size={16} />
                                                                </span>
                                                                <span className="ph-no-capture max-w-56 truncate">
                                                                    {name}
                                                                </span>
                                                            </span>
                                                        </Table.Cell>
                                                        <Table.Cell>{access(agent.scopes)}</Table.Cell>
                                                        <Table.Cell className="font-app-mono max-sm:hidden">
                                                            {day(agent.createdAt)}
                                                        </Table.Cell>
                                                        <Table.Cell className="font-app-mono max-sm:hidden">
                                                            {agent.lastUsedAt === undefined
                                                                ? copy.neverUsed
                                                                : day(agent.lastUsedAt)}
                                                        </Table.Cell>
                                                        <Table.Cell align="end" className="w-24">
                                                            <Button
                                                                onClick={() => {
                                                                    setTarget(agent);
                                                                    setDisconnecting(true);
                                                                }}
                                                                size="sm"
                                                                variant="ghost"
                                                            >
                                                                {copy.disconnect}
                                                            </Button>
                                                        </Table.Cell>
                                                    </Table.Row>
                                                );
                                            })}
                                        </Table.Body>
                                    </Table>
                                )}
                            </>
                        )}
                    </Skeleton>
                </SettingsCard>
                {webhooksOn ? (
                    <SettingsCard title={webhooks.webhooks}>
                        <Link
                            className="hover:bg-app-hover min-h-app-row flex w-full items-center gap-3 px-4 py-3 text-left"
                            to="/settings/connections/webhooks"
                        >
                            <span className="bg-app-fill text-app-muted rounded-app-sm grid size-7 shrink-0 place-items-center">
                                <HugeiconsIcon icon={WebhookIcon} size={15} />
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="text-app-body block font-medium">{webhooks.rowTitle}</span>
                                <span className="text-app-muted text-app-label block">{webhooks.rowHint}</span>
                            </span>
                            <HugeiconsIcon className="text-app-muted size-4.5" icon={ArrowRight01Icon} />
                        </Link>
                    </SettingsCard>
                ) : null}
            </Banks>
            <ConnectDialog onClose={() => setConnecting(false)} open={connecting} />
            <DisconnectDialog
                agent={target}
                onClose={() => setDisconnecting(false)}
                onConfirm={disconnect}
                open={disconnecting}
            />
        </>
    );
}
