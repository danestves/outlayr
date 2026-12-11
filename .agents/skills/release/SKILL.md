---
name: release
description: Release what main has merged since the last release on a channel, choosing an OTA update (xprem, from GitHub Actions), a new store build (rnd on GitHub Actions, then TestFlight or Google Play), or a backend-only deploy.
argument-hint: preview|production [ios|android|both]
arguments: [channel, platform]
disable-model-invocation: true
---

# Release main to `$channel`

Running `/release preview` or `/release production`, with `ios`, `android` or `both` after it, is the go-ahead. Decide, dispatch, wait, verify, and report without asking again. The only exceptions are the stops this file names.

If the channel above isn't exactly `preview` or `production`, ask which one and stop. The build profile, update channel, and GitHub environment share that name, so one word selects all three, including the Convex deployment that receives the functions.

The platform is `$platform`. Empty means `ios`, and `both` ships both platforms from one run of the skill. If it's none of `ios`, `android` or `both`, ask which one and stop. The runtime fingerprint is per platform, so each platform still gets its own verdict. Both stores have production users, so a change both platforms show needs both.

## 1. Check out main

The fingerprint hashes the local checkout, and every workflow runs `main` on GitHub, so it has to be a clean `origin/main`:

```sh
git status --porcelain            # must be empty; never stash other work to get there, stop and ask
git switch --detach origin/main && vp i
```

## 2. Decide

```sh
.agents/skills/release/decide.sh $channel <ios|android>
```

For `both`, run it once per platform and read both verdicts before dispatching anything.

The script is read-only. It prints:

- the newest finished store build on the channel
- the last OTA on that build's runtime
- every commit merged since the later of the two
- the app and backend files those commits touched
- the fingerprint check against the build
- for a build, its version and the commits that set it
- a verdict, with the exact command to run

| Verdict | Action |
| --- | --- |
| `NOTHING TO SHIP` | Report and stop. If the fingerprint differs, say that the next app change will need a build. |
| `BACKEND ONLY` | Dispatch `deploy-backend.yml`. The app bundle doesn't import `packages/backend`, so there's nothing to publish. |
| `OTA` | Write the notes (step 3), then dispatch `update.yml` with the build's version it prints. |
| `BUILD` | Dispatch `eas-build.yml` with the command it prints, which carries the version, then ship the binary (step 4). The printed fingerprint diff names the native source that forced it. |
| `FIRST BUILD` | **Stop and ask.** No GitHub store build exists on this channel, so this binary would move testers onto a different backend, and every earlier EAS build stops receiving OTAs from this one on. Run `gh variable get EXPO_PUBLIC_CONVEX_URL --env $channel` and name the backend the binary would call. Check the setup below. |

Before dispatching, read the commit list against the verdict. The file classification is a heuristic, but the fingerprint check is not. On Android it relies on a patched `@expo/fingerprint` that sees the Expo modules; `decide.sh` exits if the fingerprint lists none, and that is a stop to report, never one to work around. If a commit contradicts the verdict, for example a user-visible change that the path rules missed, stop and explain instead of dispatching.

With `both`, combine the two verdicts. `NOTHING TO SHIP` skips only its own platform. Two `OTA` verdicts ship in one `update.yml` run, carrying both versions, so the backend deploys once. A `BACKEND ONLY` beside an `OTA` or a `BUILD` skips the `deploy-backend.yml` dispatch, since the other run deploys the backend. Two `BACKEND ONLY` verdicts need one dispatch. Builds stay one run per platform, and GitHub queues their backend deploys. If the platforms need different notes, dispatch one run per platform and the second waits for the first.

### Version

Both platforms and both channels share one version line, so a version names the same changes in either store. The run names carry each build's version; runs without one shipped 1.0.0. `decide.sh` picks the build's version in this order:

1. While this platform's newest version isn't live, the build keeps it. On iOS that's until App Store Connect approves it (TestFlight, in review, or pulled from review all keep it). On Android it's until a build of it is on the production track; the internal track keeps it.
2. Once it's live, the build takes the newest version on any store build if this platform hasn't built it yet and adds no app change of its own since. That's Android catching up to an iOS 1.2.4.
3. Otherwise it bumps from that newest version, by the conventional commits that touched this platform's app since its own build of it: `feat!` or `fix!` is major, `feat` is minor, anything else is patch. `refactor!` and `chore!` break code, not the app, so they don't count.

Step 1 asks `asc` and `play.ts status`, so a build verdict needs both logged in. If either fails, `decide.sh` exits rather than guess.

A platform can skip numbers, for example Android going from 1.2.3 to 1.2.5. Neither store cares. A major is a **stop and ask**: name the commits that made it, because the app may not have changed enough to deserve one.

Before dispatching any verdict that ships something, run the `policy-notice` skill on the commits it lists and report its verdict. If an email is due, say so: this skill's go-ahead doesn't cover sending it.

Before an `OTA` or `BUILD`, run `node --import tsx scripts/licenses.ts --check` from `apps/native`. If it reports the open source licenses list as stale, **stop and ask**: a dependency change shipped without regenerating it, and the fix is a PR, not an edit on detached main.

