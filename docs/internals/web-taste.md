# Web taste: the rules every apps/app screen follows

Tokens say what to use. These rules say why. Read this before changing anything a person sees under `apps/app`. [Doop sync](../design/doop-sync.md) maps the canvas onto code (pages, tokens, parts); the canvas guide `web-app-v2` on [ileol1ZjRy](https://doop.design/c/ileol1ZjRy) is the source both follow.

Rules are numbered so a review can cite one. A review comment that applies to more than one screen becomes a new rule here, or a lint rule when a check can catch it.

## Look

1. Tokens only. Type is a `text-app-*` step, corners a `rounded-app-*` step, colour a `--color-app-*` token. No `text-[13px]`, no hex, no Tailwind palette colours.
2. Geist for words, Geist Mono with tabular numbers for every amount, date and count. Weights 400, 500 and 600.
3. Vermilion tint is the only accent, and a view has one primary button.
4. Green and red mean money in and out, nothing else. Warnings use `--color-app-warn`.
5. Charts use the person's real category colours. No invented palettes.
6. Dense over decorative. No card or pill chrome around content that a row or a rule line already groups.
7. No tinted callout box with a coloured left bar. A notice goes inside the structure already there: a status line, a second line under a value, a dimmed row.
8. No light-grey subtitle line above a section, and no uppercase labels.
9. Icons are Hugeicons stroke-rounded. Logos come from the [merchant logo pipeline](../operations/merchant-logos.md), never a grey tile or an invented mark.

## Copy

10. Minimal and in sentence case. No filler, no em dashes.
11. Use the person's own data when they have some: "You kept $1,214.60 in October. Name what it is for."

## Motion

12. Every redesign ships its motion in the same PR: one-shot reveals, enter transitions for panels, rows and numbers, a reduced-motion fallback. CSS first, with the tokens and keyframes at the end of `apps/app/src/index.css`.
13. Nothing repaints forever: no spinner, pulse or shimmer. Loading is the real layout in static skeleton blocks; progress is a static bar with a figure. Button's `loading` prop draws a spinner, so it stays off.
14. Menus open instantly. A segment swap dissolves.

## States

15. Empty: thin outlines of what the slot will hold, fading into one short title, one line and the screen's real add verb. Filter and period empties offer their way out (Clear filters, Back to October) instead.
16. Errors keep what loaded and say so in one line with Retry. Offline is a thin bar under the page bar.
17. No screen changes or blocks because there is no account. Each form handles it the way `apps/native` does.

## Page templates

Every route is one of five shapes. A new screen picks one; it never invents a sixth.

| Template | Shape | Screens |
| --- | --- | --- |
| List | Page bar (title, period and filters, one primary), filter row, table in a Frame. A row opens detail. | Transactions, Accounts, Recurring, Debts, Installments, Goals, Rules |
| Detail | Full page with a back link in the page bar, a KPI band, then panels. An entry or transfer opens in a right sheet over its list instead. | Account, budget category, goal, debt, installment plan, saved report |
| Form | Create and edit in a centred dialog, or a right drawer when the form is long. Validation is inline. Destructive confirms are 448 wide, say what is lost, and end with an Undo toast when reversible. | Every create, edit and delete |
| Settings | Settings nav beside cards of key-value rows. | Settings and its sub pages |
| Metrics | KPI band, then chart panels. | Home, Insights |

The page bar is `PageBar` (`apps/app/src/components/dashboard/shell/page-bar.tsx`) on the List, Detail and Metrics templates: an optional back link, the title at `text-app-heading`, an optional subline, actions on the right. Those screens never draw their own title. Settings, auth, onboarding, import, the Money Manager importer, the paywall and printed reports still draw their own heading.

## Done

A screen is done when it matches its frame on the canvas in dark and light, at desktop and phone width, with its empty, loading and error states, and breaks none of the rules above. A changed header over the old screen is not done.
