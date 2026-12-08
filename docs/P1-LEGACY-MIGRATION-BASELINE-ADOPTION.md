# PENULISAN VNEXT — LEGACY MIGRATION BASELINE ADOPTION

**Version:** 1.0  
**Date:** 2026-12-07  
**Status:** PROPOSED — documentation only; no production mutation authorized  
**Applies to:** Supabase project `penulisan` (`vzqofmpigybhabnvtyhp`)

## 1. Decision

The search for the nine missing original migration SQL files is closed for currently accessible sources. No replacement SQL will be fabricated and no historical migration version will be replayed.

The project will recover forward reproducibility by adopting a **current-production schema baseline**. This is a new, explicitly labelled snapshot of the live schema, not a reconstruction of the missing historical migrations.

The production database and its data remain the source of truth. The nine missing versions remain recorded as:

`APPLIED / ORIGINAL SQL UNRECOVERED / DO NOT REPLAY`.

## 2. Why this is viable

Supabase's documented CLI supports:
- `supabase db dump` to export remote schema without exporting data by default;
- `supabase db pull` to create a migration from a remote schema, with an optional migration-history update;
- `supabase migration repair` to add or remove migration-history entries.

For this project, use **schema dump first**, not an unreviewed `db pull`. The dump is an export artifact and does not itself change the remote migration ledger. The exact CLI version and command flags must be checked with `supabase --help` and `supabase db dump --help` before execution.

References:
- https://supabase.com/docs/reference/cli/supabase-db-dump
- https://supabase.com/docs/reference/cli/supabase-db-pull
- https://supabase.com/docs/reference/cli/supabase-migration-repair
- https://supabase.com/docs/guides/local-development/cli-workflows

## 3. Adoption workflow

### Step A — Capture the live schema, without data

1. Use a trusted local workstation or controlled CI runner with Supabase CLI and Docker available.
2. Link the CLI to the existing project using the authenticated Supabase CLI flow. Do not put database passwords or access tokens in Git.
3. Export a schema-only dump to a clearly named baseline artifact, for example:
   `supabase/baseline/2026-12-07-production-schema.sql`.
4. Do not include production table data, auth user data, MCP tokens, logs, or manuscript content.
5. Capture customizations in managed schemas (if any) separately; the standard dump excludes Supabase-managed schemas such as `auth` and `storage`.
6. Record the CLI version, PostgreSQL version, capture timestamp, source project ref, artifact SHA-256, and any excluded schemas.

**Important:** the current catalog inventory gathered through read-only SQL is evidence for review, but it is not a substitute for a complete schema dump.

### Step B — Review and normalize the baseline

Review the exported SQL for:
- tables, columns, defaults, generated expressions and identity;
- primary, foreign, unique and check constraints;
- indexes;
- RLS enablement, policies and grants;
- functions, triggers and views;
- extensions and extension dependencies;
- ownership and role statements;
- accidental data, credentials, secrets, or environment-specific statements.

Do not silently strip security-relevant grants or policies. Any required adjustment must be recorded and independently reviewed.

### Step C — Build a clean local migration chain

1. Generate a new migration filename using the installed CLI's `supabase migration new` command. Its version must be later than the latest currently applied production version, `20261207100709`.
2. Place the reviewed current-state schema in this new **baseline adoption migration**.
3. Preserve the existing 11-version historical register as a separate audit record.
4. Once the baseline is verified to include the effects of the two recovered snapshot migrations, archive those two historical SQL files outside the active migration directory. Do not delete their provenance records.
5. Keep the nine unrecovered versions out of the active migration chain; do not invent their contents.
6. Rebuild a fresh local PostgreSQL 17/Supabase environment from the baseline and verify the resulting catalog against the captured production inventory.

The baseline migration is intended to initialize a clean local database. It is **not** to be executed against the already-populated production database.

### Step D — Reconcile the remote migration ledger

Only after the baseline has been reviewed and a clean local rebuild has passed:

1. Compare the baseline artifact with the live production catalog and confirm that it describes the existing state.
2. Prepare a separate change record explaining the purpose and exact version of the adoption baseline.
3. With explicit author approval immediately before execution, use Supabase's migration-history repair mechanism to add the baseline version as already applied. This is a metadata-only ledger adoption; it must not execute the baseline DDL.
4. Verify that all original 11 production migration records remain unchanged and that the new baseline version is present.
5. Never mark any of the nine missing historical versions as reverted, never remove their ledger entries, and never edit the production migration history to disguise the source gap.

**Approval gate:** Step D is a production metadata mutation. This document does not authorize it.

### Step E — Resume normal forward migrations

After the baseline is adopted:
- all new schema changes receive a newly generated migration version after the baseline;
- every migration is reviewed, tested on a clean local database, and checked against the live schema;
- no migration is applied twice;
- one production migration is applied per approved task;
- post-change catalog and application verification is mandatory;
- rollback or forward-recovery notes are required before execution.

## 4. Current production evidence

Read-only revalidation on 2026-12-07 observed:
- PostgreSQL 17.12; project status `ACTIVE_HEALTHY`;
- 15 projects, 1,449 documents, 307 sections, 55 trash items;
- 11 applied migration records;
- nine original SQL sources unrecovered and two snapshot migration SQL files present in the repository;
- RLS enabled on all nine public application tables;
- snapshot header, item and capture RPC objects exist, with zero snapshot records at capture time.

These are point-in-time facts and must be refreshed before any production operation.

## 5. Explicit exclusions

This adoption plan does not:
- reconstruct or claim to recover the nine missing historical SQL files;
- replay any of the 11 applied migration versions;
- reset, truncate, overwrite, or seed production data;
- export manuscript content or user records into Git;
- create a paid Supabase development branch;
- modify production tables, policies, indexes, functions, triggers, Auth settings, Edge Functions, or Netlify settings;
- authorize the migration-history repair step or any production cutover.

## 6. Acceptance gates

- [ ] Schema-only baseline dump captured from the live project.
- [ ] Dump reviewed for complete application-schema coverage and absence of private data/secrets.
- [ ] Managed-schema customizations separately assessed.
- [ ] Baseline migration version generated by the Supabase CLI and later than `20261207100709`.
- [ ] Historical migration register retained unchanged.
- [ ] Two recovered snapshot SQL files archived with provenance after their effects are confirmed in the baseline.
- [ ] Nine missing migrations remain explicitly classified as applied/source-unrecovered.
- [ ] Clean local rebuild succeeds on PostgreSQL 17.
- [ ] Local catalog matches the captured production schema for the agreed scope.
- [ ] Migration-history adoption reviewed and explicitly approved before any production metadata mutation.
- [ ] A forward-only migration workflow and CI guard pass.
- [ ] No production DDL or data mutation occurs during baseline adoption.

## 7. Immediate next task

**P1 Task 02 — Capture and review the schema-only production baseline.**

This task must begin with CLI availability/version checks and a schema-only export. It must not use `db pull` or migration repair until the generated artifact and exact side effects are reviewed.