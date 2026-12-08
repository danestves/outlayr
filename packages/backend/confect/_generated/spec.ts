import { GroupSpec, Spec } from "@confect/core";
import accountDeletion from "../accountDeletion.spec";
import analyticsChoices from "../analyticsChoices.spec";
import bankGrants from "../bankGrants.spec";
import banking from "../banking.spec";
import billing from "../billing.spec";
import binance from "../binance.spec";
import budgetAlerts from "../budgetAlerts.spec";
import captureLookup from "../captureLookup.spec";
import cotizave from "../cotizave.spec";
import csvImport from "../csvImport.spec";
import emailOutbox from "../emailOutbox.spec";
import enrichment from "../enrichment.spec";
import enrichmentQueue from "../enrichmentQueue.spec";
import exchangeRates from "../exchangeRates.spec";
import featureRequests from "../featureRequests.spec";
import groundedLookup from "../groundedLookup.spec";
import groundedSpend from "../groundedSpend.spec";
import guests from "../guests.spec";
import installmentScan from "../installmentScan.spec";
import ledger from "../ledger.spec";
import ledgerCells from "../ledgerCells.spec";
import legal from "../legal.spec";
import limits from "../limits.spec";
import mail from "../mail.spec";
import mailDelivery from "../mailDelivery.spec";
import mcp from "../mcp.spec";
import mcpEntries from "../mcpEntries.spec";
import mcpLedger from "../mcpLedger.spec";
import mcpManagement from "../mcpManagement.spec";
import merchantKnowledge from "../merchantKnowledge.spec";
import notificationRead from "../notificationRead.spec";
import notion from "../notion.spec";
import openStats from "../openStats.spec";
import openexchangerates from "../openexchangerates.spec";
import pdfImport from "../pdfImport.spec";
import photos from "../photos.spec";
import profileSharing from "../profileSharing.spec";
import receiptScan from "../receiptScan.spec";
import referrals from "../referrals.spec";
import revenuecat from "../revenuecat.spec";
import reviewPush from "../reviewPush.spec";
import sharedReports from "../sharedReports.spec";
import sync from "../sync.spec";
import voiceEntry from "../voiceEntry.spec";
import webPush from "../webPush.spec";
import webhooks from "../webhooks.spec";

