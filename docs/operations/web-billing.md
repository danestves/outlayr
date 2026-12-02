# Web billing

Web Pro is sold through Stripe Checkout with Stripe Managed Payments as merchant of record, and RevenueCat's Stripe integration grants the `pro` and `banking` entitlements. RevenueCat Web Billing cannot do this: it allows one price per currency, and 97 regions pay different USD amounts.

## How a purchase flows

1. The paywall posts the plan to `POST /billing/checkout` on the Convex site. That route takes the country from Cloudflare's `cf-ipcountry`, so a caller cannot choose a price. `billing.createCheckout` is internal for the same reason.
2. Convex finds or creates the Stripe customer by `metadata.app_user_id`, looks the price up by lookup key and returns a Checkout URL.
3. Stripe returns to `/app?checkout=<session>`. `billing.confirmCheckout` checks the session belongs to the caller, posts it to RevenueCat's `POST /v1/receipts` and mirrors the subscriber.
4. Renewals and cancellations reach RevenueCat from Stripe, and Convex through the RevenueCat webhook.

## The catalog

`packages/money/src/pro-catalog.ts` is the only price table. It sells Pro (monthly, yearly) and Pro + Banking (monthly, yearly), in every country it lists. The bank sync add-on (`banking_*`) and lifetime Pro are off sale; their Stripe products and prices stay so current holders keep billing and their entitlements. Each offer is one Stripe product, `outlayr_v2_<offer>`, and each distinct offer, currency and amount is one price on it, lookup key `v2_<offer>_<currency>_<minor units>`, tax inclusive. Every price is one RevenueCat product, attached to the entitlements its tier grants: `pro`, `banking`, or both for Pro + Banking.

The old `outlayr_pro_*` products and their `pro_*` prices are off sale but still bill existing subscribers. They grant both entitlements, so people who bought the old Pro keep linked banks.

RevenueCat keys Stripe products by price id. A purchase on a price it has no product for, including `price_data` at checkout, is recorded but grants nothing. So every price change needs the script, before the table change ships:

```sh
cd packages/backend
STRIPE_SECRET_KEY=... REVENUECAT_V2_SECRET_KEY=... REVENUECAT_PROJECT_ID=proj4796fe85 REVENUECAT_STRIPE_APP_ID=... \
  node scripts/stripe-catalog.ts
```

It is idempotent. A live key (`sk_live_` or a restricted `rk_live_`) also needs `--live`. The Stripe key needs write on Products, Prices and Customer portal. The RevenueCat key needs write on Products and Entitlements, and both entitlements must exist first.

Each row is the App Store price and currency for that country; countries with no App Store storefront keep their Google Play price. US Stripe accounts cannot charge GHS, IQD or JOD, which suits Ghana, Iraq and Jordan: the App Store sells there in USD. Adaptive Pricing does not cover them, so they see USD with no Stripe conversion fee, though their card issuer may charge its own. Managed Payments takes no tax liability for Iraq or Jordan, so any indirect tax there stays with us. It also refuses buyers in its restricted countries, Russia and China among them.

## Environments

| | Sandbox | Live |
|---|---|---|
| Stripe account | `acct_1UZajI6VQIlEIn29` | `acct_1UZaGc5mqHV6IxIj` |
| RevenueCat app, project `proj4796fe85` | `app0bee759e68` | `app66679adc15` |

Stripe test mode does not support Managed Payments; use the sandbox. Sandbox events go to the `Convex | Staging` webhook, not production. Test with a throwaway user and delete the RevenueCat customer afterwards.

Convex needs `STRIPE_SECRET_KEY` and `REVENUECAT_STRIPE_PUBLIC_KEY`, plus the existing `REVENUECAT_SECRET_KEY`. `STRIPE_UPGRADE_PORTAL_CONFIG` is optional, see below.

## Upgrading to Pro + Banking

