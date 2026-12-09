# Incident response

What to do when user data, credentials or production may be compromised. Daniel Esteves owns this plan and runs every incident (`security-program.md`).

## What counts

- Someone who shouldn't have it may have read or changed user data, bank grants, or a secret.
- A secret leaked: in a commit, a log, a screenshot, a message.
- Production is down or misbehaving in a way that could be an attack.
- A vulnerability report arrives through GitHub private reporting (`SECURITY.md`) or a provider.

When unsure, treat it as an incident. Closing a false alarm costs little.

## Severity

| Level | Means | Start within |
|---|---|---|
| High | User data or bank grants exposed, or an attacker has access now | Immediately |
| Medium | A secret leaked or a vulnerability is exploitable, with no sign of use | Same day |
| Low | A weakness with no clear path to data | Within a week |

## Steps

1. **Record.** Open a private note with the time, what was seen and where. Keep adding to it as you go; it becomes the review.
2. **Contain.** Revoke sessions, provider tokens and deploy keys that may be compromised, and rotate any exposed secret. The auth secret is the exception: it seals every bank grant and stored Apple, Google and Notion token, nothing re-seals them, and no tool yet disconnects every user's grants at once (open item in `security-program.md`). Rotating it would leave those connections live at the providers with no way to close them, and signs everyone out. If it leaks, pause new bank links and let any in progress finish, revoke the grants and tokens with their providers, confirm that finished, and only then rotate. Take a service offline if it is leaking data.
3. **Assess.** Work out which users, which data and which time window, from live Convex logs (no history is kept yet, see `security-program.md`), provider dashboards, the GitHub security log and GitHub Actions run history.
4. **Notify.**
   - Plaid, when bank data or Plaid credentials may be involved, as soon as possible and within the window the Plaid agreement sets.
   - Other providers whose credentials or data are involved, per their terms.
   - Affected users, and regulators where the law requires it (GDPR: the supervisory authority within 72 hours of becoming aware of a personal data breach). Email the affected accounts directly with what happened, what data, and what they should do; there is no built-in breach mailer, so send it through the email provider. The `policy-notice` skill only decides whether a policy update is also needed.
5. **Fix.** Close the cause, ship the fix, and confirm the attack path no longer works.
6. **Review.** Within two weeks, write what happened, why, and what changes. Add new risks to the register in `security-program.md`.

## Contacts

- Vulnerability reports: GitHub private vulnerability reporting on the repo.
- Plaid: the Support page in the Plaid dashboard.

## Review

Reviewed with each risk assessment, at least yearly, and after every incident.
