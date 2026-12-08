# Document Snapshot v1

## Purpose

Store an immutable point-in-time copy of one chapter or note, independently of the whole-project snapshot. The source document is never changed. A snapshot intentionally survives deletion or renaming of its source document and project.

## Storage

- Header and payload are stored in \`public.document_snapshots\`.
- The payload includes the complete document row (including Markdown content), source project metadata and section metadata.
- Payload and manifest use SHA-256 over PostgreSQL JSONB text (\`pg-jsonb-text-v1\`).
- RLS permits an authenticated user to read only their own snapshots. Authenticated clients have no direct insert, update or delete privileges.
- Capture runs atomically in a SECURITY DEFINER function with an explicit \`auth.uid()\` owner check.
- Verification is read-only and checks payload checksum, payload/header relationships, manifest checksum and manifest/header consistency.

## Client RPC

- \`capture_document_snapshot_v1(p_document_id uuid)\`
- \`verify_document_snapshot_v1(p_snapshot_id uuid)\`

The UI flushes pending local changes before capture. It exposes document snapshots from the document row menu and a global list from the main menu.

## MCP tools

The authenticated Penulisan MCP server exposes:

- \`create_project_snapshot(project_id)\`
- \`create_document_snapshot(document_id)\`
- \`list_project_snapshots(project_id?)\`
- \`list_document_snapshots(document_id?, project_id?)\`
- \`verify_project_snapshot(snapshot_id)\`
- \`verify_document_snapshot(snapshot_id)\`

The MCP Edge Function validates the user's hashed MCP token and passes the resolved user ID to service-role-only wrapper RPCs. Those wrappers reject calls unless the Postgres JWT role is \`service_role\`, set the user claim for the underlying owner-scoped RPC, and do not accept a user ID from tool arguments.

## Scope limits

- Snapshots are immutable backups, not live document versions.
- Restore/rollback is not implemented by these tools.
- Snapshot creation is an explicit action; the MCP server does not create snapshots automatically.
- Browser/runtime acceptance still requires opening the deployed preview in a real browser and exercising the UI with an authenticated account.
