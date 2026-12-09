# Effect services

How Effect code is written in Outlayr. `apps/native/src/data/local-database.ts` is the reference service; `src/contexts/local-data-context.ts` is the atom that puts it in front of React.

## Module shape

One module per service: schemas and errors, the tag (`Context.Service` class with its interface inline, typed as `LocalDatabase["Service"]`), `make` (an `Effect.gen` returning `LocalDatabase.of({ ... })`), then `layer`. Import by subpath: the reactivity root also pulls in the HTTP and RPC atoms, and Metro ships all of it.

## Dependencies come from the environment

`make` yields what it needs and takes no parameters. A dependency with one production value and test doubles is a `Context.Reference` whose `defaultValue` is the production value, so a test provides `Layer.succeed(OpenConnection, fake)`.

Every registry test imports `src/lib/runtime.ts`, so nothing it imports may load a module vitest cannot load: `expo-widgets`, `expo-core-spotlight`, Skia through `lib/photo-storage`, or `expo-notifications`, which warns at import and throws under the Android project. Such a dependency is a `Context.Service` tag with no default, read inside the operation so it shows in its requirements.

## Platform seams

- `WatchAppState` in `src/lib/app-events.ts` is the one reference for foreground and background changes; nothing declares a second one.
- `src/lib/cloud-runtime.ts` keeps its own synchronous secure-storage cache because better-auth's storage adapter is a synchronous contract.
- `Reminders` operations are sequential on purpose: the iOS queue races overlapping calls.
- `SystemSurfaces` members log their own failure through `warnAndContinue`, so `SystemSync` only ever sees a defect. A step handed to `DailyReminderSync` or `DueReminderSync` still goes through `Effect.catchDefect`, since one synchronous throw in a generator would otherwise end the loop.
- A fire-and-forget send keeps its lane in a module-level `Semaphore.makeUnsafe(1)` (`sendEnrichmentQueue`).

## Errors

- A `Schema.TaggedError` class with structured attributes (`stage: "migrate"`) and the original error in `cause: Schema.Defect()`.
- `message` is built from the attributes, never from `cause`, so it reads the same for every failure of that kind. A screen that shows the underlying detail reads `cause` at the bridge, as `localDataState` does.
- Attributes and log annotations stay bounded: a category, an id, a key, a count. Raw payloads, URLs with credentials, tokens and arbitrary defect text live only in `cause`.
- **Translation.** Construct the error where the failure happens, and map it to another only at a boundary. A boundary passes through errors already in the target channel and wraps only unknown or lower-level failures. Don't wrap a whole pipeline in one generic error.
- **Discriminators.** Don't say one thing twice, as a specific tag and a single-value `stage` literal. Split classes when the distinction drives control flow or user copy; a field that only helps diagnosis stays a field. A message that reaches the UI or a log a person reads is behavior, so a refactor keeps it.
- **Validation** that drives copy or control flow is its own tagged error carrying the code (`CategoryValidationError.code`); the screen maps the code to copy, never the message text.
- **Mappers.** No helper that only does `(...args) => new SomeError({ ...args })`. Keep one when it normalizes, passes a domain error through, or adds context; one that belongs to the error is a static factory on its class.
- Predicates are exported directly, `export const isFoo = Schema.is(Foo)`.
- `Effect.catch` handles the whole channel; `catchIf` is for structural checks such as a platform error code.

## Data modules

`apps/native/src/data/*-core.ts` run in vitest on better-sqlite3, so they take no service and import neither `src/state/` nor `src/lib/runtime.ts`.

- `db` stays a parameter because `LocalDatabase` reopens the connection on reset and retry.
- One error per module, `<Module>Error`, with `operation: Schema.Literals([...])` (left out when the module has one) and `cause: Schema.Defect()`. A synchronous read inside an operation goes through `Effect.try` with the same error, since a bare throw in a generator is a defect.
- A callback that runs inside a transaction is `(id: string) => Effect.Effect<void, E>`, so the caller's writes join it and its error passes through unchanged.
- Bookkeeping that must not fail a save (the logo candidate after `create`) is caught with `Effect.catchTags` where it is called.
- Synchronous reads, query builders handed to `useLiveQuery`, and pure helpers stay plain.
- A component runs a write through a command; an entry from the form, voice or a receipt scan is saved by `commitEntry` in `state/entry-commit.ts`.
- **A flow is a module-level `Effect.fn`, never a generator inside a component or hook.** The compiler cannot lower `yield` and skips the whole component, and it rejects a ref-reading function passed to a call during render. A hook hands its flows a `ports` object (its refs, setters and `start`).
- Tests run the effect with `Effect.runPromise` and read a failure with `Effect.flip`.

## Runtime boundaries

