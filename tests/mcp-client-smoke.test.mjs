import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import {
  createMcpHttpHandler,
  createMcpProtocolHandler,
  createDirectToolExecutor,
  coerceToolQuery,
} from "../supabase/functions/mcp/mcp-http.mjs";

// This smoke test runs the production HTTP/protocol handlers over a real local
// HTTP socket. Tool functions and authentication are stubbed: no Supabase,
// connector credentials, production endpoint or manuscript data are touched.
test("MCP client lifecycle works over local HTTP with destructive confirmation enforced", async () => {
  const calls = [];
  const logs = [];
  const tools = [
    {
      name: "list_projects",
      ro: true,
      description: "List stories for the connected user.",
      props: {},
      req: [],
      fn: async (args, uid) => {
        calls.push({ name: "list_projects", args, uid });
        return [{ id: "fixture-project", name: "Smoke Test Story" }];
      },
    },
    {
      name: "delete_document",
      destructive: true,
      description: "Delete a document after explicit confirmation.",
      props: { document_id: { type: "string" } },
      req: ["document_id"],
      fn: async (args, uid) => {
        calls.push({ name: "delete_document", args, uid });
        return { deleted: args.document_id };
      },
    },
  ];

  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Content-Type": "application/json",
  };
  const json = (value, status = 200) => new Response(JSON.stringify(value), {
    status,
    headers: cors,
  });
  const text = (value) => new Response(value, {
    headers: { ...cors, "Content-Type": "text/plain" },
  });
  const logUse = async (...entry) => logs.push(entry);
  const handle = createMcpProtocolHandler({
    tools,
    logUse,
    instructions: "Local MCP smoke-test fixture.",
  });
  const direct = createDirectToolExecutor({ tools, logUse, json });
  const handler = createMcpHttpHandler({
    authenticate: async () => ({ uid: "smoke-user", tid: "smoke-token" }),
    tools,
    handle,
    direct,
    manual: () => "local smoke test",
    coerce: coerceToolQuery,
    json,
    text,
    cors,
  });

  const server = createServer(async (incoming, outgoing) => {
    try {
      const chunks = [];
      for await (const chunk of incoming) chunks.push(Buffer.from(chunk));
      const body = Buffer.concat(chunks);
      const request = new Request(`http://127.0.0.1:${server.address().port}${incoming.url}`, {
        method: incoming.method,
        headers: incoming.headers,
        ...(body.length ? { body } : {}),
      });
      const response = await handler(request);
      outgoing.writeHead(response.status, Object.fromEntries(response.headers.entries()));
      outgoing.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      outgoing.writeHead(500, { "Content-Type": "text/plain" });
      outgoing.end(error?.message || String(error));
    }
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const endpoint = `http://127.0.0.1:${server.address().port}/mcp`;
  const clientHeaders = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  const post = (message, initialized = false) => fetch(endpoint, {
    method: "POST",
    headers: {
      ...clientHeaders,
      ...(initialized ? { "MCP-Protocol-Version": "2025-03-26" } : {}),
    },
    body: JSON.stringify(message),
  });

  try {
    // 1. MCP initialize request.
    const initialized = await post({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "penulisan-local-smoke", version: "1.0.0" },
      },
    });
    assert.equal(initialized.status, 200);
    const initBody = await initialized.json();
    assert.equal(initBody.id, 1);
    assert.equal(initBody.result.protocolVersion, "2025-03-26");
    assert.ok(initBody.result.capabilities.tools);
    assert.equal(initBody.result.serverInfo.name, "penulisan");

    // 2. Client's initialized notification (no JSON-RPC response expected).
    const notification = await post({
      jsonrpc: "2.0",
      method: "notifications/initialized",
    }, true);
    assert.equal(notification.status, 202);
    assert.equal(await notification.text(), "");

    // 3. Discover tools and verify the destructive schema.
    const listed = await post({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/list",
      params: {},
    }, true);
    assert.equal(listed.status, 200);
    const listBody = await listed.json();
    assert.equal(listBody.id, 2);
    assert.equal(listBody.result.tools.length, 2);
    const readTool = listBody.result.tools.find((tool) => tool.name === "list_projects");
    assert.equal(readTool.annotations.readOnlyHint, true);
    const destructiveTool = listBody.result.tools.find((tool) => tool.name === "delete_document");
    assert.equal(destructiveTool.annotations.destructiveHint, true);
    assert.equal(destructiveTool.inputSchema.properties.confirm.type, "boolean");
    assert.ok(destructiveTool.inputSchema.required.includes("confirm"));

    // 4. Call a read-only tool and parse its MCP text content.
    const readResult = await post({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "list_projects", arguments: {} },
    }, true);
    assert.equal(readResult.status, 200);
    const readBody = await readResult.json();
    assert.equal(readBody.id, 3);
    assert.deepEqual(JSON.parse(readBody.result.content[0].text), [
      { id: "fixture-project", name: "Smoke Test Story" },
    ]);

    // 5. A destructive call without confirm must not execute its function.
    const denied = await post({
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: {
        name: "delete_document",
        arguments: { document_id: "fixture-document" },
      },
    }, true);
    assert.equal(denied.status, 200);
    const deniedBody = await denied.json();
    assert.equal(deniedBody.result.isError, true);
    assert.match(deniedBody.result.content[0].text, /Pengesahan eksplisit diperlukan/);
    assert.equal(calls.some((call) => call.name === "delete_document"), false);

    // 6. Explicit confirmation is accepted but stripped before tool execution.
    const allowed = await post({
      jsonrpc: "2.0",
      id: 5,
      method: "tools/call",
      params: {
        name: "delete_document",
        arguments: { document_id: "fixture-document", confirm: true },
      },
    }, true);
    assert.equal(allowed.status, 200);
    const allowedBody = await allowed.json();
    assert.equal(allowedBody.id, 5);
    assert.deepEqual(JSON.parse(allowedBody.result.content[0].text), {
      deleted: "fixture-document",
    });
    assert.deepEqual(calls.filter((call) => call.name === "delete_document"), [{
      name: "delete_document",
      args: { document_id: "fixture-document" },
      uid: "smoke-user",
    }]);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
