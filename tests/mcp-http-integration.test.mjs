import test from "node:test";
import assert from "node:assert/strict";
import {
  createDirectToolExecutor,
  createMcpHttpHandler,
  createMcpProtocolHandler,
  extractMcpToken,
  coerceToolQuery,
  paginateItems,
} from "../supabase/functions/mcp/mcp-http.mjs";

const cors = { "Access-Control-Allow-Origin": "*", "Content-Type": "application/json" };
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: cors });
const text = (value) => new Response(value, { headers: { ...cors, "Content-Type": "text/plain" } });
const instructions = "Integration test server";
const calls = [];
const logEntries = [];

const tools = [
  {
    name: "list_projects",
    ro: true,
    description: "List projects",
    props: {},
    req: [],
    fn: async (args, uid) => {
      calls.push({ name: "list_projects", args, uid });
      return [{ id: "p-1" }];
    },
  },
  {
    name: "update_document",
    description: "Update document",
    props: { document_id: { type: "string" }, content: { type: "string" } },
    req: ["document_id", "content"],
    fn: async (args, uid) => {
      calls.push({ name: "update_document", args, uid });
      return { updated: args.document_id };
    },
  },
  {
    name: "delete_document",
    destructive: true,
    description: "Delete document",
    props: { document_id: { type: "string" } },
    req: ["document_id"],
    fn: async (args, uid) => {
      calls.push({ name: "delete_document", args, uid });
      return { deleted: args.document_id };
    },
  },
];

const logUse = async (...entry) => logEntries.push(entry);
const handle = createMcpProtocolHandler({ tools, logUse, instructions });
const direct = createDirectToolExecutor({ tools, logUse, json });
const coerce = (_tool, params) => Object.fromEntries(
  [...params.entries()].filter(([key]) => !["key", "token", "do", "confirm"].includes(key)),
);
const handler = createMcpHttpHandler({
  authenticate: async () => ({ uid: "user-1", tid: "token-1" }),
  tools,
  handle,
  direct,
  manual: () => "MCP manual",
  coerce,
  json,
  text,
  cors,
});

const post = (body) => new Request("https://example.test/mcp", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
const get = (query) => new Request("https://example.test/mcp?" + query, { method: "GET" });
const streamGet = () => new Request("https://example.test/mcp", {
  method: "GET",
  headers: { Accept: "text/event-stream" },
});

test("MCP Streamable HTTP GET event-stream probe returns 405 instead of the plain-text manual page", async () => {
  const response = await handler(streamGet());
  assert.equal(response.status, 405);
  assert.equal(response.headers.get("Allow"), "POST, OPTIONS");
  assert.equal(await response.text(), "");
});

test("ordinary manual GET remains available when the client does not request an event stream", async () => {
  const response = await handler(new Request("https://example.test/mcp", { method: "GET" }));
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "MCP manual");
});

test("HTTP GET reaches a read-only tool and returns its result", async () => {
  calls.length = 0;
  const response = await handler(get("do=list_projects"));
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.deepEqual(payload.result, [{ id: "p-1" }]);
  assert.equal(payload.request_id, response.headers.get("X-Request-Id"));
  assert.deepEqual(calls, [{ name: "list_projects", args: {}, uid: "user-1" }]);
});

test("HTTP GET rejects an ordinary mutation before its function runs", async () => {
  calls.length = 0;
  const response = await handler(get("do=update_document&document_id=d-1&content=changed"));
  assert.equal(response.status, 405);
  assert.match((await response.json()).error, /GET hanya dibenarkan/);
  assert.equal(calls.length, 0);
});

test("direct POST allows a normal mutation", async () => {
  calls.length = 0;
  const response = await handler(post({
    tool: "update_document",
    args: { document_id: "d-1", content: "new text" },
  }));
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.deepEqual(payload.result, { updated: "d-1" });
  assert.equal(payload.request_id, response.headers.get("X-Request-Id"));
  assert.deepEqual(calls, [{
    name: "update_document",
    args: { document_id: "d-1", content: "new text" },
    uid: "user-1",
  }]);
});

