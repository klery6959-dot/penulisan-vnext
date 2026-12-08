import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../supabase/functions/mcp/index.ts", import.meta.url), "utf8");

function getToolBlock(name, nextName) {
  const start = source.indexOf(`name: "${name}"`);
  assert.notEqual(start, -1, `missing MCP tool definition: ${name}`);
  const end = source.indexOf(`name: "${nextName}"`, start);
  assert.notEqual(end, -1, `missing following MCP tool definition: ${nextName}`);
  return source.slice(start, end);
}

test("list_documents advertises the pagination arguments consumed by paginateItems", () => {
  const block = getToolBlock("list_documents", "get_document");
  assert.match(block, /limit:\s*\{\s*type:\s*"integer",\s*minimum:\s*1,\s*maximum:\s*200/);
  assert.match(block, /offset:\s*\{\s*type:\s*"integer",\s*minimum:\s*0/);
  assert.match(block, /req:\s*\["project_id"\]/);
  assert.match(block, /return paginateItems\(ds\.map\(brief\), a\)/);
});

test("search_documents keeps the same pagination contract", () => {
  const block = getToolBlock("search_documents", "reorder_documents");
  assert.match(block, /limit:\s*\{\s*type:\s*"integer",\s*minimum:\s*1,\s*maximum:\s*200/);
  assert.match(block, /offset:\s*\{\s*type:\s*"integer",\s*minimum:\s*0/);
  assert.match(block, /return paginateItems\(results, a\)/);
});
