# Supabase migration ledger reconciliation

**Checked:** 18 November 2026  
**Target:** AVIO CLOUD production project  
**Purpose:** Align repository migration filenames with the existing remote migration ledger without executing or replaying SQL.

## Owner constraints

- No backup workflow until the owner explicitly resumes it.
- No plan upgrades.
- Secret values remain in Vercel; do not copy them into GitHub Actions or chat.
- No production deployment as part of this work.
- Do not run `supabase db push`, `supabase migration up`, `supabase migration repair`, `db reset`, or direct writes to `supabase_migrations.schema_migrations` until the baseline gap below is resolved.

## Remote migration ledger

The live Supabase migration ledger contains these 14 entries:

| Remote version | Ledger name | Repository source |
|---|---|---|
| `20261116232736` | `0014_email_outbox` | `supabase/migrations/20261116232736_0014_email_outbox.sql` |
| `20261116234004` | `0015_email_delivery_tracking` | `supabase/migrations/20261116234004_0015_email_delivery_tracking.sql` |
| `20261117005848` | `0016_harden_is_active_client_search_path` | `supabase/migrations/20261117005848_0016_harden_is_active_client_search_path.sql` |
| `20261117010353` | `0017_optimize_auth_rls_initplans` | `supabase/migrations/20261117010353_0017_optimize_auth_rls_initplans.sql` |
| `20261117010400` | `0018_index_foreign_key_columns` | `supabase/migrations/20261117010400_0018_index_foreign_key_columns.sql` |
| `20261117011143` | `0019_remove_unneeded_security_definer` | `supabase/migrations/20261117011143_0019_remove_unneeded_security_definer.sql` |
| `20261117054715` | `retryable_direct_order_fulfillment` | `supabase/migrations/20261117054715_retryable_direct_order_fulfillment.sql` |
| `20261117230754` | `0020_client_document_storage` | `supabase/migrations/20261117230754_0020_client_document_storage.sql` |
| `20261117234022` | `0021_affiliate_referral_uniqueness` | `supabase/migrations/20261117234022_0021_affiliate_referral_uniqueness.sql` |
| `20261117234029` | `0022_affiliate_archive_state` | `supabase/migrations/20261117234029_0022_affiliate_archive_state.sql` |
| `20261118000630` | `0023_client_support_profile_fields` | `supabase/migrations/20261118000630_0023_client_support_profile_fields.sql` |
| `20261118001014` | `0024_shared_api_rate_limits` | `supabase/migrations/20261118001014_0024_shared_api_rate_limits.sql` |
| `20261118034932` | `pm_08_public_settings_least_privilege` | `supabase/migrations/20261118034932_pm_08_public_settings_least_privilege.sql` |
| `20261118034952` | `pm_09_client_documents_uploaded_by_index` | `supabase/migrations/20261118034952_pm_09_client_documents_uploaded_by_index.sql` |

The six 0014–0019 files were moved from `supabase/production-rollout/` into the standard migrations directory. The five 0020–0024 filenames were corrected to the exact remote versions. SQL statements were preserved; the 0014–0019 files received header comments identifying them as already-applied historical migrations. No SQL was run during this filename reconciliation.

## Baseline 0001–0013: applied schema evidence, missing ledger records

The repository still has legacy non-timestamped files `0001` through `0013`. The live migration ledger contains no entries for them.

A catalog inventory generated from those 13 SQL files found:

| Object type | Expected | Missing in production |
|---|---:|---:|
| Tables | 29 | 0 |
| Indexes | 105 | 0 |
| Functions | 21 | 0 |
| Triggers | 21 | 0 |
| Views | 3 | 0 |

For migration 0013 specifically, the expected two tables, eight indexes, 14 functions, four triggers and two policies were all found. This is strong evidence that the baseline SQL has been applied, but catalog name presence alone does not prove every function body, constraint, grant, policy expression or column definition is identical.

The 0013 source file's Git history shows commits at 2026-11-15 23:03:27 UTC and 2026-11-16 17:17:35 UTC. More importantly, production Postgres logs contain two executions of the exact `Schema Migration 0013: Phase 3.6...` SQL statement at `2026-11-16T22:13:54.412Z` and `2026-11-16T22:15:16.085Z`. Both records have severity `LOG` and SQLSTATE `00000`; the source file ends with `COMMIT;` followed by a PostgREST schema reload notification. The earliest successful execution is therefore evidenced at 22:13:54 UTC. The migration's own preflight checks the 0001–0012 baseline (27 canonical tables with RLS, exact core column types/nullability, and required function signatures) before applying 0013. Combined with the catalog inventory above, this is sufficient evidence to reconcile the legacy filename prefixes without replaying SQL.

### Required final reconciliation

1. Use the exact legacy local migration versions `0001` through `0013`; do not invent 14-digit timestamps for those files.
2. From a trusted local environment already linked to the intended Supabase project, run the official history-only repair command below. It inserts migration history records; it does not execute SQL.
3. Run `supabase migration list` and verify that local and remote versions align for 0001–0013, 0014–0024 and PM-08/09, with no pending legacy SQL.
4. Do not run `db push`, `migration up`, or reset as part of this repair. Keep any future schema migration separate and explicitly approved.
5. Never edit `supabase_migrations.schema_migrations` directly.

```bash
supabase migration repair 0001 0002 0003 0004 0005 0006 0007 0008 0009 0010 0011 0012 0013 --status applied
supabase migration list
```

Run the command from the repository root after verifying `supabase status`/project link points to AVIO CLOUD production. Do not paste database passwords, access tokens or service-role keys into chat or GitHub. The connected Supabase tools do not expose the CLI repair operation, so this exact local command remains an owner-side step.

## Verification completed for timestamped migrations

- 0014/0015: outbox and delivery-event tables and their named indexes exist.
- 0016: `is_active_client()` has the expected pinned search path.
- 0017: all ten named RLS policies exist with the expected auth.uid() initplan expressions.
- 0018: all 16 named foreign-key indexes exist.
- 0019: both helper functions are SECURITY INVOKER with pinned search paths.
- 0020: client documents table/index and private `contracts-and-documents` bucket exist.
- 0021: all three affiliate-referral uniqueness indexes exist.
- 0022: affiliate archive columns and index exist.
- 0023: support-ticket number index and client-profile/support columns exist.
- 0024: API rate-limit table/index and SECURITY INVOKER RPC exist.
- PM-08 and PM-09 were separately applied to production and verified, as recorded in the Project Master.

These checks establish object presence and selected policy/function settings. They are not a full byte-for-byte schema equivalence proof.

## Current safe operating position

- Repository source filenames for remote versions 0014–0024 and PM-08/09 now align with the live ledger.
- Baseline 0001–0013 remains the only known ledger gap.
- No production SQL was executed during this reconciliation pass.
- No backup was run or re-enabled.
- No secrets were copied out of Vercel.
- No Vercel deployment, payment or customer email was initiated.


---

## Production ledger update — 2026-12-23

The four targeted production migrations were applied using Supabase MCP. The MCP-generated versions are now the canonical local migration filenames:

- `20261223074612_website_builder_native_extensions.sql`
- `20261223074622_resources_cms.sql`
- `20261223074632_website_enquiries.sql`
- `20261223074641_restrict_project_deliverable_client_updates.sql`

The corresponding original timestamp filenames have been removed from the active migration directory. Do not run these migrations again. Do not use `supabase db push` while the historical `0001–0013` mismatch remains unresolved; do not use `migration repair` to paper over that mismatch.