const spec: Spec.Spec<{
  readonly accountDeletion: GroupSpec.NamedAt<typeof accountDeletion, "accountDeletion">;
  readonly analyticsChoices: GroupSpec.NamedAt<typeof analyticsChoices, "analyticsChoices">;
  readonly bankGrants: GroupSpec.NamedAt<typeof bankGrants, "bankGrants">;
  readonly banking: GroupSpec.NamedAt<typeof banking, "banking">;
  readonly billing: GroupSpec.NamedAt<typeof billing, "billing">;
  readonly binance: GroupSpec.NamedAt<typeof binance, "binance">;
  readonly budgetAlerts: GroupSpec.NamedAt<typeof budgetAlerts, "budgetAlerts">;
  readonly captureLookup: GroupSpec.NamedAt<typeof captureLookup, "captureLookup">;
  readonly cotizave: GroupSpec.NamedAt<typeof cotizave, "cotizave">;
  readonly csvImport: GroupSpec.NamedAt<typeof csvImport, "csvImport">;
  readonly emailOutbox: GroupSpec.NamedAt<typeof emailOutbox, "emailOutbox">;
  readonly enrichment: GroupSpec.NamedAt<typeof enrichment, "enrichment">;
  readonly enrichmentQueue: GroupSpec.NamedAt<typeof enrichmentQueue, "enrichmentQueue">;
  readonly exchangeRates: GroupSpec.NamedAt<typeof exchangeRates, "exchangeRates">;
  readonly featureRequests: GroupSpec.NamedAt<typeof featureRequests, "featureRequests">;
  readonly groundedLookup: GroupSpec.NamedAt<typeof groundedLookup, "groundedLookup">;
  readonly groundedSpend: GroupSpec.NamedAt<typeof groundedSpend, "groundedSpend">;
  readonly guests: GroupSpec.NamedAt<typeof guests, "guests">;
  readonly installmentScan: GroupSpec.NamedAt<typeof installmentScan, "installmentScan">;
  readonly ledger: GroupSpec.NamedAt<typeof ledger, "ledger">;
  readonly ledgerCells: GroupSpec.NamedAt<typeof ledgerCells, "ledgerCells">;
  readonly legal: GroupSpec.NamedAt<typeof legal, "legal">;
  readonly limits: GroupSpec.NamedAt<typeof limits, "limits">;
  readonly mail: GroupSpec.NamedAt<typeof mail, "mail">;
  readonly mailDelivery: GroupSpec.NamedAt<typeof mailDelivery, "mailDelivery">;
  readonly mcp: GroupSpec.NamedAt<typeof mcp, "mcp">;
  readonly mcpEntries: GroupSpec.NamedAt<typeof mcpEntries, "mcpEntries">;
  readonly mcpLedger: GroupSpec.NamedAt<typeof mcpLedger, "mcpLedger">;
  readonly mcpManagement: GroupSpec.NamedAt<typeof mcpManagement, "mcpManagement">;
  readonly merchantKnowledge: GroupSpec.NamedAt<typeof merchantKnowledge, "merchantKnowledge">;
  readonly notificationRead: GroupSpec.NamedAt<typeof notificationRead, "notificationRead">;
  readonly notion: GroupSpec.NamedAt<typeof notion, "notion">;
  readonly openStats: GroupSpec.NamedAt<typeof openStats, "openStats">;
  readonly openexchangerates: GroupSpec.NamedAt<typeof openexchangerates, "openexchangerates">;
  readonly pdfImport: GroupSpec.NamedAt<typeof pdfImport, "pdfImport">;
  readonly photos: GroupSpec.NamedAt<typeof photos, "photos">;
  readonly profileSharing: GroupSpec.NamedAt<typeof profileSharing, "profileSharing">;
  readonly receiptScan: GroupSpec.NamedAt<typeof receiptScan, "receiptScan">;
  readonly referrals: GroupSpec.NamedAt<typeof referrals, "referrals">;
  readonly revenuecat: GroupSpec.NamedAt<typeof revenuecat, "revenuecat">;
  readonly reviewPush: GroupSpec.NamedAt<typeof reviewPush, "reviewPush">;
  readonly sharedReports: GroupSpec.NamedAt<typeof sharedReports, "sharedReports">;
  readonly sync: GroupSpec.NamedAt<typeof sync, "sync">;
  readonly voiceEntry: GroupSpec.NamedAt<typeof voiceEntry, "voiceEntry">;
  readonly webPush: GroupSpec.NamedAt<typeof webPush, "webPush">;
  readonly webhooks: GroupSpec.NamedAt<typeof webhooks, "webhooks">;
}> = Spec.fromGroups({
  ["accountDeletion"]: accountDeletion,
  ["analyticsChoices"]: analyticsChoices,
  ["bankGrants"]: bankGrants,
  ["banking"]: banking,
  ["billing"]: billing,
  ["binance"]: binance,
  ["budgetAlerts"]: budgetAlerts,
  ["captureLookup"]: captureLookup,
  ["cotizave"]: cotizave,
  ["csvImport"]: csvImport,
  ["emailOutbox"]: emailOutbox,
  ["enrichment"]: enrichment,
  ["enrichmentQueue"]: enrichmentQueue,
  ["exchangeRates"]: exchangeRates,
  ["featureRequests"]: featureRequests,
  ["groundedLookup"]: groundedLookup,
  ["groundedSpend"]: groundedSpend,
  ["guests"]: guests,
  ["installmentScan"]: installmentScan,
  ["ledger"]: ledger,
  ["ledgerCells"]: ledgerCells,
  ["legal"]: legal,
  ["limits"]: limits,
  ["mail"]: mail,
  ["mailDelivery"]: mailDelivery,
  ["mcp"]: mcp,
  ["mcpEntries"]: mcpEntries,
  ["mcpLedger"]: mcpLedger,
  ["mcpManagement"]: mcpManagement,
  ["merchantKnowledge"]: merchantKnowledge,
  ["notificationRead"]: notificationRead,
  ["notion"]: notion,
  ["openStats"]: openStats,
  ["openexchangerates"]: openexchangerates,
  ["pdfImport"]: pdfImport,
  ["photos"]: photos,
  ["profileSharing"]: profileSharing,
  ["receiptScan"]: receiptScan,
  ["referrals"]: referrals,
  ["revenuecat"]: revenuecat,
  ["reviewPush"]: reviewPush,
  ["sharedReports"]: sharedReports,
  ["sync"]: sync,
  ["voiceEntry"]: voiceEntry,
  ["webPush"]: webPush,
  ["webhooks"]: webhooks,
}) as typeof spec;

export default spec;
