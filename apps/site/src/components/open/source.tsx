import { SOURCE_URL } from "@/lib/site";

const SOURCE_LINK =
    "fluid text-muted hover:text-foreground decoration-border mt-2 inline-block font-mono text-xs underline underline-offset-4";

export function SourceLink({ file, source }: { file: string; source: string }) {
    return (
        <a className={SOURCE_LINK} href={`${SOURCE_URL}/blob/main/packages/backend/confect/${file}`}>
            {source} · {file}
        </a>
    );
}
