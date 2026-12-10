# Outlayr auth.md

Outlayr is an expense tracker. Its MCP server lets an AI assistant read or update a person's Personal ledger after they sign in and approve the requested permissions. Every token belongs to a person who approved it in a browser. There is no agent-only sign-up.

## Endpoints

- MCP server (Streamable HTTP): {origin}/mcp
- Protected resource metadata (RFC 9728): {origin}/.well-known/oauth-protected-resource/mcp
- Authorization server metadata (RFC 8414): {origin}/.well-known/oauth-authorization-server
- Issuer: {origin}

A request without a token gets `401` with `WWW-Authenticate: Bearer resource_metadata="..."`, so an MCP client can start from the server URL alone. Take endpoint URLs from the metadata rather than from this page.

## 1. Register a client

Dynamic Client Registration (RFC 7591) at the `registration_endpoint`, today `{origin}/mcp/oauth/register`. It needs no credentials:

```http
POST /mcp/oauth/register
Content-Type: application/json

{"client_name": "My assistant", "redirect_uris": ["http://127.0.0.1:8976/callback"], "token_endpoint_auth_method": "none"}
```

The response carries your `client_id`. Clients are public and prove possession with PKCE.

## 2. Sign the person in

Authorization code flow with PKCE, `S256` only:

1. Open the `authorization_endpoint` in the person's browser with `response_type=code`, `client_id`, `redirect_uri`, `state`, `code_challenge`, `code_challenge_method=S256` and optionally `scope`.
2. They land on https://app.tryoutlayr.com/connect and sign in with the account they use in the Outlayr app: Apple, Google, or email and password.
3. Outlayr shows a consent screen with your `client_name`, marked unverified, and your redirect host on every authorization. Nothing is issued until they approve.
4. Exchange the `code` at the `token_endpoint` with `grant_type=authorization_code`, `client_id`, `redirect_uri` and `code_verifier`.

Request the scopes the assistant needs. The consent screen shows each requested permission.

- `ledger:read` reads the account email and the synced ledger, including categories and budget status.
- `ledger:write` adds expenses and income.
- `ledger:manage` creates and updates categories, budgets, goals, and merchant rules.
- `ledger:edit` changes or deletes entries, adds transfers, and creates, renames or archives accounts.
- `ledger:goals:read` reads savings goals and debt payoff plans.

With no `scope`, the request asks for all five. Budget writes also require `ledger:read`. Goal writes require both read scopes. A connection keeps the scopes it was approved with, including across refreshes. To add a scope, sign in again and approve the new request.

Access tokens last 1 hour. The token response also has a refresh token that lasts 30 days and rotates on every use. Send it with `grant_type=refresh_token`. A token can be revoked at the `revocation_endpoint` (RFC 7009).

### Agents that cannot open a browser

An agent that can only make HTTP requests can use the device flow (RFC 8628) with the public `client_id` `mcp-agent`:

1. `GET {origin}/mcp` returns step-by-step instructions.
2. `POST {origin}/mcp/oauth/device` returns a `user_code` and a `verification_uri_complete` link. Show both to the person.
3. They open the link, check that the code matches the one your agent shows, and approve.
4. Poll the `token_endpoint` with `grant_type=urn:ietf:params:oauth:grant-type:device_code` and your `device_code`.

Device tokens last 1 hour and have no refresh token.

## 3. Call the tools

Send `Authorization: Bearer <access_token>` with every request to `{origin}/mcp`. `tools/list` is the source of truth. Today it returns:

