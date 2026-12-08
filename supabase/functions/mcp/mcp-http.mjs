import { toolAccessError } from "./security-guards.mjs";

/** Preserve all supported authentication transports, including standard Bearer headers. */
export function extractMcpToken(request) {
  // Credentials in URLs are rejected by the HTTP router; only headers are trusted.
  const apiKey = request.headers.get("x-api-key");
  if (apiKey) return apiKey;
  const bearer = (request.headers.get("authorization") || "").match(/^Bearer\s+(.+)$/i);
  return bearer ? bearer[1] : null;
}

/** Preserve the legacy direct-GET query coercion rules for scalar and comma-list arguments. */
export function coerceToolQuery(tool, searchParams) {
  const skip = new Set(["key", "token", "do", "confirm"]);
  const args = {};
  for (const [key, value] of searchParams) {
    if (skip.has(key)) continue;
    const type = tool?.props?.[key]?.type;
    args[key] = type === "boolean"
      ? /^(1|true|yes)$/i.test(value)
      : type === "number"
      ? Number(value)
      : type === "array"
      ? value.split(",").map((item) => item.trim()).filter(Boolean)
      : value;
  }
  return args;
}

/**
 * Builds the MCP JSON-RPC message handler. This is the same protocol path used
 * by the production HTTP endpoint and is dependency-injected for integration tests.
 */
export function createMcpProtocolHandler({ tools, logUse, instructions, accessError = toolAccessError }) {
  return async function handle(message, uid, tokenId) {
    if (!message || message.id === undefined || message.id === null) return null;
    const ok = (result) => ({ jsonrpc: "2.0", id: message.id, result });
    switch (message.method) {
      case "initialize":
        return ok({
          protocolVersion: message.params?.protocolVersion || "2025-03-26",
          capabilities: { tools: {} },
          serverInfo: { name: "penulisan", version: "4.1.0" },
          instructions,
        });
      case "ping":
        return ok({});
      case "tools/list":
        return ok({
          tools: tools.map((tool) => ({
            name: tool.name,
            description: tool.description,
            inputSchema: {
              type: "object",
              properties: {
                ...tool.props,
                ...(tool.destructive ? {
                  confirm: {
                    type: "boolean",
                    description: "Required: true only after the user explicitly confirms this destructive action.",
                  },
                } : {}),
              },
              required: tool.destructive ? [...tool.req, "confirm"] : tool.req,
            },
            annotations: {
              readOnlyHint: !!tool.ro,
              destructiveHint: !!tool.destructive,
            },
          })),
        });
      case "tools/call": {
        const tool = tools.find((item) => item.name === message.params?.name);
        if (!tool) {
          return { jsonrpc: "2.0", id: message.id, error: { code: -32602, message: "Tool tidak wujud" } };
        }
        const suppliedArgs = message.params?.arguments || {};
        const confirmed = suppliedArgs.confirm === true;
        const args = { ...suppliedArgs };
        delete args.confirm;
        const denied = accessError(tool, "mcp", confirmed);
        if (denied) {
          await logUse(uid, tokenId, tool, args, false, denied);
          return ok({
            content: [{ type: "text", text: denied }],
            isError: true,
          });
        }
        try {
          const result = await tool.fn(args, uid);
          await logUse(uid, tokenId, tool, args, true);
          return ok({ content: [{ type: "text", text: JSON.stringify(result, null, 2) }] });
        } catch (error) {
          await logUse(uid, tokenId, tool, args, false, error?.message);
          return ok({
            content: [{ type: "text", text: "Ralat: " + (error?.message || String(error)) }],
            isError: true,
          });
        }
      }
      default:
        return { jsonrpc: "2.0", id: message.id, error: { code: -32601, message: "Method not found" } };
    }
  };
}

/** Builds the direct JSON endpoint executor, including server-side policy checks. */
export function createDirectToolExecutor({ tools, logUse, json, accessError = toolAccessError }) {
  return async function direct(name, args, uid, confirmed, tokenId) {
    const tool = tools.find((item) => item.name === name);
    if (!tool) {
      return json({
        ok: false,
        error: "Tindakan tidak wujud: " + name,
        tindakan: tools.map((item) => item.name),
      }, 404);
    }
    const denied = accessError(tool, "post", confirmed);
    if (denied) {
      await logUse(uid, tokenId, tool, args, false, denied);
      return json({
        ok: false,
        needs_confirmation: !!tool.destructive && !confirmed,
        error: denied,
      }, tool.destructive && !confirmed ? 409 : 405);
    }
    try {
      const result = await tool.fn(args || {}, uid);
      await logUse(uid, tokenId, tool, args, true);
      return json({ ok: true, result });
    } catch (error) {
      await logUse(uid, tokenId, tool, args, false, error?.message);
      return json({ ok: false, error: error?.message || String(error) }, 400);
    }
  };
}

/**
 * Production HTTP router. Authentication remains injected so production can
 * use the hashed Supabase token lookup while tests exercise the real routing.
 */
export function createMcpHttpHandler({
  authenticate,
  tools,
  handle,
  direct,
  manual,
  coerce,
  json,
  text,
  cors,
  accessError = toolAccessError,
}) {
  return async function mcpHttpHandler(request) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "POST" && request.method !== "GET") {
      return new Response("Penulisan MCP server. Gunakan POST atau GET.", { status: 405, headers: cors });
    }

    const url = new URL(request.url);
    if (url.searchParams.has("key") || url.searchParams.has("token")) {
      return json({
        jsonrpc: "2.0",
        id: null,
        error: {
          code: -32600,
          message: "Token melalui query URL tidak disokong. Gunakan Authorization: Bearer atau x-api-key header.",
        },
      }, 400);
    }
    const auth = await authenticate(request, url);
    if (auth instanceof Response) return auth;
    if (!auth?.uid) {
      return json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Token tidak sah atau telah dibatalkan" } }, 401);
    }
    const { uid, tid } = auth;

    if (request.method === "GET") {
      const name = url.searchParams.get("do");
      if (!name) {
        // Streamable HTTP is stateless: standalone GET/SSE is not implemented.
        // Return the protocol-permitted 405 probe response instead of plain-text
        // manual content when an MCP client requests an event stream.
        const acceptsEventStream = (request.headers.get("accept") || "")
          .split(",")
          .some((value) => value.trim().split(";")[0].toLowerCase() === "text/event-stream");
        if (acceptsEventStream) {
          return new Response(null, { status: 405, headers: { ...cors, "Allow": "POST, OPTIONS" } });
        }
        return text(manual(`${url.origin}${url.pathname}`));
      }
      const tool = tools.find((item) => item.name === name);
      if (tool && accessError(tool, "get", false)) {
        return json({
          ok: false,
          error: "GET hanya dibenarkan untuk tindakan baca sahaja. Gunakan POST untuk semua perubahan.",
        }, 405);
      }
      return direct(name, tool ? coerce(tool, url.searchParams) : {}, uid, false, tid);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
    }

    if (body && !Array.isArray(body) && typeof body.tool === "string" && body.jsonrpc === undefined) {
      return direct(body.tool, body.args, uid, body.confirm === true || body.confirm === "yes", tid);
    }
    if (Array.isArray(body)) {
      const results = (await Promise.all(body.map((message) => handle(message, uid, tid))).then((items) => items.filter(Boolean)));
      return results.length ? json(results) : new Response(null, { status: 202, headers: cors });
    }
    const result = await handle(body, uid, tid);
    return result ? json(result) : new Response(null, { status: 202, headers: cors });
  };
}
