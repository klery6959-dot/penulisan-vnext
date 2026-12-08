# P0.1 — get_document Empty Result: Audit & Controlled Fix

**Date:** 8 December 2026  
**Status:** IMPLEMENTED ON BRANCH — UNIT TESTS PASS — PRODUCTION DEPLOYMENT NOT PERFORMED  
**Repository:** `klery6959-dot/penulisan-vnext`  
**Branch:** `fix/p0-1-get-document-output-shape`  
**Production Supabase project:** `vzqofmpigybhabnvtyhp`  
**Function:** `mcp`, deployed version 7 at audit start

## 1. Objective and safety boundary

Investigate why the P.vnext `get_document` tool returns an empty object while `list_documents` and `export_project` work. Prepare a narrow, reversible response-shape correction and regression tests.

**Safety boundary:** no manuscript document, project, section, snapshot, trash item, or database row was created, updated, moved, or deleted during this investigation. All live database operations used for diagnosis were read-only SELECTs and existing read-only MCP calls.

## 2. Reproduction

Project: Penulisan VNext  
Project ID: `4ad12bbb-3139-4fcb-8194-0deecaec65b7`

A valid document ID was tested repeatedly:
- `23d14141-3305-4637-9a64-1d9602f718b1`
- `27ba51b5-b9d6-4048-ab09-6615b8cde93f`
- `644da019-932b-452b-bfe2-610d990530ab`

| Operation | Observed result |
|---|---|
| `get_document` on each valid ID | Connector returned `{}` |
| `list_documents` | Returned five document metadata records, including the tested IDs |
| `export_project` | Returned five Markdown files with complete content |
| `get_document` with all-zero UUID | Returned the expected `Tidak dijumpai` error |

For the original test document, `list_documents` reported version 1 and the expected title. A read-only SQL query confirmed that the row exists, belongs to the same project, has version 1, and has 5,518 characters in its content column. `export_project` returned the matching Markdown file with exactly 5,518 characters.

This rules out a missing source row and shows that the underlying document content is available through the existing export path.

## 3. Source inspection

The deployed Supabase Edge Function source was retrieved directly from the live project.

- Deployed function version: `7`
- Deployed source SHA-256: `e8a458fbb5fdc08d2867678b66411f08a98c0b24f1a69b06b7678f8cccf0c5d9`
- Source file: `index.ts`
- Source size: approximately 55.9 KB

The deployed `get_document` handler currently returns:

```ts
{ ...brief(d), content: d.content, read_minutes: readMin(w) }
```

The MCP JSON-RPC handler then serializes the tool value into a protocol `content` text block:

```ts
result: {
  content: [{ type: "text", text: JSON.stringify(out) }]
}
```

### Diagnosis

**High-confidence source-level diagnosis:** the application result uses a top-level property named `content`, which collides conceptually with the reserved `content` field used by MCP `CallToolResult`. The current connector appears to normalize this result to an empty object.

The comparison supports this diagnosis:
- `list_documents` returns an array and has no top-level application `content` field.
- `export_project` returns `story`, `zip_name`, and `files`; each file's `content` is nested inside the `files` array.
- `get_document` uniquely returns Markdown under a top-level `content` key.

**Evidence limitation:** the connector does not expose the raw HTTP/MCP response body to this audit. The source-level collision is strongly indicated, but the connector's internal normalization behavior has not been independently inspected. Therefore the diagnosis remains high-confidence, not proven beyond doubt, until the deployed fix passes a live connector regression test.

## 4. Controlled code correction

The patch changes only the `get_document` response shape:

- Old field: top-level `content`
- New field: top-level `markdown`
- Existing metadata fields remain at the top level.
- `read_minutes` remains unchanged.
- The helper defensively strips a legacy `content` property from the summary object.
- The tool description explicitly documents the `markdown` field.

New helper:
`supabase/functions/mcp/document-result.mjs`

Updated Edge Function:
`supabase/functions/mcp/index.ts`

No database migration is required. No manuscript write path is touched. The patch is isolated on its own branch and is not deployed to production yet.

## 5. Regression tests

Test file:
`tests/get-document-result.test.mjs`

Tests cover:
1. Full Markdown is returned exactly under `markdown`; metadata and version are retained; no top-level `content` field exists.
2. MCP text-block serialization and JSON parsing preserve the Markdown, including Unicode and line breaks, without confusing it with protocol content blocks.
3. A legacy summary `content` field is stripped defensively.

Local command:

```sh
node --test tests/get-document-result.test.mjs
```

Local result:
- 3 tests
- 3 passed
- 0 failed

A GitHub Actions workflow is included to run the same regression test on pushes and pull requests.

### Verification still required

