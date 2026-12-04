import type { ReactNode } from "react";

import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

import { Brand } from "./logo-mark";

export function BrandPage({ actions, children }: { actions?: ReactNode; children: ReactNode }) {
    return (
        <div className="app-shell bg-background text-foreground flex min-h-dvh flex-col">
            <header className="border-border h-app-bar flex shrink-0 items-center gap-3 border-b px-6 max-sm:px-4">
                <Brand className="mr-auto" />
                {actions}
            </header>
            {children}
        </div>
    );
}

export function SessionEmail() {
    const { data: session } = authClient.useSession();
    return <span className="text-muted-foreground ph-no-capture text-app-label truncate">{session?.user.email}</span>;
}

export function Centered({ children, className }: { children: ReactNode; className?: string }) {
    return (
        <main className="flex flex-1 items-center justify-center px-6 pt-8 pb-24 max-sm:px-4">
            <div className={cn("w-full max-w-130", className)}>{children}</div>
        </main>
    );
}
