import { defineSchema as defineSchema_ } from "convex/server";
import { Table as Table_ } from "@confect/server";

import accountDeletionJobsTable from "./tables/accountDeletionJobs";
import accountsTable from "./tables/accounts";
import analyticsChoicesTable from "./tables/analyticsChoices";
import appMetaTable from "./tables/appMeta";
import bankAccountsTable from "./tables/bankAccounts";
import bankEntriesTable from "./tables/bankEntries";
import bankHoldersTable from "./tables/bankHolders";
import bankInstitutionLogosTable from "./tables/bankInstitutionLogos";
import bankInstitutionSyncsTable from "./tables/bankInstitutionSyncs";
import bankInstitutionsTable from "./tables/bankInstitutions";
import budgetAlertChecksTable from "./tables/budgetAlertChecks";
import budgetAlertMarksTable from "./tables/budgetAlertMarks";
import budgetAlertTargetsTable from "./tables/budgetAlertTargets";
import budgetPlansTable from "./tables/budgetPlans";
import budgetsTable from "./tables/budgets";
import captureKeysTable from "./tables/captureKeys";
import categoriesTable from "./tables/categories";
import convertedPaymentsTable from "./tables/convertedPayments";
import enrichmentJobsTable from "./tables/enrichmentJobs";
import exchangeRatesTable from "./tables/exchangeRates";
import featureRequestsTable from "./tables/featureRequests";
import groundedSpendTable from "./tables/groundedSpend";
import inboundWritesTable from "./tables/inboundWrites";
import installmentAllocationsTable from "./tables/installmentAllocations";
import installmentPlansTable from "./tables/installmentPlans";
import installmentsTable from "./tables/installments";
import ledgerCellsTable from "./tables/ledgerCells";
import mailStateTable from "./tables/mailState";
import mainBudgetTable from "./tables/mainBudget";
import mcpCreateRequestsTable from "./tables/mcpCreateRequests";
import merchantKnowledgeTable from "./tables/merchantKnowledge";
import merchantRulesTable from "./tables/merchantRules";
import openStatsTable from "./tables/openStats";
import outboundEmailsTable from "./tables/outboundEmails";
import outsideMovesTable from "./tables/outsideMoves";
import outsidePaymentsTable from "./tables/outsidePayments";
import photoObjectsTable from "./tables/photoObjects";
import photoSizesTable from "./tables/photoSizes";
import profileInvitesTable from "./tables/profileInvites";
import profileMembersTable from "./tables/profileMembers";
import profilesTable from "./tables/profiles";
import referralCodesTable from "./tables/referralCodes";
import referralRewardsTable from "./tables/referralRewards";
import referralsTable from "./tables/referrals";
import reviewPushTargetsTable from "./tables/reviewPushTargets";
import savingsGoalsTable from "./tables/savingsGoals";
import sharedReportsTable from "./tables/sharedReports";
import syncStateTable from "./tables/syncState";
import tagsTable from "./tables/tags";
import transactionAttachmentsTable from "./tables/transactionAttachments";
import transactionPhotosTable from "./tables/transactionPhotos";
import transactionSplitsTable from "./tables/transactionSplits";
import transactionTagsTable from "./tables/transactionTags";
import transactionsTable from "./tables/transactions";
import transfersTable from "./tables/transfers";
import voiceStreamCreditsTable from "./tables/voiceStreamCredits";
import voiceThreadsTable from "./tables/voiceThreads";
import voiceTurnsTable from "./tables/voiceTurns";
import webPushSubscriptionsTable from "./tables/webPushSubscriptions";
import webhookDeliveriesTable from "./tables/webhookDeliveries";
import webhookEndpointsTable from "./tables/webhookEndpoints";
import webhookEventsTable from "./tables/webhookEvents";
import webhookTokensTable from "./tables/webhookTokens";

/**
 * Convex schema containing the validators and indexes for every application table.
 * Use it for deployment or pass it to the test backend.
 *
 * **Gotchas**
 *
 * Importing this module constructs every table's deployment definition. Import
 * individual handles from `_generated/tables` in function implementations.
 *
 * @category schemas
 */
