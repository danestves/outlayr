import { CronJob, CronJobs } from "@confect/server";
import * as Cron from "effect/Cron";
import * as Duration from "effect/Duration";

import refs from "./_generated/refs";

export default CronJobs.make()
    .add(
        CronJob.make(
            "refresh open exchange rates",
            Cron.parseUnsafe("5 * * * *"),
            refs.internal.openexchangerates.fetchRates
        )
    )
    .add(CronJob.make("refresh cotizave ves rates", Duration.hours(2), refs.internal.cotizave.fetchRates))
    .add(CronJob.make("refresh binance ves rate", Duration.minutes(30), refs.internal.binance.fetchRates))
    .add(CronJob.make("prune stale exchange rates", Duration.hours(24), refs.internal.exchangeRates.pruneStale, {}))
    .add(CronJob.make("drop expired deletion jobs", Duration.hours(24), refs.internal.accountDeletion.cleanupExpired))
    .add(
        CronJob.make("disconnect lapsed bank links", Duration.hours(24), refs.internal.banking.sweep, { cursor: null })
    )
    .add(
        CronJob.make(
            "sync bank institutions",
            Cron.parseUnsafe("20 3 * * *"),
            refs.internal.banking.queueInstitutionSync,
            {}
        )
    )
    .add(CronJob.make("refresh open stats", Cron.parseUnsafe("10 0 * * *"), refs.internal.openStats.refresh))
    .add(CronJob.make("drop expired shared reports", Duration.hours(1), refs.internal.sharedReports.dropExpired, {}))
    .add(CronJob.make("pump webhook deliveries", Duration.minutes(10), refs.internal.webhooks.pump, {}))
    .add(CronJob.make("send due web reminders", Duration.minutes(5), refs.internal.webPush.sendDue, {}))
    .add(
        CronJob.make("resend open referral grants", Duration.hours(24), refs.internal.referrals.sweepGrants, {
            cursor: null,
        })
    )
    .add(
        CronJob.make(
            "reward invites whose friend paid",
            Duration.hours(24),
            refs.internal.referrals.rewardPaidFriends,
            {
                cursor: null,
            }
        )
    );
