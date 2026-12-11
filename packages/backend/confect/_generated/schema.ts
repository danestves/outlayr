import { DatabaseSchema as DatabaseSchema_ } from "@confect/server";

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
 * Registry of all application table handles. Import its type when a service or
 * helper needs the full database model.
 *
 * **Gotchas**
 *
 * A value import loads every table module. In handlers, import individual handles
 * from `_generated/tables` instead.
 *
 * @category schemas
 */
const databaseSchema: DatabaseSchema_.DatabaseSchema<{
  readonly accountDeletionJobs: typeof accountDeletionJobsTable;
  readonly accounts: typeof accountsTable;
  readonly analyticsChoices: typeof analyticsChoicesTable;
  readonly appMeta: typeof appMetaTable;
  readonly bankAccounts: typeof bankAccountsTable;
  readonly bankEntries: typeof bankEntriesTable;
  readonly bankHolders: typeof bankHoldersTable;
  readonly bankInstitutionLogos: typeof bankInstitutionLogosTable;
  readonly bankInstitutionSyncs: typeof bankInstitutionSyncsTable;
  readonly bankInstitutions: typeof bankInstitutionsTable;
  readonly budgetAlertChecks: typeof budgetAlertChecksTable;
  readonly budgetAlertMarks: typeof budgetAlertMarksTable;
  readonly budgetAlertTargets: typeof budgetAlertTargetsTable;
  readonly budgetPlans: typeof budgetPlansTable;
  readonly budgets: typeof budgetsTable;
  readonly captureKeys: typeof captureKeysTable;
  readonly categories: typeof categoriesTable;
  readonly convertedPayments: typeof convertedPaymentsTable;
  readonly enrichmentJobs: typeof enrichmentJobsTable;
  readonly exchangeRates: typeof exchangeRatesTable;
  readonly featureRequests: typeof featureRequestsTable;
  readonly groundedSpend: typeof groundedSpendTable;
  readonly inboundWrites: typeof inboundWritesTable;
  readonly installmentAllocations: typeof installmentAllocationsTable;
  readonly installmentPlans: typeof installmentPlansTable;
  readonly installments: typeof installmentsTable;
  readonly ledgerCells: typeof ledgerCellsTable;
  readonly mailState: typeof mailStateTable;
  readonly mainBudget: typeof mainBudgetTable;
  readonly mcpCreateRequests: typeof mcpCreateRequestsTable;
  readonly merchantKnowledge: typeof merchantKnowledgeTable;
  readonly merchantRules: typeof merchantRulesTable;
  readonly openStats: typeof openStatsTable;
  readonly outboundEmails: typeof outboundEmailsTable;
  readonly outsideMoves: typeof outsideMovesTable;
  readonly outsidePayments: typeof outsidePaymentsTable;
  readonly photoObjects: typeof photoObjectsTable;
  readonly photoSizes: typeof photoSizesTable;
  readonly profileInvites: typeof profileInvitesTable;
  readonly profileMembers: typeof profileMembersTable;
  readonly profiles: typeof profilesTable;
  readonly referralCodes: typeof referralCodesTable;
  readonly referralRewards: typeof referralRewardsTable;
  readonly referrals: typeof referralsTable;
  readonly reviewPushTargets: typeof reviewPushTargetsTable;
  readonly savingsGoals: typeof savingsGoalsTable;
  readonly sharedReports: typeof sharedReportsTable;
  readonly syncState: typeof syncStateTable;
  readonly tags: typeof tagsTable;
  readonly transactionAttachments: typeof transactionAttachmentsTable;
  readonly transactionPhotos: typeof transactionPhotosTable;
  readonly transactionSplits: typeof transactionSplitsTable;
  readonly transactionTags: typeof transactionTagsTable;
  readonly transactions: typeof transactionsTable;
  readonly transfers: typeof transfersTable;
  readonly voiceStreamCredits: typeof voiceStreamCreditsTable;
  readonly voiceThreads: typeof voiceThreadsTable;
  readonly voiceTurns: typeof voiceTurnsTable;
  readonly webPushSubscriptions: typeof webPushSubscriptionsTable;
  readonly webhookDeliveries: typeof webhookDeliveriesTable;
  readonly webhookEndpoints: typeof webhookEndpointsTable;
  readonly webhookEvents: typeof webhookEventsTable;
  readonly webhookTokens: typeof webhookTokensTable;
}> = DatabaseSchema_.make({
  accountDeletionJobs: accountDeletionJobsTable,
  accounts: accountsTable,
  analyticsChoices: analyticsChoicesTable,
  appMeta: appMetaTable,
  bankAccounts: bankAccountsTable,
  bankEntries: bankEntriesTable,
  bankHolders: bankHoldersTable,
  bankInstitutionLogos: bankInstitutionLogosTable,
  bankInstitutionSyncs: bankInstitutionSyncsTable,
  bankInstitutions: bankInstitutionsTable,
  budgetAlertChecks: budgetAlertChecksTable,
  budgetAlertMarks: budgetAlertMarksTable,
  budgetAlertTargets: budgetAlertTargetsTable,
  budgetPlans: budgetPlansTable,
  budgets: budgetsTable,
  captureKeys: captureKeysTable,
  categories: categoriesTable,
  convertedPayments: convertedPaymentsTable,
  enrichmentJobs: enrichmentJobsTable,
  exchangeRates: exchangeRatesTable,
  featureRequests: featureRequestsTable,
  groundedSpend: groundedSpendTable,
  inboundWrites: inboundWritesTable,
  installmentAllocations: installmentAllocationsTable,
  installmentPlans: installmentPlansTable,
  installments: installmentsTable,
  ledgerCells: ledgerCellsTable,
  mailState: mailStateTable,
  mainBudget: mainBudgetTable,
  mcpCreateRequests: mcpCreateRequestsTable,
  merchantKnowledge: merchantKnowledgeTable,
  merchantRules: merchantRulesTable,
  openStats: openStatsTable,
  outboundEmails: outboundEmailsTable,
  outsideMoves: outsideMovesTable,
  outsidePayments: outsidePaymentsTable,
  photoObjects: photoObjectsTable,
  photoSizes: photoSizesTable,
  profileInvites: profileInvitesTable,
  profileMembers: profileMembersTable,
  profiles: profilesTable,
  referralCodes: referralCodesTable,
  referralRewards: referralRewardsTable,
  referrals: referralsTable,
  reviewPushTargets: reviewPushTargetsTable,
  savingsGoals: savingsGoalsTable,
  sharedReports: sharedReportsTable,
  syncState: syncStateTable,
  tags: tagsTable,
  transactionAttachments: transactionAttachmentsTable,
  transactionPhotos: transactionPhotosTable,
  transactionSplits: transactionSplitsTable,
  transactionTags: transactionTagsTable,
  transactions: transactionsTable,
  transfers: transfersTable,
  voiceStreamCredits: voiceStreamCreditsTable,
  voiceThreads: voiceThreadsTable,
  voiceTurns: voiceTurnsTable,
  webPushSubscriptions: webPushSubscriptionsTable,
  webhookDeliveries: webhookDeliveriesTable,
  webhookEndpoints: webhookEndpointsTable,
  webhookEvents: webhookEventsTable,
  webhookTokens: webhookTokensTable,
});

export default databaseSchema;
