/**
 * Names of the application's declared tables, excluding Convex system tables. Use
 * this list in test setup to supply table names without importing their schemas.
 *
 * @category constants
 */
export default ["accountDeletionJobs", "accounts", "analyticsChoices", "appMeta", "bankAccounts", "bankEntries", "bankHolders", "bankInstitutionLogos", "bankInstitutionSyncs", "bankInstitutions", "budgetAlertChecks", "budgetAlertMarks", "budgetAlertTargets", "budgetPlans", "budgets", "captureKeys", "categories", "convertedPayments", "enrichmentJobs", "exchangeRates", "featureRequests", "groundedSpend", "inboundWrites", "installmentAllocations", "installmentPlans", "installments", "ledgerCells", "mailState", "mainBudget", "mcpCreateRequests", "merchantKnowledge", "merchantRules", "openStats", "outboundEmails", "outsideMoves", "outsidePayments", "photoObjects", "photoSizes", "profileInvites", "profileMembers", "profiles", "referralCodes", "referralRewards", "referrals", "reviewPushTargets", "savingsGoals", "sharedReports", "syncState", "tags", "transactionAttachments", "transactionPhotos", "transactionSplits", "transactionTags", "transactions", "transfers", "voiceStreamCredits", "voiceThreads", "voiceTurns", "webPushSubscriptions", "webhookDeliveries", "webhookEndpoints", "webhookEvents", "webhookTokens"] as const;
