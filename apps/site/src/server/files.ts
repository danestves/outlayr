import { readdirSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";

import send from "send";

import { fileCacheControl, fileType } from "./headers";

// An HTML file is a page, which needs its own policy and language handling.
const PAGE = /\.html$/u;
const ENCODINGS = [
    ["br", ".br"],
    ["gzip", ".gz"],
] as const;

function accepts(header: string | string[] | undefined, encoding: string): boolean {
    return String(header ?? "")
        .split(",")
        .some((part) => {
            const [name = "", ...params] = part.split(";").map((value) => value.trim().toLowerCase());
            const weight = params.find((param) => param.startsWith("q="))?.slice("q=".length);
            return name === encoding && (weight === undefined || Number(weight) > 0);
        });
}

/** Serves the public files of a build; the returned handler says whether the path named one. */
export function publicFiles(root: string) {
    const files = new Set(
        readdirSync(root, { recursive: true, withFileTypes: true })
            .filter((entry) => entry.isFile() && !PAGE.test(entry.name))
            .map(
                (entry) => `/${path.relative(root, path.join(entry.parentPath, entry.name)).replaceAll(path.sep, "/")}`
            )
    );

    return (req: IncomingMessage, res: ServerResponse, pathname: string): boolean => {
        if (!files.has(pathname) || (req.method !== "GET" && req.method !== "HEAD")) {
            return false;
        }
        const copies = ENCODINGS.filter(([, extension]) => files.has(pathname + extension));
        const copy = copies.find(([encoding]) => accepts(req.headers["accept-encoding"], encoding));
        const [encoding, extension = ""] = copy ?? [];
        send(req, pathname + extension, { cacheControl: false, dotfiles: "allow", index: false, root })
            .on("headers", () => {
                const cacheControl = fileCacheControl(pathname);
                const type = fileType(pathname);
                if (cacheControl) {
                    res.setHeader("cache-control", cacheControl);
                }
                if (type) {
                    res.setHeader("content-type", type);
                }
                if (copies.length > 0) {
                    res.setHeader("vary", "Accept-Encoding");
                }
                if (encoding) {
                    res.setHeader("content-encoding", encoding);
                }
            })
            .on("error", (error: { status?: number }) => {
                if (res.headersSent) {
                    res.destroy();
                    return;
                }
                res.writeHead(error.status ?? 500, { "cache-control": "no-store" }).end();
            })
            .pipe(res);
        return true;
    };
}