## 3. Message

The in-app What's new sheet shows the notes for the app's language verbatim, split on `\n`. Write them to an `ota/` folder as `en.txt`, `de.txt`, `es.txt`, `es-ES.txt`, `fr.txt`, `pt.txt` and `pt-PT.txt`, each for its market like the store notes below. Builds older than the per-language notes show `en.txt`.

- One line per change a user would notice, written in their words: "Typing in the transaction form no longer stutters".
- No bullet marks, semicolons, or em dashes.
- Leave out chores, tests, refactors, backend-only work, and changes only the other platform shows.

Collect them into one JSON object and check it before dispatching. The publish refuses a set missing any app language, but only after the backend has deployed:

```sh
notes=$(jq -n --rawfile en ota/en.txt --rawfile de ota/de.txt --rawfile es ota/es.txt --rawfile es-ES ota/es-ES.txt \
  --rawfile fr ota/fr.txt --rawfile pt ota/pt.txt --rawfile pt-PT ota/pt-PT.txt '$ARGS.named')
UPDATE_NOTES="$notes" npx expo config --type public >/dev/null
```

Store notes cover the same changes in every app language, as plain text with a little personality. Write them to a `notes/` folder as `en.txt`, `de.txt`, `es.txt`, `es-ES.txt`, `fr.txt`, `pt.txt` and `pt-PT.txt`. Each is written for its market, not translated word for word: `es-ES` says "ticket" and "importe", `pt-PT` says "talão" and "registo", matching the app.

- One short line on what the release is about, a blank line, then one `•` line per change.
- Lead with what the person gets, or the question they'd ask: "Owe the plumber for today's job? Log it and pick when you'll pay".
- No emoji, semicolons, or em dashes.
- Play: a production Android build, at most 500 characters each. `play.ts notes` replaces them while the release is in review.
- App Store: the version's What's New, for every locale the listing has, set before that version goes to review. Apple refuses it on a first version. The App Store version has to carry the build's version: create it with `asc versions create` when a build starts a new one, then push its listing text (see [Store listings](#store-listings)) before setting What's New.

  ```sh
  for pair in en-US:en en-GB:en en-AU:en de-DE:de es-MX:es es-ES:es-ES fr-FR:fr pt-BR:pt pt-PT:pt-PT; do
    asc apps info edit --app 6801652978 --version <version> --platform IOS --locale "${pair%%:*}" --whats-new "$(cat "notes/${pair#*:}.txt")"
  done
  ```

An iOS build also gets TestFlight's What to Test, in `notes/testflight.txt`. It's for testers, so it's English and plain, with fixes worth rechecking and none of the store notes' personality. TestFlight shows plain text, so line breaks and `•` are the only formatting:

- Group changes by app area. Each group is its name on a line ("Transfers", "Budgets"), then one `•` line per thing to try, saying where to go and what to check: "• Settings > Accounts: give a bank its own transfer fee, then log a transfer from it".
- A blank line between groups. Keep each step to one sentence.
- No semicolons or em dashes. At most 4,000 characters.

```text
Transfers
• Log a transfer between two banks that both take a fee, and give each bank its own fee
• Delete one fee and check the other stays

Budgets
• Go over a budget: the day sentence names the category
```

## 4. Dispatch and wait

From `apps/native`, run the command the verdict printed (with `$notes` from step 3 for an OTA) in a background shell. Every verdict dispatches a GitHub run, which `gh workflow run` prints the URL of; watch it to the end:

```sh
gh workflow run update.yml --ref main -f channel=$channel -f ios_version=1.2.4 -f notes="$notes"
gh run watch <run id> --exit-status
```

When both platforms got `OTA`, add `-f android_version=1.2.5` to that one run. Never pass the version of a platform whose verdict isn't `OTA`. If one platform's publish fails, `gh run rerun <run id> --failed` retries just that platform without another backend deploy. Do that before the next release, since `decide.sh` only counts a run whose every job succeeded.

A `BUILD` dispatches `.github/workflows/eas-build.yml` on `main`, which deploys Convex and then builds. The command names the ref because the checkout is detached; `rnd build` would dispatch the local branch name, `HEAD`, and GitHub rejects it. Watch the run like an OTA, then ship it:

```sh
gh run download <run id> -n application-archive -D build   # the .ipa or .aab
rnd() { npx -y -p @react-native-feel/deploy@0.3.0 rnd "$@"; }
# iOS only: upload to App Store Connect and add it to TestFlight's Internal group with its What to Test.
# The submit profile carries only App Store Connect details, so it serves both channels.
rnd submit -p ios --profile production --path build/<name>.ipa --groups Internal --what-to-test "$(cat notes/testflight.txt)"
```

rnd can't submit to Play, so Android uploads with `play.ts`. Preview lands on the internal track, rolled out to testers. Production goes to Google's review and then to every user:

```sh
node ../../.agents/skills/release/play.ts upload build/<name>.aab preview
node ../../.agents/skills/release/play.ts upload build/<name>.aab production notes
node ../../.agents/skills/release/play.ts notes notes   # replace them later
```

