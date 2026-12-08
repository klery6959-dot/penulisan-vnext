# P.vnext destructive-tool compatibility

## Current contract

The production MCP registry exposes 47 tools. The connected P.vnext wrapper observed in the current connector session still exposes 35 legacy tools; this is a connector metadata refresh gap, not the production registry count. The MCP `tools/list` response marks all five destructive tools with `destructiveHint: true` and requires a boolean `confirm` argument:

- `delete_project`
- `delete_document`
- `remove_section`
- `purge`
- `restore_document_revision` (restores a prior revision by creating a new version; confirmation is still required)

The Edge Function enforces this requirement server-side for both JSON-RPC and direct POST. A call without `confirm: true` is rejected before the underlying function runs.

## Connector limitation

The connected P.vnext tool wrapper currently exposes these same four destructive tools without a `confirm` property in their argument schemas. Its source is not part of this repository: the owned plugin package contains only the App binding manifest and plugin metadata. The App tool definitions are managed outside this repository.

Consequently, a P.vnext destructive call cannot currently satisfy the production contract. If it reaches this Edge Function, it is expected to fail closed. Do not weaken or bypass the server guard to make the stale wrapper appear compatible.

## Required connector-side change

Refresh or update the managed P.vnext App tool definitions so each of the four destructive schemas includes:

```json
{
  "confirm": {
    "type": "boolean",
    "description": "Required: true only after the user explicitly confirms this destructive action."
  }
}
```

The field must also be included in each schema's `required` list. After the managed App is updated, reconnect or refresh the connector and verify the live tool metadata before enabling destructive calls.

## Supported interim path

The Story Projek in-app bridge supports the two-step confirmation handshake. Its browser requests now use the `Authorization: Bearer` header rather than a URL query parameter. The server continues to reject destructive actions unless the bridge retries with `confirm: true` after the user accepts the confirmation prompt.

## Verification

- `tests/story-projek-bridge-compat.test.mjs` snapshots the current P.vnext mismatch and asserts the server refuses unconfirmed destructive calls.
- The same test verifies the Story Projek browser bridge sends credentials in an Authorization header and does not construct token-bearing URLs.
- No production destructive operation is needed to test these controls.


## HTTP response correlation and pagination contract

Every HTTP response now carries a server-generated UUID in the `X-Request-Id` header. JSON response bodies also include the same `request_id` field; for JSON-RPC, the standard `id` remains the protocol correlation identifier and `request_id` is an additional diagnostic correlation value. Batch response entries share the HTTP request ID. Empty notification responses retain the header even though they have no JSON body.

The `list_documents` and `search_documents` tools return a stable page object:

```json
{
  "items": [],
  "total": 0,
  "limit": 50,
  "offset": 0,
  "has_more": false
}
```

Both tools default to 50 items, accept `limit` from 1 to 200 and a zero-based non-negative `offset`. Search pages are applied after ownership, project and section filtering; the result ordering is deterministic by update time and document ID. Consumers should continue until `has_more` is false.


## Pembetulan sumber metadata MCP — 8 Disember 2026

Pengesahan pemilikan melalui Plugin Creator menemui rekod plugin peribadi P.vnext:
- Backend plugin ID: `plugin_asdk_app_6b17c2017c808191be87c70534539d91`
- Skop: `USER`, discoverability: `PRIVATE`, versi pakej: `1.1.0`
- Release aktif yang dilaporkan metadata plugin: `pluginrel_6b17c3918618819199986e27318f4585`

Fail pakej yang boleh dibaca ialah `.app.json`, `.codex-plugin/plugin.json`, dan skill KLERY MOOD. Fail tersebut menyimpan metadata pakej/App binding, bukan definisi MCP tools.

Sumber autoritatif definisi MCP ditemui dalam repository `klery6959-dot/penulisan-vnext`:
- `supabase/functions/mcp/index.ts`: array `TOOLS` mengandungi nama, deskripsi, `props` (input schema), required fields, dan anotasi read-only/destructive; `INSTRUCTIONS` menetapkan arahan server.
- `supabase/functions/mcp/mcp-http.mjs`: kaedah `initialize` memulangkan arahan server dan `tools/list` membina metadata MCP daripada array `TOOLS`.

Semakan automatik sumber berbanding registry P.vnext aktif mendapati 47 nama tools pada sumber dan 47 pada connector; tiada nama hilang atau tambahan. Ini membetulkan pemerhatian terdahulu yang menyebut 35 tools.

Punca isu pagination dikenal pasti: fungsi `list_documents` memanggil `paginateItems`, tetapi definisi `props` asal hanya mengiklankan `project_id` dan `section`. Maka klien MCP tidak dibenarkan menghantar `limit` atau `offset`. Ini ialah kekurangan dalam definisi metadata sumber, bukan bukti bahawa snapshot connector semata-mata stale. `search_documents` sudah mengiklankan kedua-dua medan tersebut.

Pembetulan dicadangkan: tambah `limit` integer 1–200 dan `offset` integer minimum 0 pada schema `list_documents`, kemudian jalankan regression tests, Deno type-check dan CI. Selepas ujian lulus, semak saluran rasmi untuk mengemas kini snapshot tool metadata bagi aplikasi peribadi ini. Tiada pakej plugin, metadata OpenAI, atau deployment production diubah dalam audit ini.
