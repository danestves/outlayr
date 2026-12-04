# Number locale in the web app

For a Spanish UI, the web app writes and reads ledger amounts with the locale of the visitor's region, not the UI language alone. `useNumberLocale()` in `apps/app/src/lib/exchange-locale.ts` returns a tag such as `es-VE` or `es-MX`, and the typed amount reader takes its decimal mark from that tag.

## Why region, not language

CLDR and ICU write a comma decimal for `es-VE`, `es-CO`, `es-AR`, `es-CL`, `es-EC`, `es-BO`, `es-UY` and `es-PY`, and a dot for `es-MX`, `es-PE`, `es-US`, `es-419` and most of Central America (`es-CR` is a comma). Venezuela is Outlayr's biggest market and its banks, BCV tables included, write `1.234,56`. A bare `es` resolves to `es-419`, so the dot mark was wrong for the largest group of readers.

The browser region is a weak country signal: iOS Safari sends only the language, Android Chrome often sends `es-US` or `es-419`, and desktop Chrome often `es-419`. So the order is:

1. An explicit regional UI locale (`es-ES`, `pt-PT`) keeps its own marks.
2. The `cf-ipcountry` header from Cloudflare. `XX` (unknown) and `T1` (Tor) are ignored.
3. The first `accept-language` tag in Spanish that carries a country region.
4. `es-419` / the per-language fallback.

A country tag counts only when `new Intl.NumberFormat(tag).resolvedOptions().locale` returns it unchanged, so `es-FR` falls through to `es-419` instead of keeping a comma mark by accident. The root loader passes `country` and `languages` to the client, so the server render and the hydration agree without reading `navigator`.

Typed amounts stay strict to the chosen locale's decimal mark (see `apps/app/src/lib/typed-amount.ts`). Accepting both marks on every keystroke cannot tell a half-typed `12,50`, heading for `12,500`, from `12.50`; pasted figures with both marks already go through `readPastedAmount` in `apps/app/src/lib/currency-amount.ts`.

`apps/native` decides the same way from the device region (`regionalLocale` in `apps/native/src/domain/money.ts`), so both apps follow the region, not the UI language.

## Known gaps

- Only `es` takes the region guess. Other region-less languages keep their fallback (`fr-FR`, `de-DE`): Swiss group marks differ between runtimes and would break hydration, and no other market needs it.
- Plan and paywall prices still format with the UI language.
- A VPN or a visitor abroad gets the marks of the IP country.
- Push and email copy built on `AMOUNT_SEPARATORS` in `packages/money/src/amount-text.ts` still uses the per-language fallback.
- Compact labels (`USD 1.2 k`) can differ between the server's ICU and an older browser's CLDR, which costs a client re-render on hydration, not a wrong figure. Any locale has this; a deterministic compact formatter would remove it.
