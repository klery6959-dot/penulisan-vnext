# PENULISAN VNEXT — MCP GATEWAY CONTRACT

**Version:** 1.0  
**Status:** PROPOSED — design baseline only  
**Current reference:** Supabase Edge Function mcp, version 6

## 1. Goals

The MCP gateway must let an AI agent safely perform multi-step writing-library operations with fewer fragile calls. It must expose clear tool schemas, bounded operations, structured results, resumable jobs, and explicit approval gates.

The gateway is not a trusted administrator. It acts only within the authenticated user's ownership and granted tool scopes.

## 2. Current implementation findings

The production Edge Function:
- uses Supabase service-role credentials server-side;
- authenticates a custom MCP token by SHA-256 hash lookup in mcp_tokens;
- accepts credentials from query parameters and headers;
- supports MCP JSON-RPC and a direct GET/POST mode;
- sets wildcard CORS;
- advertises destructiveHint but the native tools/call handler invokes the function without enforcing a confirmation check;
- checks destructive confirmation in the direct POST path only;
- permits GET direct mode for non-destructive write tools;
- logs write operations and errors, but has no unified request envelope.

These are confirmed source-code findings. They must be fixed in a development version and tested before production replacement.

## 3. Transport and authentication

### Required
- Use Authorization: Bearer <token> or x-api-key header.
- Never place a token in a URL, query string, tool argument, error message, or log.
- Hash tokens at rest; show a newly generated token only once.
- Support expiry, revocation, rotation, last-used timestamp, and scope assignment.
- Use constant-time comparison where a local secret comparison is needed.
- Rate-limit by token, user, tool class, and request cost.
- CORS must use a documented allowlist for browser clients; native MCP clients are not governed by browser CORS.
- Keep verify_jwt=false only if the Edge Function's own authentication remains mandatory and is tested on every route. The function must fail closed when custom auth is absent or invalid.

### Compatibility
1. Add header authentication to the app bridge.
2. Test all current MCP clients using headers.
3. Provide token rotation and migration instructions.
4. Disable query-string credentials after the compatibility window.
5. Never revoke old tokens before the new path is verified.

## 4. HTTP method semantics

- GET: read-only discovery and status endpoints only.
- POST: all mutations and MCP JSON-RPC requests.
- OPTIONS: CORS preflight only.
- DELETE: disabled unless a separately designed, authenticated, confirmed endpoint is approved.
- Direct mode must not bypass the same authorization, confirmation, idempotency, and validation middleware used by MCP calls.

## 5. Unified tool execution pipeline

Every tool call must pass through one server-side execution pipeline:

1. Parse and validate the request schema.
2. Authenticate token and resolve user identity.
3. Resolve token scopes and tool permissions.
4. Validate parent ownership and resource ownership.
5. Validate expected_version for mutable documents.
6. Require idempotency_key for retryable mutations.
7. For destructive actions, issue or validate a one-time confirmation challenge bound to user, tool, resource scope, request hash, and short expiry.
8. Execute the operation.
9. Record an audit event with request_id, tool, scope, result, duration, and redacted metadata.
10. Return a stable response envelope.

A tool annotation such as destructiveHint is descriptive only; it is never an authorization mechanism.

## 6. Confirmation model

Destructive operations include permanent purge, project deletion, bulk deletion, destructive restore-overwrite, and any operation that can replace or remove many records.

Confirmation must be a server-validated, single-use challenge. It must be bound to:
- authenticated user;
- exact tool name;
- exact resource IDs or scope;
- normalized request payload hash;
- expiry;
- nonce / one-time-use state.

The confirmation must not be a generic boolean that can be reused for a different action. A preview step should return a confirmation challenge only after the user has seen the affected scope.

## 7. Tool domains

### Project
list_projects, get_project, project_state, create_project, rename_project, snapshot_project.

### Document
list_documents, get_document, create_document, update_document, append_document, replace_text, move_document, clone_document.

### Revision
list_revisions, get_revision, diff_revisions, restore_revision.

### Snapshot and backup
create_snapshot, list_snapshots, verify_snapshot, export_snapshot, preview_restore, execute_restore, restore_status.

### Integrity
start_integrity_audit, get_audit, list_issues, preview_repair, execute_repair.

### Migration and jobs
preview_import, start_migration, get_job, pause_job, resume_job, retry_job, cancel_job, get_item_results.

### Batch
preview_batch, execute_batch, get_batch_status.

### Search and relationships
search_documents, list_relationships, create_relationship, remove_relationship, list_backlinks, dependency_impact.

### AI context
build_context_package, get_project_state, list_unresolved_decisions, record_ai_task, propose_canon_change.

Tool names and exact schemas are subject to implementation review. This list is a domain contract, not a promise that every tool is already implemented.

## 8. Response envelope

All direct-mode results use a stable shape:

{
  "ok": true,
  "data": {},
  "error": null,
  "meta": {
    "request_id": "uuid",
    "api_version": "v1",
    "tool": "tool_name",
    "duration_ms": 0,
    "idempotency_key": "optional"
  }
}

Error responses use:
- ok=false;
- data=null;
- error.code, error.message, error.retryable, error.details;
- meta.request_id, api_version, tool, duration_ms.

MCP JSON-RPC must remain protocol-compliant. The tool result text should contain the same stable application envelope rather than a separate undocumented data shape.

## 9. Idempotency and concurrency

- Mutating requests that may be retried must accept idempotency_key.
- Store key, user, tool, request hash, state, result reference, and expiry.
- Reuse with the same request returns the original result.
- Reuse with a different request hash is rejected.
- Document writes require expected_version.
- A stale version returns a conflict with current version metadata; it must not overwrite content.

## 10. Logging and privacy

Record request ID, user ID, token ID, tool, resource scope, success/failure, duration, timestamp, and safe error code. Do not log tokens, raw manuscript content, full context packages, or unredacted secrets. Logs should support filtering by job ID and request ID. Retention must be bounded and documented.

## 11. Required MCP acceptance tests

- Invalid, expired, revoked, and wrong-scope tokens are rejected.
- Query-string tokens are rejected after migration.
- GET cannot mutate any resource.
- Native MCP and direct mode enforce identical destructive confirmation.
- Confirmation cannot be reused or applied to a different request.
- Cross-user project/document/section access is rejected.
- Parent ownership mismatch is rejected even when a child row claims the caller's user_id.
- Repeated idempotent requests do not duplicate data.
- Stale expected_version returns conflict.
- All responses contain request_id and stable error codes.
- Logs do not contain credentials or manuscript body content.
- Rate limits return a retryable, structured response.