Rough durations: backend about 3 minutes, OTA about 5, a store build about 35 including the backend. If a run fails, read `gh run view <runId> --log-failed`, and on iOS the `xcode-logs` artifact. Report the failing step and don't retry blindly.

## 5. Verify and report

- **OTA**: the Publish step logs the new update's id per platform. Ask xprem what the build gets. `<build runtime>` is the full `hash` in the build run's `fingerprint` artifact, whose first 8 characters `decide.sh` printed:

  ```sh
  curl -s https://ota.hephaestus.sh/manifest -H 'expo-protocol-version: 1' -H 'expo-app-id: f076a9e9-ec12-464d-85eb-772c4d0efce5' \
    -H "expo-channel-name: $channel" -H "expo-platform: <ios|android>" -H "expo-runtime-version: <build runtime>" | grep -o '"id":"[^"]*"' | head -1
  ```

  It must print that platform's id. Anything else means the update landed on a runtime no build has and reached nobody.
- **Build**: the run's `fingerprint` artifact holds the runtime OTAs target from now on; `decide.sh` reads it. On iOS, `rnd submit:status -p ios` lists the new TestFlight build. On Android, `play.ts status` lists the new versionCode on its track.
- **Backend**: a `SUCCESS` run is the check.

Report the verdict, the commits it shipped, the run id, the version, the update group or build number, and the runtime.

## Build setup

Before a `FIRST BUILD`, confirm each of these exists and name any that don't:

- rnd is logged in on this machine: `EAS_GITHUB_TOKEN=$(gh auth token) rnd login`, then `rnd whoami`.
- The repository secrets listed at the top of `.github/workflows/eas-build.yml`: `gh secret list`. `rnd credentials` reports which signing ones the repo holds.
- `asc auth status` shows an App Store Connect key, for iOS submits.
- `~/.config/outlayr/play-publisher.json` holds the play-publisher service account key, for Android uploads; `play.ts status` proves it works. Play Console grants it production releases.
- The `production` and `preview` GitHub environments: `gh variable list --env $channel` and `gh secret list --env $channel`. The Convex deploy key is an environment secret; everything the app reads is a variable.
- `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` among those variables, for Android. The workflow checks it before it deploys.

## Traps

- Never run `eoas publish` from the laptop. Only the workflow sets `EAS_BUILD_PROFILE` and exports the GitHub environment, so a local publish lands under a runtime no binary has, or bundles the wrong backend URL.
- The web app deploys itself when a PR merges, Convex doesn't. A merged web change that calls a new Convex function fails until the backend is deployed, so dispatch `deploy-backend.yml` for production right after merging it, without waiting for an app release.
- Never deploy Convex from the laptop. The workflows take the target from the GitHub environment, and a local `.env.local` doesn't.
- Compare against the last build, never the last OTA. An OTA inherits its build's runtime.
- An OTA replaces the app's `Constants.expoConfig`, version included, so `update.yml` needs its build's version. Without it, Settings and the review prompt see whatever `app.config.ts` falls back to.
- An OTA reaches only builds with the same runtime. Devices on older builds keep their JS.
- The file lists skip what only the other platform builds from: `.android.` siblings on iOS, `app-intents/` and `targets/` on Android. The fingerprint doesn't, so an App Intents change can make Android's fingerprint differ with nothing to ship.
- The runtime can change with no native edit: `apps/native/package.json` scripts are hashed, and adding any workspace package can re-hash pnpm peer directories. The fingerprint catches both, the file list doesn't.
- `app.config.ts` reads environment variables, so they're part of the fingerprint. `decide.sh` loads the channel's GitHub variables and skips the local `.env`, which holds development values.

## Store listings

The listing text lives in `apps/native/store`: `app-info/` and `version/<version>/` for the App Store (`asc metadata`'s layout), `play/<language>.json` for Play. `play.ts listing <images dir>` pushes every Play language in one edit, and replaces the screenshots and feature graphic of each language that has a folder under `<images dir>`. A `<language>/tablet/` folder fills both the 7-inch and 10-inch tablet slots.

The App Store description and keywords only change with a new version, so push them to every new version before it goes to review, and push again if a push fails partway. Without that step the live listing stays on whatever the last manual push sent. What's New and promotional text are left out: the notes set What's New, and promotional text is edited on the live version, so a repo snapshot would overwrite it. Stage the files and read the dry run first:

```sh
dir=$(mktemp -d) && (
  set -e
  mkdir -p "$dir/version/<version>"
  cp -r apps/native/store/app-info "$dir/"
  for file in apps/native/store/version/1.0.0/*.json; do
    jq 'del(.whatsNew, .promotionalText)' "$file" > "$dir/version/<version>/$(basename "$file")"
  done
  asc metadata push --app 6801652978 --version <version> --platform IOS --dir "$dir" --dry-run --output table
)
```

Push only after that command succeeded and its plan lists just descriptions, keywords, and any subtitle a commit changed since the last version:

```sh
asc metadata push --app 6801652978 --version <version> --platform IOS --dir "$dir"
```

Promotional text can change on a live version at any time with `asc apps info edit --promotional-text`.