export default defineSchema_({
  accountDeletionJobs: Table_.tableDefinition(accountDeletionJobsTable),
  accounts: Table_.tableDefinition(accountsTable),
  analyticsChoices: Table_.tableDefinition(analyticsChoicesTable),
  appMeta: Table_.tableDefinition(appMetaTable),
  bankAccounts: Table_.tableDefinition(bankAccountsTable),
  bankEntries: Table_.tableDefinition(bankEntriesTable),
  bankHolders: Table_.tableDefinition(bankHoldersTable),
  bankInstitutionLogos: Table_.tableDefinition(bankInstitutionLogosTable),
  bankInstitutionSyncs: Table_.tableDefinition(bankInstitutionSyncsTable),
  bankInstitutions: Table_.tableDefinition(bankInstitutionsTable),
  budgetAlertChecks: Table_.tableDefinition(budgetAlertChecksTable),
  budgetAlertMarks: Table_.tableDefinition(budgetAlertMarksTable),
  budgetAlertTargets: Table_.tableDefinition(budgetAlertTargetsTable),
  budgetPlans: Table_.tableDefinition(budgetPlansTable),
  budgets: Table_.tableDefinition(budgetsTable),
  captureKeys: Table_.tableDefinition(captureKeysTable),
  categories: Table_.tableDefinition(categoriesTable),
  convertedPayments: Table_.tableDefinition(convertedPaymentsTable),
  enrichmentJobs: Table_.tableDefinition(enrichmentJobsTable),
  exchangeRates: Table_.tableDefinition(exchangeRatesTable),
  featureRequests: Table_.tableDefinition(featureRequestsTable),
  groundedSpend: Table_.tableDefinition(groundedSpendTable),
  inboundWrites: Table_.tableDefinition(inboundWritesTable),
  installmentAllocations: Table_.tableDefinition(installmentAllocationsTable),
  installmentPlans: Table_.tableDefinition(installmentPlansTable),
  installments: Table_.tableDefinition(installmentsTable),
  ledgerCells: Table_.tableDefinition(ledgerCellsTable),
  mailState: Table_.tableDefinition(mailStateTable),
  mainBudget: Table_.tableDefinition(mainBudgetTable),
  mcpCreateRequests: Table_.tableDefinition(mcpCreateRequestsTable),
  merchantKnowledge: Table_.tableDefinition(merchantKnowledgeTable),
  merchantRules: Table_.tableDefinition(merchantRulesTable),
  openStats: Table_.tableDefinition(openStatsTable),
  outboundEmails: Table_.tableDefinition(outboundEmailsTable),
  outsideMoves: Table_.tableDefinition(outsideMovesTable),
  outsidePayments: Table_.tableDefinition(outsidePaymentsTable),
  photoObjects: Table_.tableDefinition(photoObjectsTable),
  photoSizes: Table_.tableDefinition(photoSizesTable),
  profileInvites: Table_.tableDefinition(profileInvitesTable),
  profileMembers: Table_.tableDefinition(profileMembersTable),
  profiles: Table_.tableDefinition(profilesTable),
  referralCodes: Table_.tableDefinition(referralCodesTable),
  referralRewards: Table_.tableDefinition(referralRewardsTable),
  referrals: Table_.tableDefinition(referralsTable),
  reviewPushTargets: Table_.tableDefinition(reviewPushTargetsTable),
  savingsGoals: Table_.tableDefinition(savingsGoalsTable),
  sharedReports: Table_.tableDefinition(sharedReportsTable),
  syncState: Table_.tableDefinition(syncStateTable),
  tags: Table_.tableDefinition(tagsTable),
  transactionAttachments: Table_.tableDefinition(transactionAttachmentsTable),
  transactionPhotos: Table_.tableDefinition(transactionPhotosTable),
  transactionSplits: Table_.tableDefinition(transactionSplitsTable),
  transactionTags: Table_.tableDefinition(transactionTagsTable),
  transactions: Table_.tableDefinition(transactionsTable),
  transfers: Table_.tableDefinition(transfersTable),
  voiceStreamCredits: Table_.tableDefinition(voiceStreamCreditsTable),
  voiceThreads: Table_.tableDefinition(voiceThreadsTable),
  voiceTurns: Table_.tableDefinition(voiceTurnsTable),
  webPushSubscriptions: Table_.tableDefinition(webPushSubscriptionsTable),
  webhookDeliveries: Table_.tableDefinition(webhookDeliveriesTable),
  webhookEndpoints: Table_.tableDefinition(webhookEndpointsTable),
  webhookEvents: Table_.tableDefinition(webhookEventsTable),
  webhookTokens: Table_.tableDefinition(webhookTokensTable),
});
