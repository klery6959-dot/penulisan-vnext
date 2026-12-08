# P1 — Production Baseline

**Captured:** 2026-12-07  
**Target:** Supabase project `penulisan` (`vzqofmpigybhabnvtyhp`)  
**Method:** Read-only Supabase project, migration, table, catalog and issue inspection  
**Status:** Baseline captured; migration source reconciliation incomplete

## 1. Environment

| Property | Observed value |
|---|---|
| Project status | ACTIVE_HEALTHY |
| PostgreSQL | 17.12.0.002 (engine 17) |
| Region | ap-southeast-1 |
| Public tables | 9 |
| RLS | Enabled on all 9 public tables |
| Applied migration records | 11 |

This is a point-in-time production baseline. Re-capture before every production change. Do not treat row counts as constants.

## 2. Data inventory

| Public table | Rows observed |
|---|---:|
| projects | 15 |
| documents | 1,449 |
| sections | 307 |
| trash_items | 55 |
| mcp_tokens | 2 |
| mcp_log | 1,955 by SQL count; 1,956 in adjacent table-list response |
| project_audit_records | 0 |
| project_snapshots | 0 |
| project_snapshot_items | 0 |

Sum of `documents.words`: **1,940,890**.

The one-row mcp_log discrepancy is consistent with a write occurring between separate read-only inspection calls. For volatile operational tables, record the query timestamp and use one SQL statement for the authoritative count.

No snapshot header, snapshot item, or project audit record existed at the time of the SQL count.

## 3. RLS policy inventory

All policies below target `authenticated`; owner checks use `auth.uid()`.

| Table | Policy model |
|---|---|
| projects | ALL, own user_id |
| documents | ALL, own user_id |
| sections | ALL, own user_id |
| trash_items | ALL, own user_id |
| mcp_tokens | ALL, own user_id |
| mcp_log | SELECT own user_id |
| project_audit_records | SELECT/INSERT/UPDATE/DELETE own row and owned parent project |
| project_snapshots | SELECT/DELETE own; INSERT only for an owned source project; UPDATE own row while status is building |
| project_snapshot_items | SELECT own; INSERT only while parent snapshot is owned and building |

RLS is enabled on every public table returned by the production table inspection. This inventory is not a substitute for role-based negative tests of every command and relationship.

## 4. Functions and triggers

Public functions observed:

- `capture_project_snapshot_v1(uuid)` — SECURITY INVOKER
- `count_words(text)`
- `documents_before_write()`
- `mcp_tokens_before_insert()`
- `project_snapshots_guard_update()`
- `projects_before_write()`
- `sections_before_write()`

All seven observed public functions reported `SECURITY DEFINER = false`.

Trigger functions are attached to documents, mcp_tokens, project_snapshots, projects and sections. The catalog query returned multiple event rows for some multi-event triggers; the distinct trigger names are the authoritative unit.

## 5. Index and advisor findings

The production catalog contains primary-key and supporting indexes across all nine tables, including:

- `project_audit_records_project_id_idx`
- `project_audit_records_user_id_idx`
- `project_snapshots_user_created_idx`
- `project_snapshots_source_project_idx`
- `project_snapshot_items_user_snapshot_idx`

Current Supabase issue scan:

| Finding | Severity | Status |
|---|---|---|
| Leaked Password Protection Disabled | Warning / security | Open; no Auth setting changed |
| Unindexed FK on project_snapshot_items snapshot-owner FK | Info / performance | Open |
| project_snapshots_user_created_idx unused | Info / performance | Open; no real snapshot rows exist |

Do not drop or alter indexes solely because an index is currently unused. Reassess after real workload exists.

## 6. Snapshot integrity risk — release blocker for treating snapshots as trusted backups

The current `project_snapshots_update_own_building` policy permits an authenticated owner to update their own row while it is building. The role has UPDATE table permission. The guard trigger prevents identity-field changes and requires a non-null manifest digest and captured timestamp before accepting completed status, but it does not independently recompute the item hashes or manifest digest.

Therefore, a completed status is not, by itself, proof that the stored snapshot payload was integrity-verified. This is an integrity-control gap, not evidence of cross-user access.

Before snapshots are treated as verified backups, harden the state transition so clients cannot mark a snapshot completed directly; completion must be performed only through a controlled path that verifies all item hashes and the canonical manifest. This is a future change requiring its own reviewed migration and explicit execution step.

## 7. Change-control constraints

- This baseline was captured read-only.
- No production DDL, DML, policy, grant, trigger, function, index, Auth setting or Edge Function was changed.
- Do not replay any migration already present in `supabase_migrations.schema_migrations`.
- Do not infer that a missing SQL file means its migration was not applied.
- No destructive rollback is authorized by this baseline.
- Any production mutation requires a reviewed SQL diff, preconditions, expected effects, verification query, recovery plan and explicit approval for destructive/data-transforming/security-sensitive changes.

## 8. Evidence limitations

The Supabase migration API supplied version/name records, while the GitHub target branch currently contains only two SQL migration files. Nine applied migration records have no matching SQL file in the target branch migration directory. See `P1-MIGRATION-RECONCILIATION-REGISTER.md`.

The baseline does not claim that the current application build, MCP Edge Function or snapshot restore workflow has passed end-to-end testing.


## 9. Expanded migration-source search

A subsequent source hunt inspected all four repository branches and their complete Git trees, repository commit history, exact migration-name searches, the three available V23 ZIP archives, and relevant Project Library search results.

Only the two snapshot migration SQL files are present in repository trees. The uploaded V23 archives contain frontend assets/configuration only. A Library file named `supabase-schema.sql` was excluded because its contents identify a separate STORYVAULT schema, not Penulisan.

The P0 execution log documents the applied 20261207092127 index migration and names its two resulting indexes, but does not preserve the original SQL. The other eight missing migrations likewise have no original SQL source in the inspected locations.

The nine migrations remain **APPLIED / ORIGINAL SQL UNRECOVERED**. This conclusion is limited to the sources accessible during this audit; a developer workstation, old repository, CLI working directory, or trusted backup may still contain originals.
