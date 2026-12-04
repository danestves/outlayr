CREATE TABLE `installmentAllocations` (
	`amount` real NOT NULL,
	`dateCreated` integer NOT NULL,
	`deletedAt` integer,
	`id` text PRIMARY KEY,
	`planId` text NOT NULL,
	`restoredAt` integer,
	`transferId` text NOT NULL,
	`updatedAt` integer NOT NULL,
	CONSTRAINT `fk_installmentAllocations_planId_installmentPlans_id_fk` FOREIGN KEY (`planId`) REFERENCES `installmentPlans`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `installmentAllocations_planId_idx` ON `installmentAllocations` (`planId`);--> statement-breakpoint
CREATE INDEX `installmentAllocations_transferId_idx` ON `installmentAllocations` (`transferId`);--> statement-breakpoint
INSERT INTO `appMeta` (`key`, `value`)
SELECT 'syncReread', 'installmentAllocations'
WHERE EXISTS (SELECT 1 FROM `appMeta` WHERE `key` = 'syncCursor')
ON CONFLICT (`key`) DO UPDATE SET `value` = `value` || ',installmentAllocations';