- `recent_transactions`: the person's latest entries, newest first, 20 by default and 50 at most, each with the ID and version an update or delete takes.
- `search_transactions`: entries matching text, category and its subcategories, account, kind, tag, dates or amounts. Each entry includes its tags. Follow `nextCursor` until it is null.
- `export_csv`: the entries between two inclusive dates as the same CSV the app exports, newest first, up to 2000 rows.
- `spending_summary`: what they spent and earned in one budgeting month, in their main currency, by category.
- `spending_trend`: spending and income for each of the last months, oldest first, in their main currency.
- `net_worth_history`: net worth at the end of each of the last months, and today for the current one, with what they owned and owed.
- `account_balances`: each account's balance in its own currency and in their main currency, with the version `update_account` takes.
- `create_account` and `update_account`: create asset or liability accounts with an opening balance, rename them, or archive and restore them.
- `log_transfer`: move money between two accounts, in one currency or across currencies with an explicit arriving amount.
- `budget_status`: the overall and category budgets for the current period, with IDs, versions, spending and amounts remaining.
- `list_categories`: categories with stable IDs, kind, parents and versions.
- `create_category` and `update_category`: create, rename or move categories. Set a color with `color` (#RRGGBB), or choose an `icon` or `emoji`. Pass null to clear an artwork field.
- `create_budget` and `update_budget`: create budgets or change their amount, currency, period, start date or rollover.
- `list_goals`: savings and payoff targets, linked accounts and current progress.
- `create_goal` and `update_goal`: create a savings goal or payoff plan, or change its name, target or deadline.
- `search_merchants`: find descriptions in synced entry history. Management access also shows matching personal rules. Follow `nextCursor` until it is null.
- `set_merchant_rule`: remember the name and default category to use when `log_entry` receives a matching description. An explicit entry category takes precedence for filing. A matching rule can still replace the note with the merchant display name. Set `icon` or an `imageKey` for a photo already uploaded and confirmed in your Outlayr account. Omit either field to keep it or pass null to clear it.
- `list_merchant_rules` and `remove_merchant_rule`: view or remove personal rules by ID, without changing past entries. Listing needs `ledger:read` and `ledger:manage`; removing needs `ledger:manage`.
- `whoami`: the email address of the account the connection belongs to, for labeling the connection.
- `upcoming_charges`: subscriptions and other recurring entries with their next charge, plus the monthly cost.
- `list_tags`: the person's tags, each with its ID and how many live entries carry it.
- `log_entry`: adds one expense or income, optionally repeating (`repeat` with `every`, `interval` and `until`) and tagged with up to 10 `tags`.
- `update_entry`: changes an entry's amount, currency, kind, note, category, account or date, and returns its new version.
- `delete_entry`: deletes an entry and the rows that go with it, such as a linked transfer or an installment purchase.

Reuse an idempotency key when retrying a create. Send the version from the latest read as `expectedVersion` when updating.

Reading is free on every plan. Tools that add, change, or delete need Outlayr Pro, except `remove_merchant_rule`, so people keep control of their rules after Pro ends. On the free plan those tools return an error saying so, with where to upgrade. The read tools see what the person's devices last synced.

## 4. Subscribe to webhooks

The same access token can send the person's ledger events to an outbound webhook, such as a Zapier catch hook. Subscribing needs `ledger:read` and Outlayr Pro:

```http
POST {origin}/hooks/subscriptions
Authorization: Bearer <access_token>
Content-Type: application/json

{"url": "https://hooks.zapier.com/hooks/catch/1/abc", "secret": "a long random string"}

HTTP/1.1 201 Created
{"id": "<endpoint_id>"}
```

`url` must be an https URL. `secret` is 32 to 128 characters and signs each delivery; Outlayr never returns it again. The event payload is documented in the Outlayr app under Settings > Webhooks. A subscription made with a connection ends when that connection is disconnected. Subscribing the same URL again returns the existing subscription and its `id`, and replaces its secret.

```http
DELETE {origin}/hooks/subscriptions/<endpoint_id>
Authorization: Bearer <access_token>
```

Unsubscribing needs `ledger:read` but not Pro. It answers `204` even when the ID is unknown or belongs to someone else, so a retry is safe. A token without `ledger:read` is refused. Errors are `{"error": "<code>", "message": "<sentence>"}`.

## Not supported

- auth.md agent registration (`identity_endpoint`, ID-JAG, `service_auth`, anonymous). The `agent_auth` block in the authorization server metadata only points back to this page.
- Client credentials and API keys.

## Without signing in

Product facts need no account: https://tryoutlayr.com/llms.txt, or the public MCP server at https://tryoutlayr.com/mcp.

Questions: support@tryoutlayr.com
