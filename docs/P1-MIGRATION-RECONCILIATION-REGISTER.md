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


## 7. Source-hunting results — 2026-12-07

The following source locations were checked. No original SQL file was recovered for the nine missing versions.

### 7.1 Git branches and complete repository trees

All four repository branches were inspected by recursive Git tree:

- `main` — no SQL migration files.
- `deploy/v23-project-snapshot` — no SQL migration files.
- `vnext/p0-preparation-safety` — only the two Project Snapshot SQL files listed above.
- `vnext/p1-design-baseline` — the same two Project Snapshot SQL files; the remaining SQL-related paths are documentation only.

The P0 branch contains 15 commits and the P1 branch contains 34 commits at the time of inspection. Their complete trees contain no additional original migration SQL for the nine missing versions.

### 7.2 Git history and repository search

The repository commit history was inspected on all available branches. Exact-name searches for the nine missing migration filenames did not locate matching source files in this repository.

The P0 commit `ae583d6bd792b56d5a44379b2833bc5e60d00ed8` adds only `docs/P0-PRODUCTION-EXECUTION-LOG.md`. It documents that migration `20261207092127 — p0_index_project_audit_record_foreign_keys` was applied and records the two resulting index names:

- `project_audit_records_project_id_idx`
- `project_audit_records_user_id_idx`

That document is evidence of the reported production change and its intended effects, but it does **not** contain the original SQL statement. The original migration file therefore remains unrecovered.

The P0 baseline document records the initial migration history ending at `create_project_audit_records`, but it does not include the original DDL for that migration.

### 7.3 Uploaded archives and local project files

The three available V23 ZIP archives were inspected. They contain frontend files (`index.html`, `fx.js`, `sw.js`, `manifest.json`, icons, and in the deployment archive Netlify configuration files). None contains a `supabase/migrations/` directory or SQL migration source.

The current project Library search did not locate Penulisan migration SQL. A file named `supabase-schema.sql` was returned, but its content identifies it as the separate **STORYVAULT** schema with `storyvault_projects`; it is not a Penulisan migration and was excluded.

### 7.4 Revised classification

| Versions | Source-search conclusion |
|---|---|
| 20261126093318 through 20261129103740 (7 versions) | Applied in production; original SQL not located in inspected repository branches, commits, uploaded archives or relevant Library results |
| 20261202121158 | Applied in production; P0 documentation refers to the resulting table and later audit, but original DDL not located |
| 20261207092127 | Applied in production; P0 execution log records resulting index names and effects, but original SQL not located |
| 20261207094953 and 20261207100709 | Original SQL files found and blob SHAs verified |

**Conclusion:** source hunting is exhausted for the currently accessible sources, not globally proven impossible. The nine migrations must remain classified as **APPLIED / ORIGINAL SQL UNRECOVERED** until a trusted historical backup, developer workstation, original Supabase CLI project directory, or another repository/export is supplied.

Do not derive replacement files from the current database catalog, P0 execution log, or later design documentation. Do not alter production migration history.
