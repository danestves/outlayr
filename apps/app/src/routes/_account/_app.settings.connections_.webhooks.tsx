import { createFileRoute, redirect } from "@tanstack/react-router";

import { Webhooks } from "@/components/dashboard/settings/webhooks";
import { warmWebhooksState } from "@/lib/account-state";
import { webhooksOpen } from "@/lib/webhooks";

export const Route = createFileRoute("/_account/_app/settings/connections_/webhooks")({
    beforeLoad: () => {
        if (!webhooksOpen(Date.now())) {
            throw redirect({ to: "/settings/connections" });
        }
    },
    component: Webhooks,
    // The Settings parent loader does not rerun between its children, so the leaf warms its own query.
    loader: ({ context }) => warmWebhooksState(context.queryClient),
});
