ALTER TABLE `transfers` ADD `restoredAt` integer;--> statement-breakpoint
ALTER TABLE `transfers` ADD `splitForId` text;--> statement-breakpoint
CREATE INDEX `transfers_splitForId_idx` ON `transfers` (`splitForId`) WHERE "transfers"."splitForId" IS NOT NULL;--> statement-breakpoint
INSERT INTO `appMeta` (`key`, `value`)
SELECT 'syncReread', 'transfers'
WHERE EXISTS (SELECT 1 FROM `appMeta` WHERE `key` = 'syncCursor')
ON CONFLICT (`key`) DO UPDATE SET `value` = `value` || ',transfers';
