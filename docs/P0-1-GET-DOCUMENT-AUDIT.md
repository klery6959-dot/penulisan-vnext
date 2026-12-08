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
