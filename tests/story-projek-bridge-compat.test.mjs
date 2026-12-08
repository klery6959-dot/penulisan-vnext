import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import {
  createDirectToolExecutor,
  createMcpHttpHandler,
  createMcpProtocolHandler,
  coerceToolQuery,
} from "../supabase/functions/mcp/mcp-http.mjs";


const appHtml = await readFile(new URL("../index.html", import.meta.url), "utf8");

test("Story Projek app sends MCP credentials in Authorization header, never in URL", () => {
  assert.match(appHtml, /Authorization\\":\\"Bearer \\"\\+k/);
  assert.match(appHtml, /Salin endpoint/);
  assert.doesNotMatch(appHtml, /\\/functions\\/v1\\/mcp\\?key=/);
});

// Snapshot of the four destructive tool schemas exposed by the connected
// P_vnext wrapper at audit time. This is connector metadata, not server code.
const pVnextSchemaSnapshot = [
  { name: "delete_project", properties: ["project_id"], required: ["project_id"] },
  { name: "delete_document", properties: ["document_id"], required: ["document_id"] },
  { name: "remove_section", properties: ["project_id", "section"], required: ["project_id", "section"] },
  { name: "purge", properties: ["trash_id", "older_than_days"], required: [] },
];

const destructiveTools = [
  {
    name: "delete_project",
    destructive: true,
    description: "Delete a story and its contents.",
    props: { project_id: { type: "string" } },
    req: ["project_id"],
  },
  {
    name: "delete_document",
    destructive: true,
    description: "Delete a chapter or note.",
    props: { document_id: { type: "string" } },
    req: ["document_id"],
  },
  {
    name: "remove_section",
    destructive: true,
    description: "Remove a section.",
    props: { project_id: { type: "string" }, section: { type: "string" } },
    req: ["project_id", "section"],
  },
  {
    name: "purge",
    destructive: true,
    description: "Permanently purge trash.",
    props: {
      trash_id: { type: "string" },
      older_than_days: { type: "number" },
    },
    req: [],
  },
];

test("P_vnext connector schema snapshot exposes no confirm argument on destructive tools", () => {
  assert.deepEqual(
    pVnextSchemaSnapshot.map((tool) => tool.name).sort(),
    destructiveTools.map((tool) => tool.name).sort(),
  );
  for (const schema of pVnextSchemaSnapshot) {
    assert.equal(schema.properties.includes("confirm"), false, schema.name);
    assert.equal(schema.required.includes("confirm"), false, schema.name);
  }
});

test("PR #6 MCP schema requires confirm for all destructive tools and fails closed without it", async () => {
  const calls = [];
  const logs = [];
  const tools = destructiveTools.map((tool) => ({
    ...tool,
    fn: async (args, uid) => {
      calls.push({ name: tool.name, args, uid });
      return { accepted: tool.name };
    },
  }));
  const handle = createMcpProtocolHandler({
    tools,
    logUse: async (...entry) => logs.push(entry),
    instructions: "Compatibility contract test.",
  });

  const listed = await handle({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/list",
    params: {},
  }, "fixture-user", "fixture-token");

  for (const tool of listed.result.tools) {
    assert.equal(tool.inputSchema.properties.confirm.type, "boolean", tool.name);
    assert.ok(tool.inputSchema.required.includes("confirm"), tool.name);
    assert.equal(tool.annotations.destructiveHint, true, tool.name);
  }

  for (const schema of pVnextSchemaSnapshot) {
    const denied = await handle({
      jsonrpc: "2.0",
      id: schema.name,
      method: "tools/call",
      params: {
        name: schema.name,
        arguments: Object.fromEntries(schema.properties.map((key) => [key,
          key === "older_than_days" ? 30 : "fixture-id",
        ])),
      },
    }, "fixture-user", "fixture-token");

    assert.equal(denied.result.isError, true, schema.name);
    assert.match(denied.result.content[0].text, /Pengesahan eksplisit diperlukan/);
  }

  assert.equal(calls.length, 0, "no destructive fixture function may run without confirmation");
});

test("Story Projek bridge two-step confirmation handshake works over local HTTP", async () => {
  const calls = [];
  const logs = [];
  const tools = [{
    name: "delete_document",
    destructive: true,
    description: "Delete a chapter or note.",
    props: { document_id: { type: "string" } },
    req: ["document_id"],
    fn: async (args, uid) => {
      calls.push({ args, uid });
      return { deleted: args.document_id };
    },
  }];
  const cors = { "Access-Control-Allow-Origin": "*", "Content-Type": "application/json" };
  const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: cors });
  const text = (value) => new Response(value, { headers: { ...cors, "Content-Type": "text/plain" } });
  const logUse = async (...entry) => logs.push(entry);
  const handle = createMcpProtocolHandler({ tools, logUse, instructions: "Bridge compatibility fixture." });
  const direct = createDirectToolExecutor({ tools, logUse, json });
  const handler = createMcpHttpHandler({
    authenticate: async () => ({ uid: "bridge-fixture-user", tid: "bridge-fixture-token" }),
    tools,
    handle,
    direct,
    manual: () => "fixture",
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
  const bridgeCall = (confirm) => fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      tool: "delete_document",
      args: { document_id: "fixture-document" },
      confirm,
    }),
  });

  try {
    // Mirrors bridgeCall(..., false) in the app's bridgeRun().
    const challenge = await bridgeCall(false);
    assert.equal(challenge.status, 409);
    const challengeBody = await challenge.json();
    assert.equal(challengeBody.needs_confirmation, true);
    assert.equal(challengeBody.ok, false);
    assert.equal(calls.length, 0);

    // Mirrors the second bridgeCall(..., true) after the user accepts window.confirm().
    const accepted = await bridgeCall(true);
    assert.equal(accepted.status, 200);
    const acceptedBody = await accepted.json();
    assert.equal(acceptedBody.ok, true);
    assert.deepEqual(acceptedBody.result, { deleted: "fixture-document" });
    assert.deepEqual(calls, [{
      args: { document_id: "fixture-document" },
      uid: "bridge-fixture-user",
    }]);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
