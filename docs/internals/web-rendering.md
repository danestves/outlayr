# Web app: server render, local clicks

The web app (`apps/app`, at app.tryoutlayr.com) sends a finished page on every load and never waits on the network after it. The server reads the visitor's ledger and renders the real screen, so the first paint has the rows, the name and the photos. From then on every click reads collections already in the browser.

## How a load works

The `_account` route gets the token in `beforeLoad`, the `_app` loader pulls the ledger on the server (`serverLedger`), and the rows go into the HTML with their cursor. The browser fills the same collections before React hydrates and its sync subscribes from that cursor, so it downloads only rows written after the render. A client navigation into `_app` (after sign-in) runs the loader in the browser under the pending skeleton.

- With neither a live `convex_jwt` cookie nor the session cookie, the server skips the round trip and sends a real 307 to `/login`.
- The profile comes from the token's claims, so a load makes no session request. The token carries no avatar, and its name or email can be one load behind a change made on another device. Settings paints the avatar and the verified flag, so `serverAccountState` reads the real session there, and that answer wins.

## Home, Accounts and Transactions open on recent rows

A load of `/`, `/accounts` or `/transactions` with no search params does not pull the whole ledger. `pullLight` asks `sync.pullRecent` for the money rows since a cutoff, the repeating entries, and an opening balance per account for everything older (`docs/internals/ledger-cells.md`). `lib/light-views.ts` holds the routes and how many months each reads.

- On Accounts, a card statement starts from the balance at its close (`ownBalanceAt`), which counts the opening, and an account's opened day is the day before the cutoff when the opening holds any of its flows.
- The rows are seeded at cursor 0: what the seed leaves out (older money rows, their tombstones, tags) is picked by date, so no later cursor is true. The browser's sync downloads the whole ledger behind the painted page, but its first run sends `seeded` (the `through` seq `pullRecent` read at, its `since` and tables), and the server leaves out every row at or below that seq that `pullRecent` returned (`heldBySeed`). Every write takes a new seq, so a row edited or deleted after the seed still arrives. A restarted run drops `seeded`. When the last page is in the tables (`ledgerSync(db).landed()`), `LiveDashboard` drops the opening and every screen reads the rows.
- `heldBySeed` must keep matching what `pullRecent` reads. A change to either changes both, or a light load keeps a row the server skipped or loses one it should have sent; the seed test in `confect/ledgerCells.test.ts` fails when they drift.
- Until then only those routes may render, and only a view the rows cover (`viewCovered`: `homeCovered`, `accountsCovered`, and `listCovered` for the Transactions range). Any other route, an older period, or a longer span shows its pending screen for that moment.
- The server uses the whole pull instead when `pullRecent` fails or answers `null` (sums not built, which also starts `ledgerCells.build` for the next load), and when the view could not open on the rows. Each route's check in `light-views.ts` decides that; card statements and installment plans that reach before the cutoff are the usual reason.
- Parts of Accounts that need the history wait inside `<Skeleton loading>` instead of holding the page: an archived account's last entry when the opening folded it, and the archive and delete dialogs' counts and the balance a delete leaves (`accountFacts` and `netAfterDelete` answer `null`), with their buttons disabled. Changing an account's currency is refused until the history lands, because the restated opening balance reads every entry.
- A save that reaches a money row dated before the cutoff, new or moved, makes the opening wrong (`reachesOpening`). From then on the screen waits on its pending screen until the history lands.
- A new figure on either screen that reads further back than its cutoff must be added to its check, or it paints wrong until the history lands. A new light route needs a check of its own and an equality test in `home/light.test.ts`.
- Until the history lands the period picker lists only the periods that start on or after the cutoff (`periodKeysOf`). An older month could hold a repeating entry and nothing else, and its total would be wrong.
- If the sync gives up before the history lands, Home stays as painted and any other route shows the not synced screen, whose retry reloads the page into the whole pull.

## Rules for new work

