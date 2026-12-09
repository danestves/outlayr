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
| A user account is taken over with a reused password | Medium | High | Apple and Google sign-in carry whatever MFA those accounts have, which Outlayr can't require or check; optional Face ID, Touch ID or fingerprint app lock; email verification required and sessions revoked on password reset. Email and password accounts have no second factor | Accepted, 2026-12-09. No in-app MFA planned |
| A change ships without a second look | Medium | Medium | `main` accepts changes only through a pull request with the CI `Check` job passing; automated AI review on pull requests; no second human reviewer while Daniel is the only developer | Accepted, 2026-12-09 |
| An admin account is taken over | Low | High | The only GitHub account with push access has 2FA; the `production` environment deploys only from `main`; production admin key kept in 1Password; dev box reachable only over Tailscale | Accepted, 2026-12-09 |
| A Convex action is used to reach internal hosts (SSRF) | Low | High | Every action `fetch` goes through the egress proxy, which refuses private and local addresses unless a deployment allows a range with `EGRESS_ALLOW_RANGES` | Accepted, 2026-12-09 |
| Production data is lost | Medium | High | Manual backup and restore steps in `self-hosting.md`; no scheduled off-host copy yet | Schedule an off-host backup by 2027-01-31, then test a restore once a year |
| A laptop with production access is lost or stolen | Low | High | Disk encryption and screen lock on the laptop; secrets behind 1Password | Accepted, 2026-12-09 |
| A flaw no scanner catches is exploited | Medium | High | CodeQL, Dependabot and the manual review below | Run a self-performed application and infrastructure penetration test against the OWASP Web Security Testing Guide by 2027-03-31, then yearly |
| A compromised package or GitHub Action reaches a build with production secrets | Medium | High | Lockfile installs; pnpm accepts only packages published at least 24 hours ago; actions pinned to version tags, not commit SHAs | Pin third-party actions in workflows that use the `production` environment to full commit SHAs by 2027-01-31 |
| An intrusion goes unnoticed | Medium | High | GitHub security log, provider dashboards, and PostHog alerts on backend events; production keeps no Convex log history | Keep production logs off the server for 90 days by 2027-03-31 |
| Malware on a machine with production access | Low | High | Laptop: Gatekeeper, XProtect and automatic macOS security updates. `talos`: unattended security upgrades and a host firewall, Tailscale-only access. No EDR on either | Accepted, 2026-12-09 |

## Security testing

- Automated: lint, plus types and tests for affected packages, and CodeQL on every pull request, secret scanning with push protection on every push, and Dependabot on dependencies. `main` won't take a change until the `Check` job passes.
- Manual, before merging a change that touches sign-in, sessions, bank grants or other provider tokens, account deletion, permissions, or what data leaves the device: Daniel reads the diff for authorization checks, secrets in code or logs, input validation, and data sent to new places.
- The yearly penetration test in the register covers what both miss.

## Threat awareness

- Dependabot, CodeQL and secret scanning alerts reach Daniel through GitHub notifications. High and critical alerts are triaged the same day, and one that is exploitable in Outlayr becomes an incident under `incident-response.md`.
- Release notes and security advisories for Convex, Better Auth, Expo and the provider SDKs are read when upgrading them.
- Notices in the Plaid, Apple, Google and Stripe dashboards are read when they arrive.

## Training

Everyone with production access, today only Daniel, completes this once a year:

- Security awareness: [Google's phishing quiz](https://phishingquiz.withgoogle.com/), plus a review of the incident response plan.
- Secure development: the [OWASP Top 10](https://owasp.org/Top10/) and [CWE Top 25](https://cwe.mitre.org/top25/), with the matching [Snyk Learn](https://learn.snyk.io/catalog/?type=security-education) lessons.

| Person | Awareness | Secure development |
|---|---|---|
| Daniel Esteves | Due 2027-01-31 | Due 2027-01-31 |

## Review

This document and `incident-response.md` are reviewed with each risk assessment, at least yearly.
