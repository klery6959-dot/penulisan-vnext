import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  createDirectToolExecutor,
  createMcpHttpHandler,
  createMcpProtocolHandler,
  coerceToolQuery,
} from "../supabase/functions/mcp/mcp-http.mjs";

const source = await readFile(new URL("../supabase/functions/mcp/index.ts", import.meta.url), "utf8");
const registryStart = source.indexOf("const TOOLS: Tool[] = [");
const registryEnd = source.indexOf("\n];", registryStart);
assert.notEqual(registryStart, -1, "production tool registry must exist");
assert.notEqual(registryEnd, -1, "production tool registry must terminate");

const registrySource = source.slice(registryStart, registryEnd + 3);
const registry = [...registrySource.matchAll(/\{\s*\n\s*name:\s*"([^"]+)"([\s\S]*?)\n\s*fn:/g)]
  .map((match) => {
    const declaration = match[2].split("\n").slice(0, 3).join("\n");
    const propsMatch = match[2].match(/props:\s*\{([\s\S]*?)\},\s*req:/);
    const reqMatch = match[2].match(/req:\s*\[([^\]]*)\]/);
    const required = reqMatch
      ? [...reqMatch[1].matchAll(/"([^"]+)"/g)].map((item) => item[1])
      : [];
    return {
      name: match[1],
      ro: /\bro:\s*true/.test(declaration),
      destructive: /\bdestructive:\s*true/.test(declaration),
      propsSource: propsMatch?.[1] ?? null,
      required,
    };
  });

const calls = [];
const logUse = async () => {};
const tools = registry.map((entry) => ({
  ...entry,
  description: entry.name,
  props: {},
  req: [],
  fn: async (args, uid) => {
    calls.push({ name: entry.name, args, uid });
    return { tool: entry.name };
  },
}));

const cors = { "Access-Control-Allow-Origin": "*" };
const json = (value, status = 200) => new Response(JSON.stringify(value), {
  status,
  headers: { ...cors, "Content-Type": "application/json" },
});
const text = (value) => new Response(value, { headers: cors });
const handle = createMcpProtocolHandler({ tools, logUse, instructions: "Registry contract test" });
const direct = createDirectToolExecutor({ tools, logUse, json });
const http = createMcpHttpHandler({
  authenticate: async () => ({ uid: "registry-user", tid: "registry-token" }),
  tools,
  handle,
  direct,
  manual: () => "manual",
  coerce: coerceToolQuery,
  json,
  text,
  cors,
});

test("production registry contains 47 unique tools with the audited access classification", () => {
  assert.equal(registry.length, 47);
  assert.equal(new Set(registry.map((tool) => tool.name)).size, 47);
  assert.equal(registry.filter((tool) => tool.ro).length, 18);
  assert.equal(registry.filter((tool) => !tool.ro).length, 29);
  assert.equal(registry.filter((tool) => tool.destructive).length, 5);
  assert.deepEqual(
    registry.filter((tool) => tool.destructive).map((tool) => tool.name).sort(),
    ["delete_document", "delete_project", "purge", "remove_section", "restore_document_revision"],
  );
  assert.ok(registry.every((tool) => !(tool.ro && tool.destructive)));
});

test("every required production argument is declared in its tool input properties", () => {
  for (const tool of registry) {
    assert.notEqual(tool.propsSource, null, "missing props schema: " + tool.name);
    for (const key of tool.required) {
      assert.ok(tool.propsSource.includes(key + ":"), tool.name + " requires undeclared argument " + key);
    }
  }
});

test("tools/list publishes all production tool names and marks confirmation as required for destructive tools", async () => {
  const response = await http(new Request("https://example.test/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
  }));
  const body = await response.json();
  assert.equal(body.result.tools.length, 47);
  for (const tool of registry) {
    const published = body.result.tools.find((item) => item.name === tool.name);
    assert.ok(published, `missing published tool: ${tool.name}`);
    assert.equal(published.annotations.readOnlyHint, tool.ro, tool.name);
    assert.equal(published.annotations.destructiveHint, tool.destructive, tool.name);
    assert.equal(published.inputSchema.properties.confirm !== undefined, tool.destructive, tool.name);
    if (tool.destructive) assert.ok(published.inputSchema.required.includes("confirm"), tool.name);
  }
});

test("GET permits all 18 production read-only tools and blocks all 29 production mutations", async () => {
  for (const tool of registry) {
    const response = await http(new Request(
      "https://example.test/mcp?do=" + encodeURIComponent(tool.name),
      { method: "GET" },
    ));
    assert.equal(response.status, tool.ro ? 200 : 405, tool.name);
  }
});

test("MCP tools/call dispatches every production tool and enforces confirmation for all four destructive tools", async () => {
  calls.length = 0;
  for (const tool of registry) {
    const denied = await handle({
      jsonrpc: "2.0",
      id: "deny-" + tool.name,
      method: "tools/call",
      params: { name: tool.name, arguments: {} },
    }, "registry-user", "registry-token");

    if (tool.destructive) {
      assert.equal(denied.result?.isError, true, tool.name);
      assert.match(denied.result.content[0].text, /Pengesahan eksplisit diperlukan/, tool.name);
      assert.equal(calls.some((call) => call.name === tool.name), false, tool.name);
    } else {
      assert.ok(denied.result, tool.name);
    }

    const allowed = await handle({
      jsonrpc: "2.0",
      id: "allow-" + tool.name,
      method: "tools/call",
      params: { name: tool.name, arguments: tool.destructive ? { confirm: true } : {} },
    }, "registry-user", "registry-token");
    assert.ok(allowed.result, tool.name);
    assert.equal(calls.at(-1).name, tool.name);
  }
});

test("direct POST policy covers all production tools without invoking a destructive tool before confirmation", async () => {
  calls.length = 0;
  for (const tool of registry) {
    const response = await direct(tool.name, {}, "registry-user", false, "registry-token");
    if (tool.destructive) {
      assert.equal(response.status, 409, tool.name);
      assert.equal(calls.some((call) => call.name === tool.name), false, tool.name);
      const confirmed = await direct(tool.name, {}, "registry-user", true, "registry-token");
      assert.equal(confirmed.status, 200, tool.name);
    } else {
      assert.equal(response.status, 200, tool.name);
    }
  }
});
