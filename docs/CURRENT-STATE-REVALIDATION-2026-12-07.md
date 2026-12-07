# PENULISAN VNEXT — CURRENT STATE REVALIDATION

**Date:** 7 December 2026  
**Purpose:** Reconcile the initial P0 audit with the current live state  
**Method:** GitHub repository reads and Supabase read-only inspection

## 1. GitHub

Repository: klery6959-dot/penulisan-vnext

Observed branches:
- main — 3e8a996455f9b754ac290eeb8c1a0f7087196408
- deploy/v23-project-snapshot — 3ede164b12bd1c6c967215da33b458ada6b93598
- vnext/p0-preparation-safety — 1026f451df4cd90eb33a009742f3592e2a5258cd
- vnext/p1-design-baseline — created for this design update

The main branch contains the V23 frontend and Project Snapshot UI assets. The P0 branch contains the baseline audit, execution log, snapshot design, and the two snapshot migrations. The P0 documentation is not currently part of main.

## 2. Supabase live state

Project: penulisan (vzqofmpigybhabnvtyhp)  
Status: ACTIVE_HEALTHY  
PostgreSQL: 17.12  
Region: ap-southeast-1

| Table | Current rows |
|---|---:|
| projects | 15 |
| documents | 1,449 |
| sections | 307 |
| trash_items | 55 |
| mcp_tokens | 2 |
| mcp_log | 1,956 |
| project_audit_records | 0 |
| project_snapshots | 0 |
| project_snapshot_items | 0 |

Counts differ from earlier P0 baseline figures because the library changed after the initial audit. These values are point-in-time observations, not fixed constants.

Migrations currently recorded:
- 20261126093318 init_penulisan
- 20261128102954 add_manual_order_position
- 20261128112555 fasa_a1_sections_rebuild
- 20261128112608 fasa_a2_columns_triggers
- 20261128112907 fasa_b1_trash_items
- 20261129103542 fasa_d1_drop_deleted_at
- 20261129103740 fasa_d2_token_hash_and_log
- 20261202121158 create_project_audit_records
- 20261207092127 p0_index_project_audit_record_foreign_keys
- 20261207094953 create_project_snapshots_v1
- 20261207100709 create_capture_project_snapshot_v1_rpc

## 3. Current MCP Edge Function

Function: mcp  
Status: ACTIVE  
Version: 6  
verify_jwt: false  
Authentication: custom token hash lookup in mcp_tokens; service-role key used server-side.

Confirmed issues from source:
- token is accepted in query string as well as headers;
- wildcard CORS;
- native MCP tools/call does not enforce destructive confirmation before invoking a destructive tool;
- direct GET can invoke non-destructive write tools;
- direct and JSON-RPC response contracts differ;
- rate limiting and tool scopes need an explicit design.

No Edge Function change was made during this audit.

## 4. Supabase advisors

Current issue scan:
- Warning: leaked password protection disabled.
- Info: one FK in project_snapshot_items lacks a covering index.
- Info: project_snapshots_user_created_idx currently unused because no real snapshots exist.

No Auth setting, production table, policy, index, trigger, RPC, or Edge Function was changed during this revalidation.

## 5. Snapshot status

The schema and capture RPC are deployed. The UI is in the main branch. User confirms preview access, login, and successful reading of existing database data. No actual snapshot header or item has yet been created. Therefore Create Snapshot runtime, manifest verification against a real record, and restore remain unverified.

## 6. Release safety

This document is read-only evidence. No production mutation is authorized by it. New development requires an isolated environment. A previous Supabase development-branch quote was USD 0.01344/hour and the user declined that cost at the time; renewed approval is required before creating a paid branch.
