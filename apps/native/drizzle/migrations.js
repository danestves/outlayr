// This file is required for Expo/React Native SQLite migrations - https://orm.drizzle.team/quick-sqlite/expo

import m0000 from './20260723075318_0000_gray_unus/migration.sql';
import m0001 from './20260726072316_0001_white_sleeper/migration.sql';
import m0002 from './20260728234045_0002_tidy_ultimatum/migration.sql';
import m0003 from './20260729002035_0003_damp_the_fallen/migration.sql';
import m0004 from './20260729034114_0004_closed_swarm/migration.sql';
import m0005 from './20260729161639_0005_massive_captain_flint/migration.sql';
import m0006 from './20260729204458_0006_flat_eddie_brock/migration.sql';
import m0007 from './20260730100503_0007_subscription_reminder_lead/migration.sql';
import m0008 from './20260730100503_0008_synced_display_preferences/migration.sql';
import m0009 from './20260730182314_0009_budget_rollover/migration.sql';
import m0010 from './20260730183838_0010_tags/migration.sql';
import m0011 from './20260730191859_0011_transaction_photos/migration.sql';
import m0012 from './20260730192934_0012_transaction_splits/migration.sql';
import m0013 from './20260803010320_0013_ai_enrichment_synced/migration.sql';
import m0014 from './20260803010320_0014_grounded_lookup_synced/migration.sql';
import m0015 from './20260806161619_0015_faithful_wendell_rand/migration.sql';
import m0016 from './20260807062108_0016_recurring_anchor_day/migration.sql';
import m0017 from './20260808221330_0017_drop_display_sign/migration.sql';
import m0018 from './20260809221330_0018_transfers/migration.sql';
import m0019 from './20260813045759_0019_drop_template_transactions/migration.sql';
import m0020 from './20260813063152_0020_account_kind/migration.sql';
import m0021 from './20260813073408_0021_savings_goals/migration.sql';
import m0022 from './20260813073508_0022_accent_color_synced/migration.sql';
import m0023 from './20260813073608_0023_number_entry_device_local/migration.sql';
import m0024 from './20260820184318_0024_goal_start_and_required_date/migration.sql';
import m0025 from './20260915001112_0025_settings_requeue_under_upsert/migration.sql';
import m0026 from './20260915001112_0026_every_trigger_requeues/migration.sql';
import m0027 from './20260915001112_0027_index_the_recurring_scan/migration.sql';
import m0028 from './20260915001112_0028_queue_the_backfilled_photos/migration.sql';
import m0029 from './20260915001112_0029_tag_pair_index_partial/migration.sql';
import m0030 from './20260915001112_0030_card_fees/migration.sql';
import m0031 from './20260915001112_0031_paid_via/migration.sql';
import m0032 from './20261018013141_0032_stop_null_indexes_hijacking_the_planner/migration.sql';
import m0033 from './20261025034640_0033_installments/migration.sql';
import m0034 from './20261025034640_0034_restored_at/migration.sql';
import m0035 from './20261025034640_0035_installment_fees/migration.sql';
import m0036 from './20261025034640_0036_outside_moves/migration.sql';
import m0037 from './20261025034640_0037_transaction_attachments/migration.sql';
import m0038 from './20261028203804_0038_budget_category_index_partial/migration.sql';
import m0039 from './20261029042945_0039_receipt_items/migration.sql';
import m0040 from './20261029054922_0040_autolog_review/migration.sql';
import m0041 from './20261030152735_0041_time_zone_synced/migration.sql';
import m0042 from './20261030234316_0042_budget_plans/migration.sql';
import m0043 from './20261031210233_0043_category_presets/migration.sql';
import m0044 from './20261031213723_0044_accounts_by_hand_synced/migration.sql';
import m0045 from './20261102025744_0045_account_checked_at/migration.sql';
import m0046 from './20261103032956_0046_card_statement/migration.sql';
import m0047 from './20261103192730_0047_outside_move_adjustment/migration.sql';
import m0048 from './20261108140833_0048_account_archived_at/migration.sql';
import m0049 from './20261122221645_0049_profiles/migration.sql';
import m0050 from './20261124211358_0050_created_by/migration.sql';
import m0051 from './20261130185726_0051_account_interest_rate/migration.sql';
import m0052 from './20261202011402_0052_uncleared/migration.sql';
import m0053 from './20261204034641_0053_installment_allocations/migration.sql';
import m0054 from './20261204061352_0054_account_maturity_date/migration.sql';
import m0055 from './20261207004647_0055_split_for_id/migration.sql';

  export default {
    migrations: {
      "20260723075318_0000_gray_unus": m0000,
      "20260726072316_0001_white_sleeper": m0001,
      "20260728234045_0002_tidy_ultimatum": m0002,
      "20260729002035_0003_damp_the_fallen": m0003,
      "20260729034114_0004_closed_swarm": m0004,
      "20260729161639_0005_massive_captain_flint": m0005,
      "20260729204458_0006_flat_eddie_brock": m0006,
      "20260730100503_0007_subscription_reminder_lead": m0007,
      "20260730100503_0008_synced_display_preferences": m0008,
      "20260730182314_0009_budget_rollover": m0009,
      "20260730183838_0010_tags": m0010,
      "20260730191859_0011_transaction_photos": m0011,
      "20260730192934_0012_transaction_splits": m0012,
      "20260803010320_0013_ai_enrichment_synced": m0013,
      "20260803010320_0014_grounded_lookup_synced": m0014,
      "20260806161619_0015_faithful_wendell_rand": m0015,
      "20260807062108_0016_recurring_anchor_day": m0016,
      "20260808221330_0017_drop_display_sign": m0017,
      "20260809221330_0018_transfers": m0018,
      "20260813045759_0019_drop_template_transactions": m0019,
      "20260813063152_0020_account_kind": m0020,
      "20260813073408_0021_savings_goals": m0021,
      "20260813073508_0022_accent_color_synced": m0022,
      "20260813073608_0023_number_entry_device_local": m0023,
      "20260820184318_0024_goal_start_and_required_date": m0024,
      "20260915001112_0025_settings_requeue_under_upsert": m0025,
      "20260915001112_0026_every_trigger_requeues": m0026,
      "20260915001112_0027_index_the_recurring_scan": m0027,
      "20260915001112_0028_queue_the_backfilled_photos": m0028,
      "20260915001112_0029_tag_pair_index_partial": m0029,
      "20260915001112_0030_card_fees": m0030,
      "20260915001112_0031_paid_via": m0031,
      "20261018013141_0032_stop_null_indexes_hijacking_the_planner": m0032,
      "20261025034640_0033_installments": m0033,
      "20261025034640_0034_restored_at": m0034,
      "20261025034640_0035_installment_fees": m0035,
      "20261025034640_0036_outside_moves": m0036,
      "20261025034640_0037_transaction_attachments": m0037,
      "20261028203804_0038_budget_category_index_partial": m0038,
      "20261029042945_0039_receipt_items": m0039,
      "20261029054922_0040_autolog_review": m0040,
      "20261030152735_0041_time_zone_synced": m0041,
      "20261030234316_0042_budget_plans": m0042,
      "20261031210233_0043_category_presets": m0043,
      "20261031213723_0044_accounts_by_hand_synced": m0044,
      "20261102025744_0045_account_checked_at": m0045,
      "20261103032956_0046_card_statement": m0046,
      "20261103192730_0047_outside_move_adjustment": m0047,
      "20261108140833_0048_account_archived_at": m0048,
      "20261122221645_0049_profiles": m0049,
      "20261124211358_0050_created_by": m0050,
      "20261130185726_0051_account_interest_rate": m0051,
      "20261202011402_0052_uncleared": m0052,
      "20261204034641_0053_installment_allocations": m0053,
      "20261204061352_0054_account_maturity_date": m0054,
      "20261207004647_0055_split_for_id": m0055
}
  }
  