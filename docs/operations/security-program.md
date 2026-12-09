# Security program

How Outlayr (danestves LLC) owns, assesses and tracks security risk. Plaid's Compliance Center asks for this; it also applies to every other provider that touches user data.

## Ownership

Daniel Esteves, sole member of danestves LLC, owns the security program. He approves this document, the incident response plan in `incident-response.md`, and every risk decision below. Anyone who later gets access to production or user data reports security matters to him.

## Scope

- The backend: self-hosted Convex at `api.tryoutlayr.com` and its egress proxy (`self-hosting.md`).
- The iOS, Android and web apps, and the marketing site.
- The providers the privacy policy names as receiving user data, and every account that holds credentials for production: Plaid, Stripe, Apple, Google, RevenueCat, PostHog, Anthropic, ElevenLabs, Notion, Expo, Cloudflare, OVHcloud, email delivery and GitHub.
- What can deploy to or read production: the production server, GitHub Actions workflows that use the `production` environment (backend, web app, site and OTA update deploys, and store builds with their signing secrets), Daniel's laptop and the `talos` dev box.

## Risk assessment policy

- A risk assessment runs at least once a year, and again after an incident or before a change in what data Outlayr collects or which provider holds it.
- Each run reviews every row of the register below: is the risk still real, did its likelihood or impact change, is the action done. New risks get a row.
- A risk is rated by likelihood and impact (low, medium, high). High-impact risks need an action with a target date, or the owner's written acceptance of the current controls.
- The run is recorded by updating the register and its date in a commit.

## Risk register

Last assessed: 2026-12-09, by Daniel Esteves.

| Risk | Likelihood | Impact | Current controls | Action |
|---|---|---|---|---|
| Bank access tokens leak from the database | Low | High | Plaid and Stripe bank grants are encrypted at rest with the auth secret (`packages/backend/confect/lib/bankGrant.ts`); account deletion disconnects them with the provider, except a grant it can't decrypt, which it logs and skips | Accepted, 2026-12-09 |
| The auth secret leaks and must be rotated | Low | High | Secret kept in 1Password and the server's environment | Build an operator task that disconnects every bank grant and revokes stored provider tokens, so the secret can be rotated without stranding them, by 2027-03-31 |
| A secret is committed to the repo | Medium | High | GitHub secret scanning and push protection are on; secrets live in 1Password, and deploy secrets in GitHub Actions environment secrets | Accepted, 2026-12-09 |
| A dependency or our code ships a known vulnerability | Medium | Medium | Dependabot alerts; CodeQL default setup (repo settings) scans every pull request and runs weekly | Accepted, 2026-12-09 |
| A user account is taken over with a reused password | Medium | High | Email verification required, sessions revoked on password reset, Apple and Google sign-in | Offer multi-factor authentication in the apps, by 2027-04-30 |
| A change ships without a second look | Medium | Medium | Automated lint and tests in CI; automated AI review on pull requests | Require a pull request and passing checks on `main`, by 2027-01-31 |
| An admin account is taken over | Low | High | Production admin key kept in 1Password; dev box reachable only over Tailscale | Require 2FA on every GitHub account that can push to the repo, and protect the `production` environment, by 2026-12-31 |
| A Convex action is used to reach internal hosts (SSRF) | Low | High | Every action `fetch` goes through the egress proxy, which refuses private and local addresses unless a deployment allows a range with `EGRESS_ALLOW_RANGES` | Accepted, 2026-12-09 |
| Production data is lost | Medium | High | Manual backup and restore steps in `self-hosting.md`; no scheduled off-host copy yet | Schedule an off-host backup by 2027-01-31, then test a restore once a year |
| A laptop with production access is lost or stolen | Low | High | Disk encryption and screen lock on the laptop; secrets behind 1Password | Accepted, 2026-12-09 |

## Review

This document and `incident-response.md` are reviewed with each risk assessment, at least yearly.
