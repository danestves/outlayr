import { describe, expect, it } from "vite-plus/test";

import { signQuery } from "./sign";

// Binance's published HMAC sample, so a wrong encoding or digest order fails here first.
describe("signQuery", () => {
    it("signs the published vector", async () => {
        const signed = await signQuery("NhqPtmdSJYdKjVHjA7PZj4Mge3R5YNiP1e3UZjInClVN65XAbvqqM6A7H5fATj0j", [
            ["symbol", "LTCBTC"],
            ["side", "BUY"],
            ["type", "LIMIT"],
            ["timeInForce", "GTC"],
            ["quantity", 1],
            ["price", 0.1],
            ["recvWindow", 5000],
            ["timestamp", 1_499_827_319_559],
        ]);

        expect(signed).toBe(
            "symbol=LTCBTC&side=BUY&type=LIMIT&timeInForce=GTC&quantity=1&price=0.1&recvWindow=5000&timestamp=1499827319559&signature=c8db56825ae71d6d79447849e617115f4a920fa2acdcab2b053c4b2838bd6b71"
        );
    });
});
