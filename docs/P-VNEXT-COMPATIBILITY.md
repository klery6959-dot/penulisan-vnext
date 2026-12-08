# P.vnext destructive-tool compatibility

## Current contract

The production MCP registry exposes 35 tools. The MCP `tools/list` response marks all four destructive tools with `destructiveHint: true` and requires a boolean `confirm` argument:

- `delete_project`
- `delete_document`
- `remove_section`
- `purge`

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