A Stripe subscriber upgrades from Settings › Plan. `billing.openPortal({ country, flow: "upgrade" })` opens the portal's `subscription_update_confirm` step on the Pro + Banking web price of the market whose Pro price the subscriber pays, in the same period, so browsing from another country never changes it. When several markets share that Pro price, the visitor's own wins, then the US. Stripe charges the prorated difference at once. Only a single-item subscription to a v2 Pro price qualifies, so a bank sync add-on or a legacy plan never moves.

The session uses separate portal configurations, a comma-separated list in `STRIPE_UPGRADE_PORTAL_CONFIG`, so the default one keeps plan switching off and Manage billing never offers other prices. Each has `subscription_update` on with price changes only, `always_invoice` proration and quantity changes off, and lists only `outlayr_v2_pro_banking_*` prices. Stripe allows one price per currency and interval, and at most 20 prices per product, in a configuration. Several markets pay Pro + Banking in USD or EUR at different amounts, so `portalSlot` ranks each price by amount within its currency and cuts each rank into groups of 20 currencies; configuration N holds slot N. The catalog script updates the configurations already in the variable it is given, creates the missing slots, and prints the list to set on Convex, so run it with the current value whenever a Pro + Banking price changes. Without the variable, a matching price, or with a refusal from Stripe, the plain portal opens.

| | Sandbox | Live |
|---|---|---|
| Upgrade portal configurations | not created | `STRIPE_UPGRADE_PORTAL_CONFIG` on production Convex |

## Going live

1. Run the script with the live key and `--live`.
2. In the live Stripe config in RevenueCat, turn on Use Managed Payments, Track new purchases from server notifications with metadata key `app_user_id`, and set the Subscription management URL to the Stripe portal link. Without tracking, a buyer who closes the tab before returning stays locked until Restore.
3. Live events reach Convex through the `Convex | Production (Stripe)` webhook, scoped to the Stripe app. RevenueCat refuses two webhooks with one URL, so it adds `?app=stripe`.
4. Set the two Convex variables on production.
5. In Stripe, set the support email, which is where refund requests escalate, and add the Terms and Privacy links in Checkout settings. A refund request left unanswered for 48 hours can be refunded by Stripe without us.
6. Merge the legal changes after UTC midnight on their effective date and send that day's [policy email](./policy-change.md).

### Pricing v2

1. Run the script with the live key and `--live`. Done on 2026-11-29: 169 new prices and products, `banking` entitlement created.
2. Create the upgrade portal configuration and set `STRIPE_UPGRADE_PORTAL_CONFIG` on production. Done on 2026-11-29.
3. Merge the stack after UTC midnight on the Terms effective date, deploy the backend and the sites, and send that day's policy email. The Terms describe Pro + Banking from that date, so selling it earlier contradicts the Terms in force. If the send slips a day, move the effective dates first.
4. Run `banking:remirrorLinked` with `{"cursor": null}` on production, then set `BANKING_ENTITLEMENT=true`. Until the flag is on, every Pro grants linked banks on the backend; flipping it before the remirror can lock out a legacy subscriber whose mirror predates `banking`. Invite months and `PRO_ACCOUNTS` grants carry no `banking`, so the nightly sweep disconnects their linked banks once the flag is on.
5. Upgrade one real Pro subscription in each currency, USD and CAD, through Settings › Plan, then refund it. Stripe documents one price per product and interval in the portal, but it accepted this configuration with both currencies; if a session is refused, the plain portal opens instead, and each currency needs its own configuration.

## Traps

- Managed Payments forces Adaptive Pricing. A buyer whose location differs from the session currency sees a local price with a 4% conversion fee, and can switch back.
- Prices must set `tax_behavior=inclusive`. The default adds tax on top of the amount shown.
- A Stripe cancellation can take two hours to reach RevenueCat. Re-posting the receipt updates it at once, which `billing.plan` does for Stripe subscribers, so the plan page is current after the portal.
- Customers are found through Stripe's search API, which can lag about a minute behind a new customer.
