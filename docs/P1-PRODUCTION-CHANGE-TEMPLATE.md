# P1 — Production Change-Control Record

> Copy this template for every proposed production database, Auth, Storage, RLS, RPC, trigger, index or Edge Function change. A completed template is a review artifact, not execution authorization.

## 1. Change identity

- Change ID:
- Date:
- Owner:
- Supabase project/ref:
- Target component:
- Migration version (if applicable):
- Related PR/commit:
- Change category: additive / data migration / security / destructive / configuration

## 2. Objective and scope

- Problem being solved:
- Expected user-visible result:
- In-scope objects:
- Explicitly out-of-scope objects:
- Data affected:

## 3. Preconditions / fresh baseline

- [ ] Project status is ACTIVE_HEALTHY.
- [ ] Current applied migration history captured.
- [ ] Current table row counts captured.
- [ ] Relevant schema, constraints, indexes, grants, RLS policies, functions and triggers captured.
- [ ] Application and Edge Function compatibility checked.
- [ ] Existing backup/recovery path verified for the affected data.
- [ ] No conflicting deployment or migration is running.
- [ ] All applied migration versions are excluded from execution.

Baseline evidence / timestamp:

## 4. SQL and implementation review

- Migration file:
- Full SQL diff reviewed:
- Dependencies and lock order:
- RLS / privilege impact:
- Locking and runtime impact:
- Data transformation details:
- Idempotency / retry behavior:
- Secrets or personal data exposure review:
- Static checks and test results:

## 5. Expected effects

| Object | Before | Expected after | Verification query |
|---|---|---|---|
| | | | |

Expected row-count impact:
Expected index/constraint/policy/function/trigger impact:
Expected application compatibility impact:

## 6. Execution plan

- Exact approved command or migration:
- Execution order:
- Stop conditions:
- Maximum acceptable execution time:
- Operator confirmation required immediately before execution:

## 7. Post-change verification

- [ ] Migration history contains exactly the new version.
- [ ] Schema/catalog matches the reviewed diff.
- [ ] RLS and grants match intended access.
- [ ] Positive owner-path test passes.
- [ ] Negative cross-owner test passes.
- [ ] Row counts and data integrity checks pass.
- [ ] Application smoke test passes.
- [ ] Logs and Supabase issue scan reviewed.
- [ ] No unexpected test data or credentials remain.

Evidence / results:

## 8. Recovery plan

- Recovery type: transaction rollback / forward fix / application rollback / restore
- Exact recovery steps:
- Data-loss risk:
- Recovery preconditions:
- Verification after recovery:
- Destructive cleanup (if any) requires separate explicit approval.

## 9. Decision and authorization

- Review result: pending / approved / rejected
- Reviewer:
- User authorization for production execution: not granted / granted
- Authorization scope:
- Authorization timestamp:

**Execution rule:** do not run a production mutation while the review result is pending, or when the authorization does not explicitly cover the exact change.
