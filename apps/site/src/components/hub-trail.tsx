import { useCopy } from "@/lib/copy";

import { Icon } from "./icon";
import { LocalizedLink } from "./localized-link";

const HUBS = {
    "/blog": "blog",
    "/compare": "compare",
    "/guides": "guides",
    "/help": "help",
    "/tools": "tools",
} as const;

export function HubTrail({ hub }: { hub: keyof typeof HUBS }) {
    const { footer } = useCopy("site");
    return (
        <LocalizedLink
            className="fluid text-muted hover:text-foreground group inline-flex items-center gap-2 font-mono text-xs"
            to={hub}
        >
            <Icon className="fluid group-hover:-translate-x-0.5" name="arrow-left" />
            {footer[HUBS[hub]]}
        </LocalizedLink>
    );
}