After review and deployment, invoke `get_document` through the actual P.vnext connector for:
- the original 5,518-character document;
- a second document with a different section/version;
- a short document and a long document;
- a non-existent ID (must still return a clear not-found error).

Compare each result with `list_documents` metadata and the corresponding `export_project` file. Confirm the exact Markdown, version, title, section and reading time. Do not mark P0.1 VERIFIED until this live connector test passes.

## 6. Change-control record

### CHG-20261208-003 — get_document response-shape correction

- **Status:** IMPLEMENTED ON BRANCH; NOT DEPLOYED
- **Target:** Supabase Edge Function `mcp`
- **Pre-change evidence:** reproduction table above; read-only database row metadata; live version 7 source inspection.
- **Baseline source SHA-256:** `e8a458fbb5fdc08d2867678b66411f08a98c0b24f1a69b06b7678f8cccf0c5d9`
- **Branch:** `fix/p0-1-get-document-output-shape`
- **Files changed:** `supabase/functions/mcp/index.ts`, `supabase/functions/mcp/document-result.mjs`, `tests/get-document-result.test.mjs`, `.github/workflows/get-document-result.yml`, this audit record.
- **Data impact:** none; no manuscript or database mutation.
- **Tests:** 3/3 local Node regression tests passed.
- **Deployment:** not performed. Production function remains version 7.
- **Rollback:** redeploy the exact preserved version 7 source if a later deployment fails; no database rollback is needed because this patch adds no migration.
- **Remaining risk:** connector parser hypothesis must be confirmed with a live post-deployment test; the output field changes from `content` to `markdown`.
- **Next task:** review PR, deploy one Edge Function revision only after review, then run live P.vnext regression tests and append results.

## 7. Current conclusion

The issue is reproducible. The source record exists and its Markdown is retrievable through export. The most likely defect is a top-level `content` field collision between the application result and MCP's protocol result shape. A narrow response-shape patch and three regression tests have been prepared. Production remains unchanged until the patch is reviewed and the live connector can be tested.


## 8. CI verification addendum — 8 December 2026

- GitHub Actions workflow: `get-document-result-contract`
- Run ID: `47968085548`
- Initial run: `47968085548` on commit `e24df986d47f9476169dcc377e4b51f0a670f269` — passed.
- Latest run: `47968174109` on commit `082b9f59d21b8adac351cf1951e007725d455df9` — passed.
- Job `regression`: completed successfully in both runs.
- Step `Run get_document result-shape regression tests`: completed successfully in both runs.
- Conclusion: **latest CI PASS**.

This verifies the response-shape unit/contract tests on GitHub Actions. It does not yet verify the live P.vnext connector after deployment. Production Edge Function remains version 7 and unchanged.


## 9. PR #5 code review — 8 December 2026

**Reviewed head:** `b944c0fd2f9124e9ad7d4dcdf027ed2dcb45120e`  
**PR:** #5 — open, draft, not merged  
**Review outcome:** NARROW PATCH — NO UNRELATED RUNTIME DIFF FOUND — LIVE ACCEPTANCE PENDING

### 9.1 Complete change inventory

The PR changes five files:
1. `.github/workflows/get-document-result.yml` — Node 22 regression workflow.
2. `docs/P0-1-GET-DOCUMENT-AUDIT.md` — audit and change-control record.
3. `supabase/functions/mcp/document-result.mjs` — pure output-shape helper.
4. `supabase/functions/mcp/index.ts` — tracked production Edge Function baseline plus the targeted `get_document` change.
5. `tests/get-document-result.test.mjs` — three unit/serialization tests.

The repository's `main` branch did not contain `supabase/functions/mcp/index.ts`; therefore GitHub reports the full 844-line function as an addition (not as a small textual diff). This is intentional baseline capture, not 844 lines of newly introduced runtime behavior.

### 9.2 Production baseline parity

The live Supabase function was re-read during review:
- Production function: `mcp`, version 7, ACTIVE.
- `verify_jwt=false` (must be preserved when deploying).
- Live source SHA-256: `e8a458fbb5fdc08d2867678b66411f08a98c0b24f1a69b06b7678f8cccf0c5d9`.
- Live source: 844 lines, 55,912 characters.

The branch `index.ts` was compared directly with the retrieved live source. After removing the new helper import and isolating the `get_document` tool block, **all remaining source text is identical**. The only runtime changes are:
- import `buildDocumentReadResult`;
- update the `get_document` description to document the `markdown` field;
- replace the top-level result field `content` with the helper result containing `markdown` and the same `read_minutes`.

No other tool handler, SQL query, authorization path, destructive guard, token handling, logging behavior, CORS rule, or database operation differs from production v7 in this PR.

### 9.3 Test and CI review

