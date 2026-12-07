import { defineSchema as $defineSchema } from "convex/server";
import { Table as $Table } from "@confect/server";

import accountDeletionJobs from "./tables/accountDeletionJobs";
import accounts from "./tables/accounts";
import analyticsChoices from "./tables/analyticsChoices";
import appMeta from "./tables/appMeta";
import bankAccounts from "./tables/bankAccounts";
import bankEntries from "./tables/bankEntries";
import bankHolders from "./tables/bankHolders";
import bankInstitutionLogos from "./tables/bankInstitutionLogos";
import bankInstitutionSyncs from "./tables/bankInstitutionSyncs";
import bankInstitutions from "./tables/bankInstitutions";
import budgetAlertChecks from "./tables/budgetAlertChecks";
import budgetAlertMarks from "./tables/budgetAlertMarks";
import budgetAlertTargets from "./tables/budgetAlertTargets";
import budgetPlans from "./tables/budgetPlans";
import budgets from "./tables/budgets";
import captureKeys from "./tables/captureKeys";
import categories from "./tables/categories";
import convertedPayments from "./tables/convertedPayments";
import enrichmentJobs from "./tables/enrichmentJobs";
import exchangeRates from "./tables/exchangeRates";
import groundedSpend from "./tables/groundedSpend";
import inboundWrites from "./tables/inboundWrites";
import installmentAllocations from "./tables/installmentAllocations";
import installmentPlans from "./tables/installmentPlans";
import installments from "./tables/installments";
import ledgerCells from "./tables/ledgerCells";
import mailState from "./tables/mailState";
import mainBudget from "./tables/mainBudget";
import mcpCreateRequests from "./tables/mcpCreateRequests";
import merchantKnowledge from "./tables/merchantKnowledge";
import merchantRules from "./tables/merchantRules";
import openStats from "./tables/openStats";
import outboundEmails from "./tables/outboundEmails";
import outsideMoves from "./tables/outsideMoves";
import outsidePayments from "./tables/outsidePayments";
import photoObjects from "./tables/photoObjects";
import photoSizes from "./tables/photoSizes";
import profileInvites from "./tables/profileInvites";
import profileMembers from "./tables/profileMembers";
import profiles from "./tables/profiles";
import referralCodes from "./tables/referralCodes";
import referralRewards from "./tables/referralRewards";
import referrals from "./tables/referrals";
import reviewPushTargets from "./tables/reviewPushTargets";
import savingsGoals from "./tables/savingsGoals";
import sharedReports from "./tables/sharedReports";
import syncState from "./tables/syncState";
import tags from "./tables/tags";
import transactionAttachments from "./tables/transactionAttachments";
import transactionPhotos from "./tables/transactionPhotos";
import transactionSplits from "./tables/transactionSplits";
import transactionTags from "./tables/transactionTags";
import transactions from "./tables/transactions";
import transfers from "./tables/transfers";
import voiceStreamCredits from "./tables/voiceStreamCredits";
import voiceThreads from "./tables/voiceThreads";
import voiceTurns from "./tables/voiceTurns";
import webPushSubscriptions from "./tables/webPushSubscriptions";
import webhookDeliveries from "./tables/webhookDeliveries";
import webhookEndpoints from "./tables/webhookEndpoints";
import webhookEvents from "./tables/webhookEvents";
import webhookTokens from "./tables/webhookTokens";

export default $defineSchema({
  accountDeletionJobs: $Table.tableDefinition(accountDeletionJobs),
  accounts: $Table.tableDefinition(accounts),
  analyticsChoices: $Table.tableDefinition(analyticsChoices),
  appMeta: $Table.tableDefinition(appMeta),
  bankAccounts: $Table.tableDefinition(bankAccounts),
  bankEntries: $Table.tableDefinition(bankEntries),
  bankHolders: $Table.tableDefinition(bankHolders),
  bankInstitutionLogos: $Table.tableDefinition(bankInstitutionLogos),
  bankInstitutionSyncs: $Table.tableDefinition(bankInstitutionSyncs),
  bankInstitutions: $Table.tableDefinition(bankInstitutions),
  budgetAlertChecks: $Table.tableDefinition(budgetAlertChecks),
  budgetAlertMarks: $Table.tableDefinition(budgetAlertMarks),
  budgetAlertTargets: $Table.tableDefinition(budgetAlertTargets),
  budgetPlans: $Table.tableDefinition(budgetPlans),
  budgets: $Table.tableDefinition(budgets),
  captureKeys: $Table.tableDefinition(captureKeys),
  categories: $Table.tableDefinition(categories),
  convertedPayments: $Table.tableDefinition(convertedPayments),
  enrichmentJobs: $Table.tableDefinition(enrichmentJobs),
  exchangeRates: $Table.tableDefinition(exchangeRates),
  groundedSpend: $Table.tableDefinition(groundedSpend),
  inboundWrites: $Table.tableDefinition(inboundWrites),
  installmentAllocations: $Table.tableDefinition(installmentAllocations),
  installmentPlans: $Table.tableDefinition(installmentPlans),
  installments: $Table.tableDefinition(installments),
  ledgerCells: $Table.tableDefinition(ledgerCells),
  mailState: $Table.tableDefinition(mailState),
  mainBudget: $Table.tableDefinition(mainBudget),
  mcpCreateRequests: $Table.tableDefinition(mcpCreateRequests),
  merchantKnowledge: $Table.tableDefinition(merchantKnowledge),
  merchantRules: $Table.tableDefinition(merchantRules),
  openStats: $Table.tableDefinition(openStats),
  outboundEmails: $Table.tableDefinition(outboundEmails),
  outsideMoves: $Table.tableDefinition(outsideMoves),
  outsidePayments: $Table.tableDefinition(outsidePayments),
  photoObjects: $Table.tableDefinition(photoObjects),
  photoSizes: $Table.tableDefinition(photoSizes),
  profileInvites: $Table.tableDefinition(profileInvites),
  profileMembers: $Table.tableDefinition(profileMembers),
  profiles: $Table.tableDefinition(profiles),
  referralCodes: $Table.tableDefinition(referralCodes),
  referralRewards: $Table.tableDefinition(referralRewards),
  referrals: $Table.tableDefinition(referrals),
  reviewPushTargets: $Table.tableDefinition(reviewPushTargets),
  savingsGoals: $Table.tableDefinition(savingsGoals),
  sharedReports: $Table.tableDefinition(sharedReports),
  syncState: $Table.tableDefinition(syncState),
  tags: $Table.tableDefinition(tags),
  transactionAttachments: $Table.tableDefinition(transactionAttachments),
  transactionPhotos: $Table.tableDefinition(transactionPhotos),
  transactionSplits: $Table.tableDefinition(transactionSplits),
  transactionTags: $Table.tableDefinition(transactionTags),
  transactions: $Table.tableDefinition(transactions),
  transfers: $Table.tableDefinition(transfers),
  voiceStreamCredits: $Table.tableDefinition(voiceStreamCredits),
  voiceThreads: $Table.tableDefinition(voiceThreads),
  voiceTurns: $Table.tableDefinition(voiceTurns),
  webPushSubscriptions: $Table.tableDefinition(webPushSubscriptions),
  webhookDeliveries: $Table.tableDefinition(webhookDeliveries),
  webhookEndpoints: $Table.tableDefinition(webhookEndpoints),
  webhookEvents: $Table.tableDefinition(webhookEvents),
  webhookTokens: $Table.tableDefinition(webhookTokens),
});
