# Outlayr for Zapier

Zapier Platform CLI integration for Outlayr. It calls the Outlayr MCP server over JSON-RPC and subscribes to its webhook routes. Nothing here is published to npm; Zapier zips this folder on its own.

## Setup

1. `vp install` at the repo root.
2. Set `CLIENT_ID` with `vp dlx zapier-platform-cli@19.3.0 env:set <version> CLIENT_ID=<id>` (and in a local `.env` for `zapier test`). It comes from registering a public OAuth client at <https://edge.tryoutlayr.com/mcp/oauth/register> with the redirect URI `https://zapier.com/dashboard/auth/oauth/return/App<ID>CLIAPI/`, where `<ID>` is the app ID Zapier assigns. There is no client secret: the client uses PKCE.
3. Login with `vp dlx zapier-platform-cli@19.3.0 login` once, and link an app with `vp dlx zapier-platform-cli@19.3.0 register` or `link`.

## Commands

- `vp run --filter @outlayr/zapier validate` builds `dist/` with `tsc`, then runs `zapier-platform validate --without-style`. The style pass needs Zapier's own app metadata, so it is skipped.
- `vp run --filter @outlayr/zapier push` builds and pushes to the app selected by `.zapierapprc`.
- `vp run --filter @outlayr/zapier check-types` type-checks everything, tests included.

The build must run before either Zapier command: `package.json` exports `dist/index.js`, and the CLI resolves the package that way.