- Read ledger data from the collections in `lib/ledger-db.ts`, through the dashboard context. `LedgerBooks` extends the rows the read model in `@outlayr/money/ledger-view` reads, so a schema change that breaks a read fails the build there. Tags (`tagBooks`) and an entry's attachments and split parts (`recordBooks`) are separate groups, read by the few screens that need them, so a tag change does not rebuild every screen's ledger.
- Read a table with `useRows`, not `useLiveQuery`. The router streams every live query's rows into the page beside the hydrated tables, which sent each row twice.
- No server function, `beforeLoad` round trip or awaited query between a click and its paint. Filters are search params over data already in memory, and the session token is kept in the router context until it expires.
- Anything the first paint needs from Convex is fetched on the server and carried to the browser, as the rows and the profile are. A `useQuery` written in a screen renders empty on the server and fills after hydration, which is the flash this design exists to remove.
- The tables pick the server's sync from the `SERVER` dependency (`lib/db.ts`), not from `import.meta.env.SSR`, because vitest sets that flag in node.
- Render nothing on the server that differs in the browser. The server has no window and runs in UTC: read widths through `useSyncExternalStore` with a server answer (see `_app.settings.index.tsx`), and format ledger dates with the zone the ledger math uses, never the machine's.
- Set `pendingMs: 0` and `pendingMinMs: 0` on a route with a pending component: the router's default holds it on screen for 500 ms, whatever the data does.
- One cursor serves every table, so the tables start, fail and restart together, and none is read from Convex on its own. The pull starts only once every table is open, which `preloadLedger` does: a pull started earlier would begin at cursor 0 and download the whole ledger again. Exchange rates are not the user's rows and stay a plain query collection in the browser, except on a profile: its rates belong to that ledger, so the server reads them from the public rate catalog and carries them in the page.
- The cursor sent with the page is the one whose rows every table holds, read in the same `dehydrate` as the rows (`exportSyncMeta`). A cursor ahead of its rows would lose them for good; one behind only downloads them again.
- The same watch that reloads a page behind the server's seq lets a write end: a push answers with the seq of every table, the pull leaves the tables no screen reads out, and only the server's seq can carry the cursor past their rows.
- A deleted entry or transfer leaves its table, as the server's queries used to leave it out. Every other table keeps the tombstone, which the read model filters.
- A tile's image is `photoSrc(imageKey)`. The `/photos/<key>` route resets the `/**` header rule in `vite.config.ts`, because a route rule's headers overwrite the ones a handler sets. Nothing signs photos during a render, so a page costs the same however many photos the ledger holds.
- A screen's pending state is that same screen inside skullet's `<Skeleton loading>`, fed by `sampleDashboard`, so it cannot drift from the real layout. It shows only on a client navigation into `_app`. Leave the live screens unwrapped: their `MutationObserver` serializes the DOM after every chart hover.
- The onboarding gate (`Ledgered` in `routes/_account/_app.tsx`) runs in render, over the books and the device's progress in `localStorage` (`lib/onboarding.ts`). It must stay out of the loader. Progress is written before the step's first ledger write, because that write alone makes the ledger look set up and would end the flow.
- A UI preference the first frame needs is a cookie the loader reads, as the rail's fold is (`lib/sidebar-state.ts`, `outlayr-sidebar`). A toggle writes it through a server function without awaiting, and the value reaches the component as loader data so the server render paints it. A preference kept in `localStorage` would paint the default and snap after hydration, which is the flash this design removes.

## Profiles

A profile is a whole ledger. The web app opens one profile per page load, never two in one document.

- The cookie `outlayr-profile` names it, so the loader knows the ledger before it reads it. Personal is the absence of an id. A load that names a profile that is gone, or one the visitor has not joined, falls back to Personal and tells the browser to drop the profile's unsent rows.
- The switcher reads the registry rows and the joined rows as live queries, so a rename, a removal or a new join lands without a reload.
- The active profile is on the `DbClient` under the `PROFILE` dependency, which is how `pushRows` and `ledgerSync` scope their calls. Client code never reads the cookie: the page's first `<head>` script sets `window.__OUTLAYR_PROFILE__` to the validated id, and every collection and store opened after it is that profile's.
- Switching writes the cookie through a server function and reloads the page, as the phone reloads. Nothing of the old ledger survives with the new id: unsent rows, onboarding progress, import drafts and saved reports are keyed per profile, and signing out still clears every unsent key.
- Profile rows are written straight to Personal (`push` with no `profileId`), never through the active ledger's committer, so creating or renaming one while another profile is open cannot land in that profile.
- Notion imports and the MCP assistant still read Personal only.
- A sync refused with `NOT_PROFILE_MEMBER` or `PROFILE_DELETED` leaves a note the next load reads, forgets the profile's unsent rows and its cookie, and lands on Personal. While `PROFILE_SHARING` is off, a joined profile keeps its members and Leave so a member can still get out.

## Data that is not a ledger row

The plan, usage limits, the profile, sessions, sign-in methods, connections, referrals, shared links and push settings are account state. They are TanStack Query answers, not collections.

