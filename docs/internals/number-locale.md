# Number locale in the web app

For a Spanish UI, the web app writes and reads ledger amounts with the locale of the visitor's region, not the UI language alone.

## Why region, not language

CLDR writes a comma decimal for `es-VE` and most of South America, and a dot for `es-MX`, `es-PE`, `es-US` and `es-419`. Venezuela is Outlayr's biggest market and its banks, BCV tables included, write `1.234,56`. A bare `es` resolves to `es-419`, so the dot mark was wrong for the largest group of readers.

The browser region is a weak country signal: iOS Safari sends only the language, Android Chrome often sends `es-US` or `es-419`. So the Cloudflare `cf-ipcountry` header and then `accept-language` refine it (`apps/app/src/lib/exchange-locale.ts`). The root loader passes `country` and `languages` to the client, so the server render and the hydration agree without reading `navigator`.

Typed amounts stay strict to the chosen locale's decimal mark. Accepting both marks on every keystroke cannot tell a half-typed `12,50`, heading for `12,500`, from `12.50`; pasted figures with both marks already go through `readPastedAmount` in `apps/app/src/lib/currency-amount.ts`.

## Known gaps

- Only `es` takes the region guess. Other region-less languages keep their fallback (`fr-FR`, `de-DE`): Swiss group marks differ between runtimes and would break hydration, and no other market needs it.
- Plan and paywall prices still format with the UI language.
- A VPN or a visitor abroad gets the marks of the IP country.
- Push and email copy built on `AMOUNT_SEPARATORS` in `packages/money/src/amount-text.ts` still uses the per-language fallback.
- Compact labels (`USD 1.2 k`) can differ between the server's ICU and an older browser's CLDR, which costs a client re-render on hydration, not a wrong figure. Any locale has this; a deterministic compact formatter would remove it.
