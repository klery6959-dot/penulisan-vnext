import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { createMcpProtocolHandler, createDirectToolExecutor } from "../supabase/functions/mcp/mcp-http.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const html = readFileSync(root + "index.html", "utf8");

function markdownInline() {
  const start = html.indexOf("function inline(s){");
  const end = html.indexOf("\nvar LI=", start);
  assert.ok(start >= 0 && end > start, "inline() renderer source must exist");
  const context = {
    esc(value) {
      return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;")
        .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    },
  };
  vm.runInNewContext(html.slice(start, end) + "\nthis.renderInline = inline;", context);
  return context.renderInline;
}

test("Markdown image alt URL cannot inject an autolink into the img tag", () => {
  const rendered = markdownInline()('![a https://attacker.example/src/onerror=alert(1)](data:image/png;base64,AAAA)');
  assert.equal((rendered.match(/<img\b/g) || []).length, 1);
  assert.equal((rendered.match(/<a\b/g) || []).length, 0);
  assert.match(rendered, /alt="a https:\/\/attacker\.example\/src\/onerror=alert\(1\)"/);
});

test("Markdown image alt quotes stay escaped as attribute data", () => {
  const rendered = markdownInline()('![x" onerror="alert(1)](data:image/png;base64,AAAA)');
  assert.equal(rendered, '<img alt="x&quot; onerror=&quot;alert(1)" src="data:image/png;base64,AAAA" style="max-width:100%">');
});

test("Only base64 raster data images are rendered", () => {
  const rendered = markdownInline()('![vector](data:image/svg+xml;base64,PHN2Zy8+)');
  assert.equal(rendered.includes("<img"), false);
});

test("ordinary autolinks and Markdown links still render without nested anchors", () => {
  const inline = markdownInline();
  assert.match(inline("Visit https://example.com"), /<a href="https:\/\/example\.com"/);
  const linked = inline("[https://example.com](https://example.com)");
  assert.equal((linked.match(/<a\b/g) || []).length, 1);
});

const logUse = async () => {};
function protocol(tool, accessError = () => null) {
  return createMcpProtocolHandler({ tools: [tool], logUse, instructions: "", accessError });
}
function sampleTool(overrides = {}) {
  return {
    name: "update_document",
    props: { document_id: { type: "string" }, content: { type: "string" } },
    req: ["document_id", "content"],
    fn: async () => ({ saved: true }),
    ...overrides,
  };
}

test("MCP tools/call rejects missing required document content before execution", async () => {
  let calls = 0;
  const tool = sampleTool({ fn: async () => { calls++; return {}; } });
  const result = await protocol(tool)({
    id: 1, method: "tools/call",
    params: { name: "update_document", arguments: { document_id: "doc-1" } },
  }, "user-1", null);
  assert.equal(result.error.code, -32602);
  assert.match(result.error.message, /content wajib diisi/);
  assert.equal(calls, 0);
});

test("MCP tools/call rejects wrong types and unknown fields", async () => {
  const tool = sampleTool();
  const handler = protocol(tool);
  const wrongType = await handler({
    id: 2, method: "tools/call",
    params: { name: "update_document", arguments: { document_id: "doc-1", content: 123 } },
  }, "user-1", null);
  assert.equal(wrongType.error.code, -32602);
  assert.match(wrongType.error.message, /content mesti string/);
  const unknown = await handler({
    id: 3, method: "tools/call",
    params: { name: "update_document", arguments: { document_id: "doc-1", content: "safe", extra: true } },
  }, "user-1", null);
  assert.equal(unknown.error.code, -32602);
  assert.match(unknown.error.message, /extra tidak dikenali/);
});

test("nested import item schema enforces required content and object fields", async () => {
  const tool = {
    name: "import_documents",
    props: {
      items: {
        type: "array",
        items: {
          type: "object",
          properties: { content: { type: "string" }, title: { type: "string" } },
          required: ["content"],
        },
      },
    },
    req: ["items"],
    fn: async () => ({ imported: 1 }),
  };
  const result = await protocol(tool)({
    id: 4, method: "tools/call",
    params: { name: "import_documents", arguments: { items: [{ title: "No body" }] } },
  }, "user-1", null);
  assert.equal(result.error.code, -32602);
  assert.match(result.error.message, /items\[0\]\.content wajib diisi/);
});

