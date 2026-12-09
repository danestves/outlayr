import { api } from "@outlayr/backend/convex/_generated/api";
import { ConvexHttpClient } from "convex/browser";

import { ENV } from "@/env";

export async function getSharedReport(slug: string) {
    const url = ENV.VITE_CONVEX_URL;
    return url ? await new ConvexHttpClient(url).query(api.sharedReports.view, { slug }) : null;
}
