import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { AccountsScreen } from "@/components/dashboard/accounts/accounts-screen";
import { accountsSearch } from "@/components/dashboard/accounts/search";
import type { AccountsSearch } from "@/components/dashboard/accounts/search";
import { pageHead } from "@/lib/route-title";

export const Route = createFileRoute("/_account/_app/accounts/")({
    component: Accounts,
    head: pageHead("accounts"),
    validateSearch: accountsSearch,
});

function Accounts() {
    const search = Route.useSearch();
    const navigate = useNavigate();
    const onSearch = (next: AccountsSearch, options?: { replace?: boolean }) =>
        navigate({
            replace: options?.replace,
            resetScroll: false,
            search: (prev) => ({ ...prev, ...next }),
            to: ".",
        });
    return <AccountsScreen account={search.account} onSearch={onSearch} tab={search.tab ?? "all"} />;
}