- Define the query once in `lib/account-state.ts`; a screen reads that same options object. Nothing is prefetched on the `_app` mount: every convexQuery in the cache is a live subscription for the session. A query that only reads deployment config is a one-shot `queryOptions` with `staleTime: Infinity`, not a `convexQuery`.
- Unknown is not a value. Until an answer exists, render the same card inside `<Skeleton loading>`, with one sample row where a count decides the height. Never render a default that reads as an answer: Free, 0, a switch that is off, "not shared", a nav item that is missing.
- Every answer the server fetched lands in the HTML, so send no secret: the session list drops the token (`sessionRows`).
- The better-auth endpoints are read with the visitor's cookies forwarded (`authGet`). Convex answers their dates as epoch milliseconds, so the schemas take a number or a string.
- An action has no live subscription, so it needs a real `staleTime` (`planQuery`: 5 minutes, and Plan settings asks again on every mount). Listed queries set `gcTime: Infinity`: a collected query loses its Convex watch.
- The settings pending tree renders under a query client that never fetches (`SettingsPending`), so an answer that lands mid-skeleton cannot move the bones.

## How a write works

Every ledger commit goes through `ledgerCommitter` (`lib/ledger-committer.ts`), used by components as `useLedgerCommitter()`. It never rejects: `settled` resolves to `saved`, `failed` or `undone`.

- A dialog never awaits its commit. It commits, closes and starts any navigation in the same handler, and the `failed` copy is how a refusal is heard. No inline error and no saving spinner: the dialog is gone before either could show.
- A form whose typing a refusal would lose reads the answer only to bring it back: `reopen(flow)` from `useAccountFlows()` with the values as the flow's `draft`. It does nothing while another dialog is open.
- An action with Undo is `commitWithUndo`, not a commit followed by a second one that takes it back.
- Notices go to the shell's host unless the page has its own toast region. Such a page passes its surface (`entryNotices`, `ruleNotices`, `settingsNotices`), which also says how long its Undo lasts: do not add a second hold constant or a hand-made failure toast.

Under the hook:

- Unsent rows are written to `localStorage` when their push starts and removed when it is answered. `resume()`, run as each signed-in load starts, shows what a closed page left, sends it once the server has answered the load, and drops rows of another account. A refused load leaves them stored. Sign-out clears them (`forgetLedger`).
- A failed commit leaves nothing shown and nothing stored. `retry()` on its outcome shows and pushes the same rows again.
- A held commit (`{ holdMs }`) is the Undo window: it is pushed when the hold runs out, on `flush()` or on `pagehide`, and `undo()` and `add()` return false after that. It reaches storage when it is pushed, not while it is held, so another tab cannot send what the person may still undo.
- A dehydrate holds only rows the server has confirmed, so a page never carries an unsent row and `resume()` cannot apply one twice. `ledger-committer.test.ts` pins this.
- A failed commit rolls back every unsent commit on the same rows, as TanStack DB does for conflicting transactions.
- The push runs beside the TanStack DB transaction, not inside its handler: a transaction that shows nothing never runs its handler. The transaction ends only after the sync has handed the tables every row up to the push's seq, or the change flickers back for a frame.
- Rows are built by pure functions in `lib` (`*-writes.ts`, `transfer-create.ts`), never in a component. Do not call `createTransaction` or `pushRows` for ledger rows anywhere else. Settings (`writeSettings`) and the archive import are the two exceptions. `writeSettings` shows the change at once and rejects when it is refused: call it through `useSaveSettings()` or catch it and `notify`, never bare.

## The page is the user's financial data

The HTML of every `_app` page holds the visitor's whole ledger and account state, so it is never cached: not by a CDN, not by a service worker. Nothing of the ledger is kept in the browser between loads. Unsent rows sit in `localStorage`, tagged with the user, cleared on sign-out and dropped on a load by anyone else. Signing out, or signing in by email, tells other tabs (`announceSessionChange`), and they reload, so none keeps showing the previous account's rows. An Apple or Google sign-in returns through a redirect and does not announce.

## Measuring

Measure a production build against a backend with real latency, not `vp dev` on localhost: a local Convex hides the round trips the server pull pays. Each extra serial call on the load path costs a round trip, so fetch beside the pull, never after it.

Every server render reports its steps in the `Server-Timing` header (`timed` in `lib/server-timing.ts`, `total` in `src/server.ts`), so the browser's Network panel shows where a slow load went. Wrap a new server step on the load path in `timed`. Cloudflare replays the HTML's `Link` header as 103 Early Hints; it only reads `preload` and `preconnect`, so `src/server.ts` rewrites `modulepreload`.
