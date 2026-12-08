import test from "node:test";
import assert from "node:assert/strict";
import { toolAccessError } from "../supabase/functions/mcp/security-guards.mjs";

const readTool = { name: "list_projects", ro: true };
const writeTool = { name: "update_document", ro: false };
const destructiveTool = { name: "delete_document", ro: false, destructive: true };

test("GET permits read-only tools", () => {
  assert.equal(toolAccessError(readTool, "get"), null);
});

test("GET rejects every mutating tool, including non-destructive writes", () => {
  assert.match(toolAccessError(writeTool, "get"), /GET hanya dibenarkan/);
  assert.match(toolAccessError(destructiveTool, "get"), /GET hanya dibenarkan/);
});

test("POST permits ordinary non-destructive mutations", () => {
  assert.equal(toolAccessError(writeTool, "post"), null);
});

test("destructive MCP calls require explicit confirmation", () => {
  assert.match(toolAccessError(destructiveTool, "mcp", false), /Pengesahan eksplisit diperlukan/);
  assert.equal(toolAccessError(destructiveTool, "mcp", true), null);
});

test("destructive direct POST calls require explicit confirmation", () => {
  assert.match(toolAccessError(destructiveTool, "post", false), /Pengesahan eksplisit diperlukan/);
  assert.equal(toolAccessError(destructiveTool, "post", true), null);
});

test("confirmation is not required for read-only MCP calls", () => {
  assert.equal(toolAccessError(readTool, "mcp", false), null);
});
