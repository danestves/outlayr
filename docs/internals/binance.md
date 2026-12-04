# Binance link

Binance.com refuses every request from our US egress, including Cloudflare Workers, with HTTP 451. Its browser API also omits `Access-Control-Allow-Headers`, so a page cannot send the signed `X-MBX-APIKEY` request either. The phone is the only peer Binance accepts, so Convex keeps the sealed key and signs a fixed server-side list of paths; the phone sends each request and returns the raw response. Convex parses it, files it through the bank pipeline, and keeps balances.

The API secret never leaves Convex. Only the API key travels in `X-MBX-APIKEY`, and the client cannot name a path or a parameter: it receives only link ids and request ids.

Weight is the scarce resource. Requests are charged per minute and per IP, so a round carries at most twelve requests, incremental reads run first, balances ask every fifteen minutes at most, Pay hourly, and withdrawals and card buys daily. A full P2P page pages by number; Pay pages by moving its own `endTime` to the oldest row while keeping the original window for coverage. A 429 or 418 stops the link until its `Retry-After`.

Every incremental window starts its overlap before the last covered instant: one day for P2P, Pay and card buys, seven days for deposits and withdrawals so slow-settling rows are re-read. Windows stay inside Binance's limits, so deposit and withdrawal spans stay under ninety days and P2P reaches six months. A request that fails three reports is dropped and its source rests, so one broken path cannot stall the rest. Filing is idempotent by transaction id, and the backfill walks each source's full history in fixed windows without duplicating ledger rows.

Asset accounts are scoped to the link and uid, so a re-linked key cannot inherit another link's rows. Balances are only replaced by a complete spot and funding snapshot, and an account's opening balance is anchored once its backfill and balance are both complete.

Keys are refused unless they are read-only and not IP-restricted, since the phone's address changes.

The relay has two limits we accepted instead of running a non-US server. Binance's HMAC covers only the query string, not the path or method, so a phone holding a signed URL could send that query to another endpoint that takes the same parameters until its `recvWindow` lapses. And every response is the phone's word: a modified client could fake `apiRestrictions`, the uid or any row. Both only reach the user's own Binance account and ledger, which is why the uid is never a claim across users. What bounds a stored key is Binance's own rule: a key without an IP whitelist can only have Enable Reading, so a key that slipped past our check is either read-only or locked to the user's IP.
