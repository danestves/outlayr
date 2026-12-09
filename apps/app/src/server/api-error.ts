const API_ERRORS = {
    bad_gateway: { message: "The backend did not answer. Try again.", status: 502 },
    method_not_allowed: { message: "This endpoint does not take that method.", status: 405 },
    not_found: { message: "No such endpoint or resource.", status: 404 },
    unauthorized: { message: "Sign in first.", status: 401 },
} as const satisfies Record<string, { message: string; status: number }>;

const HEADERS = { "cache-control": "no-store" };
const NOT_FOUND = 404;
const JSON_TYPE = /^application\/(?:problem\+)?json/u;

export const apiError = (code: keyof typeof API_ERRORS) =>
    Response.json(
        { error: { code, message: API_ERRORS[code].message } },
        { headers: HEADERS, status: API_ERRORS[code].status }
    );

// Better Auth answers an unknown path with an empty 404, which an agent cannot tell from a dead host.
export function asJsonError(response: Response): Response {
    if (response.status < 400 || JSON_TYPE.test(response.headers.get("content-type") ?? "")) {
        return response;
    }
    if (response.status === NOT_FOUND) {
        return apiError("not_found");
    }
    return Response.json(
        { error: { code: "error", message: response.statusText || "Request failed." } },
        { headers: HEADERS, status: response.status }
    );
}