Code-change workflow run:
- Run ID: `47968248903` (run #4), commit `b944c0fd2f9124e9ad7d4dcdf027ed2dcb45120e` — success.
- Documentation/review-record workflow run: `47969320756` (run #5), commit `b95854848b67bf06c7fb3b73a96d8d1fa1b9a86c` — success.
- Workflow: `get-document-result-contract`.
- Job `regression`: success in both runs.
- Checkout, Node 22 setup, and `node --test tests/get-document-result.test.mjs`: all completed successfully.

The tests cover helper output, Unicode/newline preservation through a synthetic MCP text-block serialization, and removal of a legacy summary `content` key.

**Test limitation:** these are helper-level/unit tests. The synthetic wire test does not execute the production MCP handler or the private P.vnext connector's normalization code. It therefore does not prove the connector-collision diagnosis or replace the post-deployment live connector test.

### 9.4 Compatibility and remaining risks

- The `get_document` application field changes from `content` to `markdown`. This also changes the result returned by the Edge Function's direct/manual mode because both modes share the same handler. Consumers expecting the old field must migrate to `markdown`.
- The top-level `content` collision remains a high-confidence diagnosis, not a proven connector-internal root cause. The connector's raw response/normalizer is not exposed.
- CI passing confirms the helper contract, not Edge Function deployment compatibility or live connector behavior.
- No database migration is included or required by this patch.

### 9.5 Review conclusion

No unrelated runtime changes or baseline drift were found. The source capture is an exact production-v7 baseline outside the intended `get_document` block. The patch is appropriately narrow at runtime and CI is green. **Do not mark P0.1 VERIFIED yet.** Keep PR #5 draft/unmerged until the change is accepted and the live connector test below passes.

## 10. Controlled deployment and live connector runbook

**Deployment authorization:** NOT GRANTED / NOT PERFORMED in this review. The steps below are prepared only.

### Gate A — before deployment

1. Review and merge PR #5 through the repository's normal approval process. Do not deploy an unreviewed or unmerged branch by accident.
2. Confirm the exact merged commit and confirm CI is green on that commit.
3. Re-fetch production Edge Function `mcp`; confirm it is still version 7 with SHA-256 `e8a458fbb5fdc08d2867678b66411f08a98c0b24f1a69b06b7678f8cccf0c5d9`.
4. Preserve the exact version-7 `index.ts` as the rollback source. Do not expose or copy any secret/token values into GitHub.
5. Confirm the deployment bundle contains only `index.ts` and `document-result.mjs`; there is no SQL migration.
6. Preserve the existing function setting `verify_jwt=false`. Do not change authentication settings, secrets, CORS or token policy as part of P0.1.

### Gate B — one-function deployment

Deploy exactly one Supabase Edge Function:
- Project: `vzqofmpigybhabnvtyhp`.
- Function: `mcp`.
- Entrypoint: `index.ts`.
- Files: merged `index.ts` and `document-result.mjs`.
- JWT verification: `false`, matching production v7.
- Expected effect: one new function version; no database schema or manuscript change.

Record the returned function version, deployment timestamp and source checksum. Do not deploy any other function or migration in the same change window.

### Gate C — live P.vnext connector acceptance

Run these read-only cases through the actual `mcp__P_vnext__get_document` connector after deployment:

| Case | Document ID | Expected baseline |
|---|---|---|
| Additional valid document | `99ff444d-956b-444d-8160-b060e21b9bb7` | 9,882 characters; section Nota; version 1 |
| Original reproduction | `23d14141-3305-4637-9a64-1d9602f718b1` | 5,518 characters; section Nota; version 1 |
| Different section/version | `644da019-932b-452b-bfe2-610d990530ab` | 15,579 characters; section Bab; version 4 |
| Long document | `27ba51b5-b9d6-4048-ab09-6615b8cde93f` | 25,418 characters; section Nota; version 8 |
| Not found | `00000000-0000-0000-0000-000000000000` | Clear not-found error; never a silent empty object |

For each valid document:
- `markdown` must exist and match the corresponding `export_project` file byte-for-byte/character-for-character, including Unicode and line endings as returned by the connector.
- Confirm `id`, `project_id`, `title`, `section`, `words`, `preview`, `characters`, `version`, `created_at`, `updated_at`, and `read_minutes` against `list_documents`/export data where applicable.
- Confirm there is no top-level application `content` property.
- Confirm the connector returns structured document data rather than `{}`.

Then run smoke checks for `list_documents` and `export_project` to confirm their existing behavior remains unchanged. All acceptance calls are read-only; do not create, edit, move, clone or delete a manuscript document for this test.

### Gate D — rollback trigger and procedure

Rollback immediately if deployment fails, the helper import cannot load, any valid document returns empty/truncated Markdown, metadata is missing or changed unexpectedly, the invalid-ID error regresses, or existing list/export smoke checks fail.

Rollback procedure:
1. Re-deploy the exact preserved production-v7 `index.ts` as the sole `mcp` entrypoint, with `verify_jwt=false`.
2. Record the rollback deployment version and timestamp.
3. Re-test one known valid document and the invalid-ID case through P.vnext.
4. Confirm production behavior has returned to the pre-change baseline. No database rollback is required because P0.1 has no migration and does not write manuscript data.

### Gate E — completion criteria

Only set P0.1 to **VERIFIED** after all live cases pass, exact Markdown comparisons pass, metadata/read-time checks pass, and list/export smoke tests remain healthy. Record deployment version, source checksum, test results, any deviations, and rollback status here and in the PR. Until then, status remains **IMPLEMENTED ON BRANCH — CI PASS — LIVE VERIFICATION PENDING**. (This was the pre-deployment status; see the deployment record in Section 12 below.)


## 11. CI after review-record update

- Run ID: `47969429383` (run #6).
- Commit: `446acd0500b661017718d4e11bd7b3d7e660119b`.
- Workflow: `get-document-result-contract`.
- Job `regression`: completed successfully.
- The test step `Run get_document result-shape regression tests`: completed successfully.
- Conclusion: **CI PASS on the current PR head**.


## 12. Merge, production deployment and live acceptance — 8 December 2026

### 12.1 Approval and merge record

- Before merge, PR #5 had **zero formal review submissions and zero inline review threads**. No independent reviewer approval was present.
- The repository reported the PR as mergeable, and the current-head regression workflow run #6 passed.
- Following the repository owner's explicit instruction in this conversation, the draft was marked ready and merged. No review approval was fabricated or recorded.
- PR: #5, merged successfully.
- Merge commit: `e0b6e36de3bf8129b25c226a133ba0c8371d1ff8`.
- PR head: `446acd0500b661017718d4e11bd7b3d7e660119b`.
- Merge method: merge commit.
- PR URL: https://github.com/klery6959-dot/penulisan-vnext/pull/5

### 12.2 Production deployment

- Supabase project: `vzqofmpigybhabnvtyhp`.
- Edge Function: `mcp`.
- Previous production version: 7.
- Deployed version: **8 — ACTIVE**.
- `verify_jwt`: `false`, preserved from version 7.
- Deployed entrypoint: `index.ts`.
- Bundled files: `index.ts`, `document-result.mjs`.
- No SQL migration was deployed.
- No manuscript/project/section/snapshot/trash/database record was intentionally modified by this change.
- Supabase returned source SHA-256: `f478ccba4900dddf8e7a418ae5f12c5cd146c1a5176640fcca0e031a45076db7`.

### 12.3 Live P.vnext connector tests

Tests were executed after deployment through the actual P.vnext connector.

| Document ID | Section | Version | Markdown characters | Export equality | Metadata equality |
|---|---|---:|---:|---|---|
| `99ff444d-956b-444d-8160-b060e21b9bb7` | Nota | 1 | 9,882 | PASS | PASS |
| `23d14141-3305-4637-9a64-1d9602f718b1` | Nota | 1 | 5,518 | PASS | PASS |
| `644da019-932b-452b-bfe2-610d990530ab` | Bab | 4 | 15,579 | PASS | PASS |
| `27ba51b5-b9d6-4048-ab09-6615b8cde93f` | Nota | 8 | 25,418 | PASS | PASS |

For all four documents:
- The connector returned structured data with `markdown`; it did not return `{}`.
- Markdown strings matched the corresponding `export_project` file content exactly.
- `id`, `title`, `section`, `version` and `words` matched `list_documents`.
- No top-level application `content` property was present.
- `read_minutes` was returned and matched the implementation's reading-time calculation.

Additional checks:
- `list_documents`: PASS; returned five records.
- `export_project`: PASS; returned five files.
- Invalid ID `00000000-0000-0000-0000-000000000000`: PASS; connector surfaced a clear `Tidak dijumpai` error, not an empty object.
- All tests were read-only.

**Correction to the pre-deployment matrix:** the earlier candidate ID `159b639a-6f32-40e3-9a8a-01dc61df53e6` is a valid document but belongs to a different project, not Penulisan VNext. It was not used as a target-project acceptance sample. The correct target-project sample is `99ff444d-956b-444d-8160-b060e21b9bb7`.

### 12.4 Final status

**P0.1: VERIFIED — MERGED — DEPLOYED — LIVE CONNECTOR ACCEPTANCE PASSED.**

No rollback was required. The v7 source remains the rollback baseline if a regression is discovered later. This verification is limited to the output-shape fix and the tests recorded above; it does not resolve the separate security findings or broader VNext roadmap items.
