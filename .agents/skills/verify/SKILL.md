---
name: verify
description: Prove an apps/native change works on a real device by replaying its feature from apps/native/src/features.ts and saving a screenshot. Use after a change that a user can see or touch, before filing its PR, and when asked to "verify", "prove it on device" or "attach proof".
---

# Verify

A passing suite proves the data layer, not the screen. Every feature a diff touches gets replayed on a device, and the PR carries the proof.

## The feature map

`apps/native/src/features.ts` lists what a user can reach: the words they use for it (`says`), the route it starts on (`link`, a typed expo-router `Href`, so a renamed route fails `check-types`), the steps, and what the run proves.

- Find the features your diff touches by route or by `says`.
- A feature your change adds or moves gets an entry, or an updated one, in the same PR.
- A sheet or screen that only opens on server state (a policy notice, an app update, the AI consent prompt) gets a fixture in the dev-only `/dev/sheets` route, and its entry links there. Like every route it sits behind onboarding, so finish onboarding on a fresh install before replaying one.
- Steps target what a user sees: `label="..."` from the English copy in `src/content`, or a `testID` as `id="..."`. `see` waits for text to appear; that wait is the assertion.

## Run it

1. Get a device the way the repo's device rules say: in T3, `device_open` on the Simlock host, which returns an `agent-device` command bound to that device. Have the dev client running against your Metro first.
2. Replay the feature, passing the session flags from that command after `--`:

   ```sh
   cd apps/native && node --import tsx scripts/verify.ts <feature> -- --session <session> [--config <file>]
   ```

   It writes the replay script and `<feature>.png` under `$TMPDIR/outlayr-verify/<feature>/` and prints both paths.
3. On a divergence, agent-device prints the screen and ranked selector suggestions. Fix the app or the entry, not the wait.
4. Look at the screenshot before you claim anything. On Android, check that the last button or row sits above the navigation bar. Then attach it to the PR with `gh pr edit <n> --attach <png>`.

## Android: three-button navigation

Many Android phones keep the back, home and recents buttons, and that bar is about twice as tall as the gesture pill. The app is edge-to-edge, so anything that skips the bottom inset lands behind those buttons and taps hit the system instead.

- `verify.ts` switches the session's Android device to three-button navigation before every replay, through `simlock adb`. It fails when the session's emulator is on another Simlock worker; lease one on this machine.
- Any change to a sheet, a footer, a pinned button or the end of a list is replayed on Android as well as iOS, on a Small Phone when the content is tall.
- A sheet pads by the inset from `useSheetInsets`; a full-screen list pads its content by `insets.bottom` plus its own margin, never a fixed number.
- A keypad above a pinned button passes `fill` to `AmountNumpad` inside a ScrollView that fills the room, so Android shrinks the keys instead of scrolling rows away.

Never close the app with `agent-device close`: it ends the lease.
