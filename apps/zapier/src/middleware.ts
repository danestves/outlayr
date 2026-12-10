import type { BeforeRequestMiddleware } from "zapier-platform-core";

import { ORIGIN } from "./constants.js";

export const includeBearerToken: BeforeRequestMiddleware = (request, _z, bundle) => {
    const token = bundle.authData["access_token"];
    if (token && request.url.startsWith(ORIGIN)) {
        request.headers = { ...request.headers, Authorization: `Bearer ${token}` };
    }
    return request;
};