test("direct destructive POST rejects missing confirmation before execution", async () => {
  calls.length = 0;
  const response = await handler(post({
    tool: "delete_document",
    args: { document_id: "d-1" },
  }));
  assert.equal(response.status, 409);
  const body = await response.json();
  assert.equal(body.needs_confirmation, true);
  assert.match(body.error, /Pengesahan eksplisit diperlukan/);
  assert.equal(calls.length, 0);
});

test("direct destructive POST accepts explicit confirmation and strips control field", async () => {
  calls.length = 0;
  const response = await handler(post({
    tool: "delete_document",
    args: { document_id: "d-1" },
    confirm: true,
  }));
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.deepEqual(payload.result, { deleted: "d-1" });
  assert.equal(payload.request_id, response.headers.get("X-Request-Id"));
  assert.deepEqual(calls, [{
    name: "delete_document",
    args: { document_id: "d-1" },
    uid: "user-1",
  }]);
});

test("JSON-RPC tools/call rejects destructive call without confirmation", async () => {
  calls.length = 0;
  const response = await handler(post({
    jsonrpc: "2.0",
    id: 11,
    method: "tools/call",
    params: { name: "delete_document", arguments: { document_id: "d-1" } },
  }));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.id, 11);
  assert.equal(body.request_id, response.headers.get("X-Request-Id"));
  assert.equal(body.result.isError, true);
  assert.match(body.result.content[0].text, /Pengesahan eksplisit diperlukan/);
  assert.equal(calls.length, 0);
  assert.ok(logEntries.some((entry) => entry[2].name === "delete_document" && entry[4] === false));
});

test("JSON-RPC tools/call accepts explicit confirmation and strips it before tool execution", async () => {
  calls.length = 0;
  const response = await handler(post({
    jsonrpc: "2.0",
    id: 12,
    method: "tools/call",
    params: {
      name: "delete_document",
      arguments: { document_id: "d-1", confirm: true },
    },
  }));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.id, 12);
  assert.equal(body.request_id, response.headers.get("X-Request-Id"));
  assert.equal(body.result.content[0].type, "text");
  assert.deepEqual(JSON.parse(body.result.content[0].text), { deleted: "d-1" });
  assert.deepEqual(calls, [{
    name: "delete_document",
    args: { document_id: "d-1" },
    uid: "user-1",
  }]);
});

test("JSON-RPC tools/list advertises the confirmation argument and destructive annotation", async () => {
  const response = await handler(post({
    jsonrpc: "2.0",
    id: 13,
    method: "tools/list",
    params: {},
  }));
  const body = await response.json();
  const destructive = body.result.tools.find((tool) => tool.name === "delete_document");
  assert.equal(destructive.inputSchema.properties.confirm.type, "boolean");
  assert.equal(destructive.annotations.destructiveHint, true);
  assert.equal(destructive.annotations.readOnlyHint, false);
  assert.ok(destructive.inputSchema.required.includes("confirm"));
});

test("JSON-RPC notifications still return HTTP 202 with no response body", async () => {
  const response = await handler(post({
    jsonrpc: "2.0",
    method: "ping",
  }));
  assert.equal(response.status, 202);
  assert.equal(await response.text(), "");
});


test("standard Authorization Bearer header is parsed without retaining the scheme", () => {
  const request = new Request("https://example.test/mcp", {
    headers: { Authorization: "Bearer abcdefghijklmnopqrstuvwxyz0123456789" },
  });
  assert.equal(extractMcpToken(request), "abcdefghijklmnopqrstuvwxyz0123456789");
});

