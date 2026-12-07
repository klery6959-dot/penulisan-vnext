# P1 — Applied Migration Source Reconciliation Register

**Captured:** 2026-12-07  
**Production project:** `penulisan` (`vzqofmpigybhabnvtyhp`)  
**Repository:** `klery6959-dot/penulisan-vnext`  
**Branch inspected:** `vnext/p1-design-baseline`

## 1. Result

Supabase reports **11 applied migrations**. The repository branch's `supabase/migrations/` directory contains **2 SQL files**, both matching the final two production migration records.

**Source coverage: 2/11. Nine applied migrations are not traceable to SQL files in this branch.**

This is a repository traceability gap. It does not mean those migrations are unapplied or that production should be changed.

## 2. Reconciliation table

| Applied version | Migration name | Matching SQL file in branch | Result |
|---|---|---|---|
| 20261126093318 | init_penulisan | — | MISSING SOURCE |
| 20261128102954 | add_manual_order_position | — | MISSING SOURCE |
| 20261128112555 | fasa_a1_sections_rebuild | — | MISSING SOURCE |
| 20261128112608 | fasa_a2_columns_triggers | — | MISSING SOURCE |
| 20261128112907 | fasa_b1_trash_items | — | MISSING SOURCE |
| 20261129103542 | fasa_d1_drop_deleted_at | — | MISSING SOURCE |
| 20261129103740 | fasa_d2_token_hash_and_log | — | MISSING SOURCE |
| 20261202121158 | create_project_audit_records | — | MISSING SOURCE |
| 20261207092127 | p0_index_project_audit_record_foreign_keys | — | MISSING SOURCE |
| 20261207094953 | create_project_snapshots_v1 | `supabase/migrations/20261207094953_create_project_snapshots_v1.sql` | FOUND |
| 20261207100709 | create_capture_project_snapshot_v1_rpc | `supabase/migrations/20261207100709_create_capture_project_snapshot_v1_rpc.sql` | FOUND |

## 3. Verified GitHub source metadata

| File | Git blob SHA |
|---|---|
| `20261207094953_create_project_snapshots_v1.sql` | `ba37dc4a08f1b959685c432b57cd4a5423975d42` |
| `20261207100709_create_capture_project_snapshot_v1_rpc.sql` | `e8214351656c4db9d51a1baf57425aaa492fe746` |

The two files are present in the inspected branch and correspond to migrations already present in production history. They must not be applied again to production.

## 4. Required reconciliation work

1. Recover the exact original SQL for the nine missing versions from trusted historical sources: previous branches, commits, migration artifacts or verified backups.
2. Compare each recovered file with the live production schema and the historical migration intent.
3. Preserve original version numbers and names. Do not fabricate replacement SQL from the current schema.
4. Record source provenance and Git blob SHA for each recovered file.
5. Where exact original SQL cannot be recovered, record the migration as **applied / source unrecovered** and prepare a separately reviewed reconstruction note. Do not present reconstructed SQL as the original migration.
6. Add a static repository check that compares the applied migration register with files in `supabase/migrations/` and fails on missing, duplicate or malformed versioned filenames.
7. Add deployment safeguards so an already-applied production migration cannot be automatically replayed.

## 5. Production safety rules

- The production migration history is authoritative for whether a version has been applied.
- Never rerun any of the 11 versions listed here against the current production project.
- Never use `CREATE TABLE IF NOT EXISTS` or similar idempotent DDL as a substitute for source reconciliation.
- Never reset, repair or rewrite `supabase_migrations.schema_migrations` to make repository state appear consistent.
- A recovered SQL file is for source control and audit traceability only when its version is already applied.
- Any new schema change must use a new migration version, pass review and have its own explicit production execution authorization.

## 6. Exit criteria

- [ ] Original SQL source recovered or explicitly classified as unrecovered for all 11 versions.
- [ ] Each source file has a verified provenance record and blob SHA.
- [ ] Static migration validation passes.
- [ ] Production applied-version guard is documented and tested without applying DDL.
- [ ] No applied migration was replayed during reconciliation.
