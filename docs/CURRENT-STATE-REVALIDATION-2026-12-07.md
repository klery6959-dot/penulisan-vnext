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

This document records read-only evidence and does not itself authorize a production mutation.

**Decision update — 7 December 2026:** the user explicitly chose not to use a Supabase Development Branch. VNext database/schema changes are to be applied directly to the existing production project. No paid development branch or separate development database is required. The earlier hourly cost quote and prior decision not to incur that cost are historical context only and are superseded by this delivery approach.

Direct production work must use a fresh baseline before each task, exact migration/code review, one change at a time, preconditions, immediate post-change verification, rollback or forward-recovery notes, and explicit approval for destructive/data-transforming/security-sensitive operations. Use rollback-contained probes and synthetic or explicitly designated test data; do not leave test records or credentials in production.

## 7. Netlify contributor verification

Site: `assenik` (`f80f3998-03a6-4d58-9096-95c20601248b`)  
Team: `offcialgun’s team` — Free plan; one team member; current connected account role reported as Owner.

The Deploy Preview for PR #2 (deploy `6b16a4c67a4149d614a8f35c`, branch `vnext/p1-design-baseline`, committer `klery6959-dot`) was blocked with: `Build blocked: Unrecognized Git contributor. This plan allows only verified account members to push to private repos.` The deploy metadata marks this as a strict contributor-verification failure, not an application build/test failure.

Netlify's documented resolution is to associate the Git committer with a Netlify team account: match the author to an existing team member if their Git provider account is connected, or approve/add the committer as a Git Contributor if the current plan exposes that option. Team-wide auto-approval for non-team-member deploy requests is another documented setting, but availability and billing depend on plan. Do not assume a project-level Untrusted Deploys setting fixes this private-repository Deploy Request Policy.

No Netlify team setting was changed during this revalidation.

## 8. GitHub account connection recheck — 7 December 2026

A fresh read of the authenticated Netlify user now reports `connected_accounts.github = klery6959-dot`. The authenticated GitHub connector also reports login `klery6959-dot` and GitHub user ID `343621406`. The Netlify user remains the Owner of `offcialgun’s team`.

The latest observed failed Deploy Preview attempts were created at 12:33 UTC and still show the previous strict contributor-verification error. Their existing `error` states do not establish whether a deployment triggered after the account-link change will pass. The branch head at the time of this recheck is commit `4c84e33dd1f8283e39e5c7e1300ef8771cef8c04`.

**Next verification:** a new commit pushed after the GitHub account connection must trigger a fresh Deploy Preview. Confirm that the new deploy is accepted and reaches `building` or `ready`; if it still fails with contributor verification, escalate to Netlify Support with the team ID, site ID, deploy ID, and connected-account evidence. No production deploy or merge to `main` is authorized by this check.
