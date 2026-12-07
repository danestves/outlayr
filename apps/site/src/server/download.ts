import { linkPrefix, localeFromParam } from "@outlayr/shared/i18n";

import { downloadTarget } from "@/lib/download";

const HEADERS = { "cache-control": "no-store", vary: "User-Agent", "x-robots-tag": "noindex" };

export function downloadResponse(request: Request, locale: string | undefined, origin = ""): Response {
    const { searchParams } = new URL(request.url);
    const prefix = linkPrefix("/", localeFromParam(locale));
    const home = `${origin}/${prefix ?? ""}`;
    const location = downloadTarget(request.headers.get("user-agent") ?? "", searchParams, home);
    return new Response(null, { headers: { ...HEADERS, location }, status: 302 });
}
