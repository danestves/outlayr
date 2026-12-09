# Doop sync: the web app's design contract

The Doop canvas "Outlayr (Web App) - V2" ([ileol1ZjRy](https://doop.design/c/ileol1ZjRy)) is the source of the web app's look. The older canvas "Outlayr" ([qglUCf5arb](https://doop.design/c/qglUCf5arb)) keeps the phase-1 frames and the v2 directions as an archive; pages not yet redesigned show them on V2 as `Before ·` image frames. This page maps it onto `apps/app`: where tokens and parts live, and what still sits outside the contract.

## Where things live

- **Tokens:** `packages/shared/src/tokens.css`. Values come from the canvas's web tokens and nowhere else. `apps/app/src/index.css` consumes them: it maps them onto PanelUI's names (`--primary`, `--card` and so on) and holds no palette of its own.
- **Themes:** light is the default, with no attribute. Dark applies under `data-theme="dark"`. The web app's dark palette is scoped to `.app-shell` and the toast viewport, because `:root[data-theme="dark"]` already holds the phone's dark palette that apps/site's phone mockups draw with.
- **Parts:** PanelUI (`panelui-web`) is the parts layer. The app's own primitives in `apps/app/src/components/ui/` sit on top of it, only where they add something.
- **Motion:** duration and easing tokens in `tokens.css`. The CSS set is at the end of `apps/app/src/index.css`, and the router helper is in `apps/app/src/lib/motion.ts`.
## Colour tokens

Utilities read `bg-app-*`, `text-app-*` and `border-app-*`. The values are in `tokens.css`.

### App-only extensions

These names are not canvas tokens. Each one is kept, with a comment in `tokens.css`, because folding it into the token it resembles would change how a screen looks.

| Name                       | Light       | Dark        | Why it stays                                                                                                 |
| -------------------------- | ----------- | ----------- | ------------------------------------------------------------------------------------------------------------ |
| `--color-app-hover`        | `#17150f05` | `#ffffff08` | The light-theme guide's hover fill. The values match the guide, which has no token for it.                     |
| `--color-app-float`        | `#fffefb`   | `#26251b`   | Older than the canvas's floating surfaces, which use group (and the selected segment, which uses segment). Moving to them is a visual change. |
| `--color-app-shadow-far`   | `#1c191738` | `#000c`     | The light-theme guide's popover shadow pair, which `--shadow-app-*` is built from.                            |
| `--color-app-shadow-near`  | `#1c19171f` | `#0006`     | As above.                                                                                                      |
| `--color-app-track`, `--color-app-chip` | `#d6d4ce`, `#c6d8cc` | phone palette | apps/site's. The web app does not use them.                                                    |
| `--color-app-count`, `--color-app-on-count` | tint 18% over bg; tint with 35% ink | same mixes | The canvas's Transactions badge mixes. Declared in `index.css`'s `@theme inline`, so they resolve per element under an accent or dark scope. |

`--color-app-scrim` had no consumer in `apps/app`, so it was removed. PanelUI's dialog backdrop is `bg-black/40`, which is the canvas's `#0006`.

## Type, radius, spacing and shadow

These scales are derived from the canvas guides, not read from tokens. The canvas has no named scale, so the names are the code's. They are in `tokens.css`.

Shadows are plain custom properties, not `@theme` entries, because Tailwind inlines a theme shadow's literal value and the dark scope could not reach it. Use them as `shadow-(--shadow-app-popover)` or `var()`.

`apps/app/src/lib/utils.ts` registers the `app-` scales with tailwind-merge, so `cn()` resolves `text-muted-foreground text-app-label` and `h-9 h-app-control` correctly. PanelUI merges a part's `className` with its own tailwind-merge, which does not know these names: on a PanelUI part, `text-app-*` beside a text colour drops one of the two, and `rounded-app-*` or `h-app-*` beside the part's own radius or height is decided by CSS order. Put type tokens on an element you own until PanelUI takes a merge config.

## Motion

The canvas names five transitions. The code spells them the same way.

| Canvas name  | Where the canvas uses it                       | Duration token                         | Easing token          | In code |
| ------------ | ---------------------------------------------- | -------------------------------------- | --------------------- | ------- |
| `push-left`  | Drill-down. Back plays it in reverse.          | `--duration-app-push` (450ms)          | `--ease-app-slide`    | Router: `viewTransition("push-left")`, and `{ back: true }` for back. Element: `data-motion="push-left"`, plus `data-back`. |
| `slide-up`   | A sheet coming in, a speed dial opening        | `--duration-app-slide` (450ms)         | `--ease-app-slide`    | PanelUI Sheet. Element: `data-motion="slide-up"`. |
| `slide-down` | A sheet going out                              | `--duration-app-slide` (450ms)         | `--ease-app-slide`    | PanelUI Sheet. Element: `data-motion="slide-down"`. |
| `dissolve`   | A segment swap                                 | `--duration-app-dissolve` (200ms)      | `--ease-app-dissolve` | Router: `viewTransition("dissolve")`. Element: `data-motion="dissolve"`. |
| `instant`    | Menus, period and filter menus                 | `--duration-app-instant` (0ms)         | none                  | `MenuContent`. Router: `viewTransition("instant")` returns `false`. Element: `data-motion="instant"`. |

- **Values:** the canvas names the transitions but gives no timing. The durations and easings are what PanelUI already ships: Sheet's 450ms `cubic-bezier(0.32, 0.72, 0, 1)` and Dialog's 200ms `cubic-bezier(0.2, 0, 0, 1)`. `push-left` reuses the slide timing.
- **Reduced motion:** under `prefers-reduced-motion: reduce`, every duration token is 0ms, and a global rule at the end of `index.css` zeroes every animation and transition, PanelUI's own included. Everything plays as `instant`.
- **Route transitions:** they animate the content pane (`app-content`) only. The sidebar holds still.
- **No looping motion:** web-app-v2 forbids anything that keeps repainting, so there are no spinners, pulse or shimmer. A skeleton is a static block on the raised surface, and progress is a static bar with a figure.
- **`useTransition`:** it is not used as a name because it would shadow React's hook. The router helper is `viewTransition`.

## Primitives

| Part         | Use                                                    | Notes                                                                                                   |
| ------------ | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Button       | `panelui-web/button`                                   | Sizes `sm`, `md`, `lg` are 32, 36 and 44, as the canvas has them. Do not use `loading`: it draws a spinner. |
| IconButton   | `@/components/ui/icon-button`                          | A Hugeicon and a required `label`. Sizes `sm`, `md`, `lg` are 32, 36 and 44. Ghost by default.          |
| Input, Field | `@/components/ui/text-field`                           | Field, Label, Input, description and error in one. Use `panelui-web/field` and `/input` directly for anything else. |
| Money        | `@/components/ui/money-field`                          | PanelUI CurrencyInput with the app's currencies, number locale and translated labels.                  |
| Card         | `panelui-web/frame`                                    | The canvas's Frame family: `default`, `plain`, `band` (CardFrame) and `inset`.                          |
| Dialog       | `@/components/ui/dialog-content` inside `Dialog`       | Carries the shell's tokens into the portal. Create and edit open in a dialog.                           |
| Sheet        | `@/components/ui/sheet-content` inside `Sheet`         | Carries the shell's tokens. Detail opens in a right sheet. PanelUI's slide is `slide-up` / `slide-down`. |
| Menu         | `@/components/ui/menu-content` inside `Menu`           | Carries the shell's tokens and opens `instant`. Menus are 224 to 288px wide.                            |
| Select       | `@/components/ui/select-content` inside `Select`       | Anchored below the trigger on the same float surface, instant.                                          |
| Popover      | `@/components/ui/popover`                              | The menu surface with an optional title row and footer.                                                 |
| Tooltip      | `@/components/ui/tooltip` inside `Tooltip`             | Ink label, no arrow, with panelui's 500ms provider timing.                                              |
| Confirm      | `@/components/ui/confirm-dialog`                       | PanelUI AlertDialog with the shell's tokens. Deleting an entry and the session expiry use it.           |
| Tabs         | `panelui-web/tabs`                                     | A segment swap is `dissolve`.                                                                           |
| Toast        | `panelui-web/toast`                                    | The viewport sits outside the shell and gets the same token scope.                                      |
| Table        | `panelui-web/table`                                    |                                                                                                         |


### Amount fields outside MoneyField

These use a bare `inputMode="decimal"` input and stay as they are: `onboarding/first-entry.tsx` (an amount slot inside the sentence), `transactions/filter-row.tsx` (the amount filter), `settings/currency-converter.tsx` (a converter, closer to Exchange) and the unreadable-amount fix in `import/file-done.tsx` (raw cell text the parser reads again, inside a 128 wide table cell). The transfer flow already uses Exchange.

## Off contract

Known and left for the screen phases:

- **Raw controls:** the account sheet's sign-out row stays a raw `<button>` until there is a row part, because Button's ghost hover and weight would change the row.

- **Accent inside the shell:** `accentCss` (`lib/accent.ts`) writes the tint and on-tint on `:root`. The shell scope sets `--color-app-on-tint` again in both themes, and `--color-app-tint` again in dark, so inside the shell a non-default accent shows as vermilion in dark and keeps the default on-tint.
- **Pages outside the shell:** `login`, `connect`, the paywall and the ledger gate carry `app-shell` on their root. Any portal without it reads the phone's dark palette from `:root`. So does `html` itself, whose background is `--color-app-bg`.
- **Duplicate block on the site:** apps/site keeps its own copy of the `.app-shell` palette, which matches these values.