- **One runtime, one registry.** `appRuntime = Atom.runtime(layer)` in `src/lib/runtime.ts` and `appAtomRegistry` in `src/state/atom-registry.ts`, provided once at the top of `src/app/_layout.tsx`. A new service merges its layer into `appRuntime`'s; nothing else makes a runtime or a registry.
- `appRuntime` is `Atom.keepAlive`: a runtime atom is disposed like any other once nothing reads it, and a `ManagedRuntime` would build a second copy of every service.
- **Effects run only at edges**: an atom, a command, a Convex handler, a test. Never `Effect.runPromise` inside a service or inside another effect.
- **Retryable work does not run while a layer builds.** The registry keeps a failed layer build, so refreshing an atom would not rebuild it. `LocalDatabase` opens the file in `open()`, which the atom calls, so a refresh re-runs every step on a fresh connection.
- **Fast Refresh.** `_layout.tsx` is not a refresh boundary (it exports `unstable_settings`), so an edit to the runtime or registry modules, or a service they import, reloads the bundle instead of running them twice. Keep them imported from `_layout.tsx`.

## Atoms are the React bridge

- A component derives its state from the `AsyncResult` in render: `Initial` or `waiting` is loading, `Success` is the value, `Failure` is `Cause.squash(result.cause)`. Retry is `registry.refresh(atom)`.
- An atom compares by `Object.is`. A derived value rebuilt on every upstream change keeps its readers still with `Atom.withEquality`. `display-settings-context.ts` reads SQLite this way: `get.addFinalizer(subscribeToTableChanges(...))` calls `get.refreshSelf()`, and `sameRows` keeps the rows when nothing changed.
- Every atom has `Atom.withLabel("<area>:<name>")`, set last in its `pipe`. A family shares one label.
- `Service.use(...)` trips `rules-of-hooks` outside a component. Write `LocalDatabase.pipe(Effect.flatMap((local) => local.open()))`.
- A timer or async continuation that outlives its render reads its arguments through `useLatest`. `useEffectEvent` is no substitute: lint allows calling one only from effects and other effect events.
- A Reanimated reaction that writes a shared value which a derived value reads lands one frame later, because mappers that run during a mapper pass wait for the next frame. Tests never advance that frame, so a hook whose test pins "swaps at once" keeps its effect (`useChartPath`).

## Commands are the write path

A read is an atom. A write a user or a module starts, and any call that must hand back one answer per call, is a command from `src/state/atom-command.ts`.

- `run` resolves to a settled `AsyncResult`, never a rejection; a throw inside `execute` is a defect in it. Overlapping calls each get their own result, which a `fn` atom in `useAtomSet` promise mode does not give.
- **A component handles a settled failure in the handler.** Pass `SILENT` when that branch is the report, so one failure is not logged twice. Busy state is the component's own `useState` around the `await`, not the atom's `waiting`.
- Code behind a library's promise contract (better-auth's `fetchImpl`) passes `SILENT` and returns `unwrapAtomCommand(result)`, which throws the squashed cause.
- Module code the runtime itself imports (`lib/enrichment-queue.ts`, `lib/logo-backfill.ts`) may only use `createCommand`: `createRuntimeCommand` imports `appRuntime`, which is a cycle there and leaves the command with an undefined runtime.

## Convex, HTTP and the account lifecycle (native)

- Convex calls are Effects failing with `CloudError`, kept in `src/lib/cloud-error.ts` so data cores and tests import it without the Convex client. A consumer maps it to its own tagged error with `Effect.mapError`.
- **Raw `fetch` is `HttpClient`.** `outboundHttp` in `src/lib/http.ts` reads `globalThis.fetch` per request so a test can stub it, with trace headers off because the photo hosts sign the request. A transport reads `HttpClient` in its constructor and returns methods with no requirement, so its consumers and tests stay environment-free.
- **A retry on timeout** is `Effect.timeout` under `Effect.retry({ schedule: Schedule.recurs(n), while: Cause.isTimeoutError })`, so every attempt gets its own window.
- **An AI request a user can dismiss** goes through `timedCaptureCommand`: `Effect.timeoutOption` with a named `Duration` settles `Option.none`, and an `AbortSignal` in the input interrupts the call. The hook keeps one `AbortController` beside its take or ticket counter and aborts it wherever the counter is bumped, so a result the hook would ignore is never awaited.
- **A sequence whose order is the contract** (`runAccountLifecycle`, `recoverDeviceReset`, `resetAllDeviceData`) takes its steps as effects in one generator, so "stop on failure" is a `yield*` and "continue on failure" is a `catchTags` on that step alone.
- A screen that shows a failure's text reads `cause` for a wrapper error (`CloudError`, `ProviderSignInError`), so the copy is still the library's message.

## Long-running services

`apps/native/src/data/sync-engine.ts` is the reference: `run(db)` is one effect that runs until interrupted.

