import type { APIRoute } from "astro";
import { validatePrefix } from "intlayer";

import { downloadResponse } from "@/server/download";

export const prerender = false;

export const GET: APIRoute = ({ params, request }) => {
    const { isValid, localePrefix } = validatePrefix(params.locale);
    if (!isValid || localePrefix !== params.locale) {
        return new Response(null, { status: 404 });
    }
    return downloadResponse(request, params.locale);
};
