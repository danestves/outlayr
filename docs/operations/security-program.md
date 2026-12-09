# Security program

How Outlayr (danestves LLC) owns, assesses and tracks security risk. Plaid's Compliance Center asks for this; it also applies to every other provider that touches user data.

## Ownership

Daniel Esteves, sole member of danestves LLC, owns the security program. He approves this document, the incident response plan in `incident-response.md`, and every risk decision below. Anyone who later gets access to production or user data reports security matters to him.

## Scope

- The backend: self-hosted Convex at `api.tryoutlayr.com` and its egress proxy (`self-hosting.md`).
- The iOS, Android and web apps, and the marketing site.
- Provider accounts that hold user data or credentials: Plaid, Apple, Google, Stripe, RevenueCat, PostHog, email delivery, GitHub, Cloudflare and the hosting accounts.
- The machines that can deploy or read production: Daniel's laptop and the `talos` dev box.

## Risk assessment policy

- A risk assessment runs at least once a year, and again after an incident or before a change in what data Outlayr collects or which provider holds it.
- Each run reviews every row of the register below: is the risk still real, did its likelihood or impact change, is the action done. New risks get a row.
- A risk is rated by likelihood and impact (low, medium, high). High-impact risks need an action with a date, or a written acceptance by the owner.
- The run is recorded by updating the register and its date in a commit.

## Risk register

Last assessed: 2026-12-09, by Daniel Esteves.

| Risk | Likelihood | Impact | Current controls | Action |
|---|---|---|---|---|
| Bank access tokens leak from the database | Low | High | Plaid grants are encrypted at rest with the auth secret (`packages/backend/confect/lib/bankGrant.ts`); account deletion revokes them with the provider | None |
| A secret is committed to the repo | Medium | High | GitHub secret scanning and push protection are on; secrets live in 1Password | None |
| A dependency ships a known vulnerability | Medium | Medium | Dependabot alerts are on | Add a scheduled CodeQL scan |
| A user account is taken over with a reused password | Medium | High | Email verification required, sessions revoked on password reset, Apple and Google sign-in | Offer multi-factor authentication in the apps |
| A change ships without a second look | Medium | Medium | Automated lint and tests in CI; automated AI review on pull requests | Require a pull request and passing checks on `main` |
| An admin account is taken over | Low | High | Production admin key kept in 1Password; dev box reachable only over Tailscale | Turn on required 2FA for the `tryoutlayr` GitHub org |
| A Convex action is used to reach internal hosts (SSRF) | Low | High | Every action `fetch` goes through the egress proxy, which refuses private and local addresses | None |
| Production data is lost | Low | High | Backup and restore steps in `self-hosting.md` | Test a restore once a year |
| A laptop with production access is lost or stolen | Low | High | Disk encryption and screen lock on the laptop; secrets behind 1Password | None |

## Review

This document and `incident-response.md` are reviewed with each risk assessment, at least yearly.
