# React effects

Product code never calls `useEffect`, `useLayoutEffect` or `useInsertionEffect`. Agents and people both misjudge them, and a reviewer should not have to decide whether one effect deserves to exist. Use the named hooks in `apps/native/src/lib/lifecycle.ts` (`@/lib/lifecycle`) or `packages/shared/src/lifecycle.ts` (`@outlayr/shared/lifecycle`, for the web app and the site).

The two copies are identical. Native can't import the shared one: `@outlayr/shared` pins its own React, and Metro would bundle a second copy. Change both together.

## Before reaching for a hook

Most effects should not become a hook at all. In order:

1. Derive the value in render.
2. Do the work in the handler that causes the change.
3. Remount with a `key` to reset state.
4. Render the outcome: expo-router's `<Redirect>` instead of navigating from an effect.
5. Read outside state with `useSyncExternalStore` through a shared store, or `useAtomValue` / `useAtomMount` on an atom.
6. Move the work into a module service or an atom that watches the source, so no component owns it.
7. For animation, Reanimated's `useDerivedValue` or `useAnimatedReaction`; for a DOM node, a ref callback or `onLayout`.

Callbacks passed to the named hooks never set state from props or other state: that is the derive-in-render case. A timer or listener that a callback starts may set state when it fires.