test("destructive MCP calls preserve server confirmation and validate its type", async () => {
  let calls = 0;
  const tool = { ...sampleTool(), name: "delete_document", destructive: true, req: ["document_id"], props: { document_id: { type: "string" } }, fn: async () => { calls++; return { deleted: true }; } };
  const handler = protocol(tool, (_tool, _channel, confirmed) => confirmed ? null : "Pengesahan eksplisit diperlukan");
  const missing = await handler({
    id: 5, method: "tools/call",
    params: { name: "delete_document", arguments: { document_id: "doc-1" } },
  }, "user-1", null);
  assert.equal(missing.result.isError, true);
  assert.match(missing.result.content[0].text, /Pengesahan eksplisit diperlukan/);
  const wrongType = await handler({
    id: 6, method: "tools/call",
    params: { name: "delete_document", arguments: { document_id: "doc-1", confirm: "true" } },
  }, "user-1", null);
  assert.equal(wrongType.error.code, -32602);
  const accepted = await handler({
    id: 7, method: "tools/call",
    params: { name: "delete_document", arguments: { document_id: "doc-1", confirm: true } },
  }, "user-1", null);
  assert.equal(accepted.result.isError, undefined);
  assert.equal(calls, 1);
});

test("replace_in_document rejects a missing replacement string", async () => {
  let calls = 0;
  const tool = {
    name: "replace_in_document",
    props: { document_id: { type: "string" }, find: { type: "string" }, replace: { type: "string" } },
    req: ["document_id", "find", "replace"],
    fn: async () => { calls++; return {}; },
  };
  const result = await protocol(tool)({
    id: 8, method: "tools/call",
    params: { name: "replace_in_document", arguments: { document_id: "doc-1", find: "old" } },
  }, "user-1", null);
  assert.equal(result.error.code, -32602);
  assert.match(result.error.message, /replace wajib diisi/);
  assert.equal(calls, 0);
});

test("purge rejects null older_than_days instead of coercing it to zero", async () => {
  let calls = 0;
  const tool = {
    name: "purge",
    destructive: true,
    props: { trash_id: { type: "string" }, older_than_days: { type: "number" } },
    req: [],
    fn: async () => { calls++; return {}; },
  };
  const result = await protocol(tool)({
    id: 9, method: "tools/call",
    params: { name: "purge", arguments: { older_than_days: null, confirm: true } },
  }, "user-1", null);
  assert.equal(result.error.code, -32602);
  assert.match(result.error.message, /older_than_days mesti number/);
  assert.equal(calls, 0);
});

test("direct JSON endpoint rejects missing required args before tool execution", async () => {
  let calls = 0;
  const tool = sampleTool({ fn: async () => { calls++; return { saved: true }; } });
  const direct = createDirectToolExecutor({
    tools: [tool], logUse, accessError: () => null,
    json: (body, status) => ({ body, status }),
  });
  const result = await direct("update_document", { document_id: "doc-1" }, "user-1", false, null);
  assert.equal(result.status, 400);
  assert.match(result.body.error, /content wajib diisi/);
  assert.equal(calls, 0);
});

test("tools/list publishes closed object schemas including nested objects", async () => {
  const tool = {
    name: "import_documents",
    props: { items: { type: "array", items: { type: "object", properties: { content: { type: "string" } }, required: ["content"] } } },
    req: ["items"],
    fn: async () => ({}),
  };
  const result = await protocol(tool)({ id: 7, method: "tools/list" }, "user-1", null);
  const schema = result.result.tools[0].inputSchema;
  assert.equal(schema.additionalProperties, false);
  assert.equal(schema.properties.items.items.additionalProperties, false);
});
