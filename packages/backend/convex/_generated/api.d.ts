/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as accountDeletion from "../accountDeletion.js";
import type * as analyticsChoices from "../analyticsChoices.js";
import type * as bankGrants from "../bankGrants.js";
import type * as banking from "../banking.js";
import type * as billing from "../billing.js";
import type * as binance from "../binance.js";
import type * as budgetAlerts from "../budgetAlerts.js";
import type * as captureLookup from "../captureLookup.js";
import type * as cotizave from "../cotizave.js";
import type * as crons from "../crons.js";
import type * as csvImport from "../csvImport.js";
import type * as emailOutbox from "../emailOutbox.js";
import type * as enrichment from "../enrichment.js";
import type * as enrichmentQueue from "../enrichmentQueue.js";
import type * as exchangeRates from "../exchangeRates.js";
import type * as featureRequests from "../featureRequests.js";
import type * as groundedLookup from "../groundedLookup.js";
import type * as groundedSpend from "../groundedSpend.js";
import type * as guests from "../guests.js";
import type * as http from "../http.js";
import type * as installmentScan from "../installmentScan.js";
import type * as ledger from "../ledger.js";
import type * as ledgerCells from "../ledgerCells.js";
import type * as legal from "../legal.js";
import type * as limits from "../limits.js";
import type * as mail from "../mail.js";
import type * as mailDelivery from "../mailDelivery.js";
import type * as mcp from "../mcp.js";
import type * as mcpEntries from "../mcpEntries.js";
import type * as mcpLedger from "../mcpLedger.js";
import type * as mcpManagement from "../mcpManagement.js";
import type * as merchantKnowledge from "../merchantKnowledge.js";
import type * as notificationRead from "../notificationRead.js";
import type * as notion from "../notion.js";
import type * as openStats from "../openStats.js";
import type * as openexchangerates from "../openexchangerates.js";
import type * as pdfImport from "../pdfImport.js";
import type * as photos from "../photos.js";
import type * as profileSharing from "../profileSharing.js";
import type * as receiptScan from "../receiptScan.js";
import type * as referrals from "../referrals.js";
import type * as revenuecat from "../revenuecat.js";
import type * as reviewPush from "../reviewPush.js";
import type * as sharedReports from "../sharedReports.js";
import type * as sync from "../sync.js";
import type * as voiceEntry from "../voiceEntry.js";
import type * as webPush from "../webPush.js";
import type * as webhooks from "../webhooks.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  accountDeletion: typeof accountDeletion;
  analyticsChoices: typeof analyticsChoices;
  bankGrants: typeof bankGrants;
  banking: typeof banking;
  billing: typeof billing;
  binance: typeof binance;
  budgetAlerts: typeof budgetAlerts;
  captureLookup: typeof captureLookup;
  cotizave: typeof cotizave;
  crons: typeof crons;
  csvImport: typeof csvImport;
  emailOutbox: typeof emailOutbox;
  enrichment: typeof enrichment;
  enrichmentQueue: typeof enrichmentQueue;
  exchangeRates: typeof exchangeRates;
  featureRequests: typeof featureRequests;
  groundedLookup: typeof groundedLookup;
  groundedSpend: typeof groundedSpend;
  guests: typeof guests;
  http: typeof http;
  installmentScan: typeof installmentScan;
  ledger: typeof ledger;
  ledgerCells: typeof ledgerCells;
  legal: typeof legal;
  limits: typeof limits;
  mail: typeof mail;
  mailDelivery: typeof mailDelivery;
  mcp: typeof mcp;
  mcpEntries: typeof mcpEntries;
  mcpLedger: typeof mcpLedger;
  mcpManagement: typeof mcpManagement;
  merchantKnowledge: typeof merchantKnowledge;
  notificationRead: typeof notificationRead;
  notion: typeof notion;
  openStats: typeof openStats;
  openexchangerates: typeof openexchangerates;
  pdfImport: typeof pdfImport;
  photos: typeof photos;
  profileSharing: typeof profileSharing;
  receiptScan: typeof receiptScan;
  referrals: typeof referrals;
  revenuecat: typeof revenuecat;
  reviewPush: typeof reviewPush;
  sharedReports: typeof sharedReports;
  sync: typeof sync;
  voiceEntry: typeof voiceEntry;
  webPush: typeof webPush;
  webhooks: typeof webhooks;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  betterAuth: import("@convex-dev/better-auth/_generated/component.js").ComponentApi<"betterAuth">;
  storage: import("@outlayr/storage/_generated/component.js").ComponentApi<"storage">;
  statementStorage: import("@outlayr/storage/_generated/component.js").ComponentApi<"statementStorage">;
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
  mcp: import("@convex-dev/mcp/_generated/component.js").ComponentApi<"mcp">;
  revenuecat: import("convex-revenuecat/_generated/component.js").ComponentApi<"revenuecat">;
  enrichmentPool: import("@convex-dev/workpool/_generated/component.js").ComponentApi<"enrichmentPool">;
  emailPool: import("@convex-dev/workpool/_generated/component.js").ComponentApi<"emailPool">;
  noticePool: import("@convex-dev/workpool/_generated/component.js").ComponentApi<"noticePool">;
  bankSyncPool: import("@convex-dev/workpool/_generated/component.js").ComponentApi<"bankSyncPool">;
};
