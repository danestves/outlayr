import { SITE_LOCALES, localeFromParam } from "@outlayr/shared/i18n";
import type { APIRoute, GetStaticPaths } from "astro";

import { agentSite } from "@/lib/agent-tools";

export const getStaticPaths = (() => SITE_LOCALES.map((locale) => ({ params: { locale } }))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ params }) => Response.json(await agentSite(localeFromParam(params.locale)));
