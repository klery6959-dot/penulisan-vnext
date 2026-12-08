import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createMcpHttpHandler } from "../supabase/functions/mcp/mcp-http.mjs";

const source = await readFile(new URL("../supabase/functions/mcp/index.ts", import.meta.url), "utf8");
const block = source.match(/const CORS = \{([\s\S]*?)\n\};/);
assert.ok(block, "production CORS policy must exist");

function header(name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = block[1].match(new RegExp('"' + escaped + '"\\s*:\\s*"([^"]*)"'));
  assert.ok(match, "production CORS policy must define " + name);
  return match[1];
}

const cors = {
  "Access-Control-Allow-Origin": header("Access-Control-Allow-Origin"),
  "Access-Control-Allow-Headers": header("Access-Control-Allow-Headers"),
  "Access-Control-Allow-Methods": header("Access-Control-Allow-Methods"),
  "Access-Control-Expose-Headers": header("Access-Control-Expose-Headers"),
};

test("production CORS permits bearer, API-key and MCP browser preflight headers", async () => {
  const handler = createMcpHttpHandler({
    authenticate: async () => { throw new Error("OPTIONS must not authenticate"); },
    tools: [],
    handle: async () => null,
    direct: async () => null,
    manual: () => "",
    coerce: () => ({}),
    json: (value, status = 200) => new Response(JSON.stringify(value), { status, headers: cors }),
    text: (value) => new Response(value, { headers: cors }),
    cors,
  });

  const response = await handler(new Request("https://example.test/functions/v1/mcp", {
    method: "OPTIONS",
    headers: {
      Origin: "https://chatgpt.com",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "authorization, content-type, x-api-key, mcp-session-id, mcp-protocol-version",
    },
  }));

  assert.equal(response.status, 204);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "*");
  const allowed = response.headers.get("Access-Control-Allow-Headers").toLowerCase().split(",").map((x) => x.trim());
  for (const required of ["authorization", "content-type", "x-api-key", "mcp-session-id", "mcp-protocol-version"]) {
    assert.ok(allowed.includes(required), "missing CORS request header: " + required);
  }
  const methods = response.headers.get("Access-Control-Allow-Methods").split(",").map((x) => x.trim());
  assert.ok(methods.includes("POST"));
  assert.ok(methods.includes("OPTIONS"));
  assert.ok(response.headers.get("Access-Control-Expose-Headers").split(",").map((x) => x.trim().toLowerCase()).includes("x-request-id"));
  assert.equal(response.headers.has("Access-Control-Allow-Credentials"), false,
    "wildcard origin must not be combined with credentialed browser cookies");
  assert.match(response.headers.get("X-Request-Id"), /^[0-9a-f-]{36}$/i);
});

test("production CORS policy remains stateless and does not advertise cookie credentials", () => {
  assert.equal(cors["Access-Control-Allow-Origin"], "*");
  assert.equal(/Access-Control-Allow-Credentials/i.test(block[1]), false);
  assert.ok(cors["Access-Control-Allow-Headers"].toLowerCase().includes("authorization"));
  assert.ok(cors["Access-Control-Allow-Headers"].toLowerCase().includes("x-api-key"));
});
