# Announcing a policy change

The `policy-notice` skill decides whether a change needs this. A change that needs notice reaches people three ways: the site, a sheet
in the app, and an email to every confirmed account, at most one email a month. The sheet and the email read the same
notice from `POLICY_NOTICES`, so a new notice needs no app release. App versions from before the
sheet show nothing until they update.

1. Edit the document in `apps/site/content/legal/` in en, de, es, fr and pt, including
   the effective date in its `description`, and set the same day in `LEGAL_DAYS` in
   `apps/site/src/lib/site.ts`.
2. Append a notice to `POLICY_NOTICES` in `packages/backend/confect/legal.ts`: the document,
   `effectiveAtMs` as UTC midnight of that day, and the changes in en, de, es, fr and pt, one short
   label each with an optional detail. Pick a UTC day a few days after the send, because the documents promise notice before a change takes effect. The gates only read the clock, so merging early is safe as long as every email is delivered before that midnight. Sends go out in pages, so start the send a day or more ahead. If the send slips to that day or later, move the date first. Pro losing something material, or Outlayr shutting down, still gets the lead time the terms promise: the email goes out first and the notice carries the later date. Once a date has been emailed, new changes need a new date.
3. Merge, then run **Deploy the backend** for `production`. Merging also deploys the site, which shows the new
   text right away, and new signups agree to it. For a material terms change, merge the `POLICY_NOTICES` entry first and hold the document edits in a second PR merged on the effective day. Once it is live, the app shows the
   sheet on its next launch to anyone who installed before that day, until they tap Got it.
4. With Daniel's go-ahead, email the account holders. Production is self-hosted, and `--prod` targets an empty cloud project. Get the admin key from Daniel as a file, so it stays out of shell history, then run this from a scratch directory whose `package.json` lists `convex`, because `packages/backend` picks up the local `.env.local`:

   ```sh
   CONVEX_SELF_HOSTED_URL=https://api.tryoutlayr.com CONVEX_SELF_HOSTED_ADMIN_KEY="$(cat <key file>)" \
     <repo>/packages/backend/node_modules/.bin/convex run mailDelivery:notifyPolicy '{}'
   ```

   It sends the notices with the latest `effectiveAtMs`: when both documents change that day, each
   account gets one email covering both. The app merges everything someone hasn't seen into one sheet. It queues 50 at a time and schedules the next page itself; the counts it prints are emails queued from the
   first page, not delivered. A failed send gives its notice back once its four tries end, and a rerun
   queues only what an account has not been given, so it retries the failures. Wait until the last run's final `notifyPolicy` page has finished in the Convex logs before you rerun; the rerun also refuses to start while that run's emails are still sending, so run it again once it stops refusing. Follow the rest in the Convex logs
   (`[mail] not sent`), and before the effective midnight, rerun until a run queues nothing new, and confirm that run finished paging and nothing is still sending.

   To resend an older batch once a newer one is on `main`, pass its date: `'{"effectiveAtMs": 1795824000000}'`. A `cloudflare refused the email with 400` usually means the address is on the Email Sending suppression list (Cloudflare dashboard, or `GET /accounts/<id>/email/sending/suppressions`). A soft bounce expires after 24 hours, and a hard bounce after 7 days or never.
