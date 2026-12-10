import { isSiteLocale, localePrefix } from "@outlayr/shared/i18n";
import type { APIRoute } from "astro";

import { downloadResponse } from "@/server/download";

export const prerender = false;

export const GET: APIRoute = ({ params, request }) => {
    const { locale } = params;
    // `localePrefix` gives English undefined, so /en/download 404s like it always has while /download passes.
    const prefix = isSiteLocale(locale) ? localePrefix(locale) : undefined;
    if (prefix !== locale) {
        return new Response(null, { status: 404 });
    }
    return downloadResponse(request, params.locale);
};
