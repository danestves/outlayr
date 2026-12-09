# Storage

The `@outlayr/storage` Convex component knows keys and bytes, not what a file is. A new kind of file needs its own key scheme and caller, not component changes.

## Traps

- **A bucket needs a CORS rule for the web app.** Browsers PUT straight to the signed bucket url, so the bucket must allow `PUT` with a `Content-Type` header from the web origin. Native skips CORS, so a missing rule fails only on web, and only for uploads: `<img>` reads need none.
- **Component file storage is a separate namespace from the app's.** An app `_storage` id means nothing inside the component, so `confirmUpload` takes a `storageId` as a plain string and binds only what the component itself stored. Statements go through a second instance, `statementStorage`, pinned to Convex file storage whatever `STORAGE_PROVIDER` says, because the privacy policy keeps them on our servers. The old `requestUpload` plus `storageId` path stays on app storage for clients that have not updated, and its sweep stays.
- **A component action returns its bytes under a 16 MiB cap.** `MAX_PDF_BYTES` (10 MiB) stays under it. `objects.sweepUnbound` deletes every file in the window that no `objects` row references, so it runs only on `statementStorage`: on `storage` it would take a photo whose tab went offline between upload and confirm.
- **`photoObjects` is legacy only.** Photo rows written before the component still carry app storage ids, so reads and deletes route through them first; nothing writes new ones.
- **Adding a provider touches three places.** A kind in `provider.ts`, a branch in `bucketFor` in `bucket.ts`, and the parsing in `lib/storageSetup.ts`.