test("x-api-key and Authorization headers are accepted; URL query credentials are ignored", () => {
  const headerRequest = new Request("https://example.test/mcp", {
    headers: { "x-api-key": "header-token-value-01234567890123456789" },
  });
  const bearerRequest = new Request("https://example.test/mcp", {
    headers: { Authorization: "Bearer bearer-token-value-01234567890123456789" },
  });
  const queryRequest = new Request("https://example.test/mcp?token=query-token-value-01234567890123456789");
  assert.equal(extractMcpToken(headerRequest), "header-token-value-01234567890123456789");
  assert.equal(extractMcpToken(bearerRequest), "bearer-token-value-01234567890123456789");
  assert.equal(extractMcpToken(queryRequest), null);
});

test("HTTP router rejects URL query credentials before authentication or tool execution", async () => {
  calls.length = 0;
  const response = await handler(get("do=list_projects&key=leaked-query-credential"));
  assert.equal(response.status, 400);
  assert.match((await response.json()).error.message, /query URL tidak disokong/);
  assert.equal(calls.length, 0);
});


test("direct GET coercion preserves boolean, number, comma-array and string parameters", () => {
  const tool = {
    props: {
      combined: { type: "boolean" },
      limit: { type: "number" },
      order: { type: "array", items: { type: "string" } },
      query: { type: "string" },
    },
  };
  const params = new URLSearchParams(
    "combined=true&limit=25&order=id-a%2Cid-b%2Cid-c&query=hello%20world&key=secret&confirm=true&do=export_project",
  );
  assert.deepEqual(coerceToolQuery(tool, params), {
    combined: true,
    limit: 25,
    order: ["id-a", "id-b", "id-c"],
    query: "hello world",
  });
});

test("direct GET coercion preserves false booleans and trims empty array entries", () => {
  const tool = { props: { reset: { type: "boolean" }, order: { type: "array" } } };
  const params = new URLSearchParams("reset=false&order=one%2C%2Ctwo%2C");
  assert.deepEqual(coerceToolQuery(tool, params), {
    reset: false,
    order: ["one", "two"],
  });
});


test("pagination helper returns stable metadata and does not skip or duplicate rows", () => {
  const rows = Array.from({ length: 7 }, (_, i) => ({ id: i + 1 }));
  const first = paginateItems(rows, { limit: 3 });
  const second = paginateItems(rows, { limit: 3, offset: 3 });
  const third = paginateItems(rows, { limit: 3, offset: 6 });
  assert.deepEqual(first.items.map((x) => x.id), [1, 2, 3]);
  assert.deepEqual(second.items.map((x) => x.id), [4, 5, 6]);
  assert.deepEqual(third.items.map((x) => x.id), [7]);
  assert.deepEqual([first.total, first.limit, first.offset, first.has_more], [7, 3, 0, true]);
  assert.deepEqual([second.total, second.limit, second.offset, second.has_more], [7, 3, 3, true]);
  assert.deepEqual([third.total, third.limit, third.offset, third.has_more], [7, 3, 6, false]);
  assert.throws(() => paginateItems(rows, { limit: 0 }), /limit mesti integer/);
  assert.throws(() => paginateItems(rows, { limit: 2, offset: -1 }), /offset mesti integer/);
});

test("every HTTP response carries a generated request ID in the response header", async () => {
  const response = await handler(post({ jsonrpc: "2.0", id: 77, method: "ping" }));
  const requestId = response.headers.get("X-Request-Id");
  assert.match(requestId, /^[0-9a-f-]{36}$/i);
  const body = await response.json();
  assert.equal(body.request_id, requestId);
  assert.equal(body.id, 77);
});

test("preflight and notification responses also carry request ID headers", async () => {
  const preflight = await handler(new Request("https://example.test/mcp", { method: "OPTIONS" }));
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get("X-Request-Id"), /^[0-9a-f-]{36}$/i);
  const notification = await handler(post({ jsonrpc: "2.0", method: "ping" }));
  assert.equal(notification.status, 202);
  assert.match(notification.headers.get("X-Request-Id"), /^[0-9a-f-]{36}$/i);
});