- Each event source is a `Stream.callback` whose `Effect.acquireRelease` subscribes and unsubscribes, so interrupting the fiber undoes every subscription.
- Coalescing is `Stream.buffer({ capacity: 1, strategy: "sliding" })` before `Stream.runForEach(pass)`. `listen` in `src/lib/app-events.ts` filters before buffering: filter after it and a burst of other events can push out the one you wanted.
- Single flight is a `Semaphore.make(1)` taken in `make`, not in `run`, so a run that starts while an interrupted one is still finishing waits for it.
- Order between services is in the code, not in mount order: a step takes another as an effect, reads a `Queue` the other fills, or awaits a `Latch` the other opens.
- A component mounts the run with `useAtomMount`, rendered only while the work should run. Unmounting interrupts the fiber; a step that must finish once started is `Effect.uninterruptible`.
- A run a press starts lives in a `FiberHandle` the service holds, so leaving the screen does not interrupt it and a new run replaces the old one (`lib/csv-import.ts`).
- A value that lives in React reaches a service by mounting `Atom.family(value)` atoms whose effect registers it. The registry removes a node on a scheduled task, so a value that comes back before then keeps its old node and nothing re-runs: treat live mounts as a stack whose newest entry wins, never a mount as an event (`RevenueCat.follow`).
- A fiber forked while the layer builds reads the construction context, which lacks the app's logger. Start loops in `run`.
- Log with `Effect.logWarning`, not `console.warn`. Effect's default logger writes every level with `console.log`, so `appRuntime` swaps in `Logger.withLeveledConsole(Logger.formatSimple)`.

## Overlapping callers

- Calls that must run one at a time take a module-level `Semaphore.makeUnsafe(1)` and `withPermits(1)`; a failed call releases its permit.
- Calls that must share one run keep the in-flight `Deferred` in a module variable, complete it from `Effect.onExit` and clear it there; the body is uninterruptible so a waiter never inherits an interrupt (`drainPendingWrites`).

## Testing a service under vitest

- Swap dependencies through the environment with `Layer.succeed(Dependency, fake)`, not `vi.mock`, and fake only what needs native code.
- To test through an atom, give a fresh registry the test layer, `AtomRegistry.make({ initialValues: [[appRuntime.layer, testLayer]] })`, and await `Effect.runPromiseExit(AtomRegistry.getResult(registry, atom, { suspendOnWaiting: true }))`.
- Assert on what a caller sees, not on which steps were called.
- A fiber reads its logger from the runtime's context, so silence logs by merging `Logger.layer([])` into the test layer; inside `Layer.provide` it only reaches the layer's construction.
- Drive time with `vi.useFakeTimers()` and `await vi.advanceTimersByTimeAsync(ms)`. Registry fibers dispatch on microtasks and Effect's clock sleeps on `setTimeout`. `TestClock` does not wait for promise continuations, and a bare `Effect.runFork` dispatches on `setImmediate`, which fake timers move 1 ms per hop.
- A fake that counts calls counts inside `Effect.suspend`: a service may build an effect once and run it many times.
- Give the test registry a `scheduleTask` built on `setTimeout` so node removal waits for the next timer hop, as it does under React.

## Backend (`packages/backend/confect`)

- **Environment is `Config`, read inside the operation**, one per provider in `lib/config.ts`, every var optional, secrets `Config.Redacted`. Group per provider rather than one `Config.all`, so a bad value for one cannot hide another's. Convex does not enumerate `process.env` and an empty string counts as unset. Never read at module scope: a warm isolate would keep the old value after `npx convex env set`.
- **Outbound HTTP is `HttpClient`.** A test provides `stubHttp` or `silentHttp` from `test.helpers.ts`. `FetchHttpClient`'s `Fetch` reference caches the first `globalThis.fetch` it reads, so `outboundHttp` reads the global per request, which keeps `vi.stubGlobal("fetch")` working for convex-test handlers that cannot take a layer.
- **A library that demands a promise gets `runEdge`.** `httpAction`, Workpool jobs, Better Auth hooks and the MCP gateway callbacks return `runEdge(program)`, which rejects with the original error, so an `APIError` still reaches Better Auth intact. A plain `query` or `mutation` handler uses `runTransactionEdge`: Convex rejects `setTimeout` there and a wall-clock read evicts the query cache. Confect's `HttpRouter` is not used for `convex/http.ts`: its handlers receive Confect services, not the raw `ActionCtx` that Better Auth, the gateway and component queries need.
- **Spec modules are bundled into the client.** Anything a `*.spec.ts` imports must not reach `@confect/server`; put Effect services that read `DatabaseReader` in a module the specs do not import (`lib/syncGuards.ts`).

## The web app

`apps/site` has no runtime, registry or atoms: only edges. An endpoint that must return a `Response` is an `Effect.fn` program run with `Effect.runPromise` at that edge. Browser-only work is run with `Effect.runFork` from the script that starts it. Only a widget that holds state is a Preact island.
