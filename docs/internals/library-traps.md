# Library traps

Library behavior that breaks code far from where we first hit it.

## SQLite and Drizzle

- **drizzle 1.0 cannot adopt an Expo migration log**, and `legacy-migration-names.ts` is frozen: it never grows. Migration folder names are `<YYYYMMDDHHMMSS>_<NNNN>_<tag>` so same-second migrations still sort in shipped order. Never roll an update back to a pre-1.0 bundle: 1.0 stamps migrations it applies with their folder second, so 0.45 re-runs 0034 to 0037 on a device 1.0 migrated past 0033 and fails on duplicate columns.
- **drizzle 1.0 wraps driver errors.** A failed statement is a `DrizzleQueryError` whose `cause` is the driver error, so assert on `cause.cause` and show `cause.message`, not the wrapper's SQL. A set operation (`unionAll`) needs every raw `sql` field in its arms aliased with `.as()`.
- **No ANALYZE.** SQLite then takes `col IS NULL` for a selective probe, so a full index on a mostly-null column beats the `date` indexes on every live-row query. Index such columns with a partial index.

## Styling

- **Opacity modifiers on theme colors.** Uniwind compiles `bg-tint/13` to `color-mix(in srgb, unset 13%, transparent)`, which is rejected at runtime. Mix the alpha in code (`apps/native/src/components/sentence/sentence-wash.tsx`) or declare a literal token (`--rail-over` in `apps/native/global.css`).
- **`withUniwind` runs once per component.** Every wrapper lives in `apps/native/src/components/styled.ts`; React Native and Reanimated components take `className` already. A wrapped `GlassView` renders no glass at all: import it from `expo-glass-effect` and size it with `style`.
- **PanelUI's disabled dim never lands.** Its `AnimatedPressable` writes `opacity` every frame, which beats a static class (other classes apply). Dim a wrapper instead (`apps/native/src/components/editor-cta.tsx`).
- **Long-cached web images never change in place.** Badges and logos keep their URL for a year (`fileCacheControl` in `apps/site/src/server/headers.ts`), so a redrawn file ships under a new name.

## Native UI

- **`@expo/ui`'s SwiftUI `List` is not virtualized.** It mounts every child, so long lists use a virtualized list.

## Routing and build

- **Intlayer blocks `*.content.*` in Metro.** A value import resolves under tsc and tsx, then fails to bundle; it once reached a device build. Import content files as types only (`apps/native/src/i18n/catalog.ts`).
