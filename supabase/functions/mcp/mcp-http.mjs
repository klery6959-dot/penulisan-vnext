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
export function paginateItems(items, { limit, offset, defaultLimit = 50, maxLimit = 200 } = {}) {
  const pageLimit = limit === undefined || limit === null ? defaultLimit : Math.min(Number(limit), maxLimit);
  const pageOffset = offset === undefined || offset === null ? 0 : Number(offset);
  if (!Number.isInteger(pageLimit) || pageLimit < 1) throw new RangeError("limit mesti integer antara 1 dan " + maxLimit);
  if (!Number.isInteger(pageOffset) || pageOffset < 0) throw new RangeError("offset mesti integer sifar atau lebih");
  const total = items.length;
  return { items: items.slice(pageOffset, pageOffset + pageLimit), total, limit: pageLimit, offset: pageOffset, has_more: pageOffset + pageLimit < total };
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
      : type === "number" || type === "integer"
      ? Number(value)
      : type === "array"
      ? value.split(",").map((item) => item.trim()).filter(Boolean)
      : value;
  }
  return args;
}

/** Validate runtime arguments against the tool's advertised JSON schema. */
export function validateToolArguments(tool, args, { allowConfirm = false, requireConfirm = false } = {}) {
  const properties = tool?.props ?? {};
  const required = [...(tool?.req ?? [])];
  const rootProperties = { ...properties };
  if (allowConfirm || requireConfirm) {
    rootProperties.confirm = { type: "boolean", description: "Explicit confirmation for a destructive action." };
  }
  if (requireConfirm) required.push("confirm");
  const errors = [];
  const schema = { type: "object", properties: rootProperties, required };

  function visit(value, rule, path) {
    if (!rule || typeof rule !== "object") return;
    const type = rule.type;
    const valid = type === "object"
      ? value !== null && typeof value === "object" && !Array.isArray(value)
      : type === "array"
      ? Array.isArray(value)
      : type === "string"
      ? typeof value === "string"
      : type === "number"
      ? typeof value === "number" && Number.isFinite(value)
      : type === "integer"
      ? Number.isInteger(value)
      : type === "boolean"
      ? typeof value === "boolean"
      : true;
    if (!valid) {
      errors.push(path + " mesti " + (type || "mempunyai jenis yang sah"));
      return;
    }
    if (type === "object") {
      const props = rule.properties ?? {};
      for (const key of rule.required ?? []) {
        if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push(path + "." + key + " wajib diisi");
      }
      for (const [key, child] of Object.entries(value)) {
        if (!Object.prototype.hasOwnProperty.call(props, key)) errors.push(path + "." + key + " tidak dikenali");
        else visit(child, props[key], path + "." + key);
      }
    } else if (type === "array") {
      if (rule.minItems != null && value.length < rule.minItems) errors.push(path + " terlalu pendek");
      if (rule.maxItems != null && value.length > rule.maxItems) errors.push(path + " melebihi had " + rule.maxItems + " item");
      if (rule.items) value.forEach((item, index) => visit(item, rule.items, path + "[" + index + "]"));
    } else if (type === "string") {
      if (rule.minLength != null && value.length < rule.minLength) errors.push(path + " terlalu pendek");
      if (rule.maxLength != null && value.length > rule.maxLength) errors.push(path + " terlalu panjang");
    } else if (type === "number" || type === "integer") {
      if (rule.minimum != null && value < rule.minimum) errors.push(path + " di bawah nilai minimum");
      if (rule.maximum != null && value > rule.maximum) errors.push(path + " melebihi nilai maksimum");
    }
  }

  visit(args, schema, "arguments");
  return errors.length ? "Argumen tidak sah: " + errors.slice(0, 10).join("; ") : null;
}

function closeSchema(rule) {
  if (!rule || typeof rule !== "object" || Array.isArray(rule)) return rule;
  const out = { ...rule };
  if (out.properties && typeof out.properties === "object") {
    out.properties = Object.fromEntries(Object.entries(out.properties).map(([key, value]) => [key, closeSchema(value)]));
    out.additionalProperties = false;
  }
  if (out.items) out.items = closeSchema(out.items);
  return out;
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
                ...Object.fromEntries(Object.entries(tool.props).map(([key, value]) => [key, closeSchema(value)])),
                ...(tool.destructive ? {
                  confirm: {
                    type: "boolean",
                    description: "Required: true only after the user explicitly confirms this destructive action.",
                  },
                } : {}),
              },
              required: tool.destructive ? [...tool.req, "confirm"] : tool.req,
              additionalProperties: false,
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
        const suppliedArgs = message.params?.arguments ?? {};
        const validationError = validateToolArguments(tool, suppliedArgs, { allowConfirm: !!tool.destructive });
        if (validationError) {
          return { jsonrpc: "2.0", id: message.id, error: { code: -32602, message: validationError } };
        }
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
    const suppliedArgs = args ?? {};
    const validationError = validateToolArguments(tool, suppliedArgs);
    if (validationError) {
      await logUse(uid, tokenId, tool, suppliedArgs, false, validationError);
      return json({ ok: false, error: validationError }, 400);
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
      const result = await tool.fn(suppliedArgs, uid);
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
    const requestId = crypto.randomUUID();
    const finalize = async (response) => {
      const headers = new Headers(response.headers);
      headers.set("X-Request-Id", requestId);
      if (response.body && (headers.get("Content-Type") || "").includes("application/json")) {
        try {
          const payload = await response.clone().json();
          if (Array.isArray(payload)) {
            for (const item of payload) if (item && typeof item === "object") item.request_id = requestId;
          } else if (payload && typeof payload === "object") payload.request_id = requestId;
          return new Response(JSON.stringify(payload), { status: response.status, statusText: response.statusText, headers });
        } catch { /* Preserve malformed downstream JSON. */ }
      }
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    };
    if (request.method === "OPTIONS") return finalize(new Response(null, { status: 204, headers: cors }));
    if (request.method !== "POST" && request.method !== "GET") {
      return finalize(new Response("Penulisan MCP server. Gunakan POST atau GET.", { status: 405, headers: cors }));
    }

    const url = new URL(request.url);
    if (url.searchParams.has("key") || url.searchParams.has("token")) {
      return finalize(json({
        jsonrpc: "2.0",
        id: null,
        error: {
          code: -32600,
          message: "Token melalui query URL tidak disokong. Gunakan Authorization: Bearer atau x-api-key header.",
        },
      }, 400));
    }
    const auth = await authenticate(request, url);
    if (auth instanceof Response) return finalize(auth);
    if (!auth?.uid) {
      return finalize(json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Token tidak sah atau telah dibatalkan" } }, 401));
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
          return finalize(new Response(null, { status: 405, headers: { ...cors, "Allow": "POST, OPTIONS" } }));
        }
        return finalize(text(manual(`${url.origin}${url.pathname}`)));
      }
      const tool = tools.find((item) => item.name === name);
      if (tool && accessError(tool, "get", false)) {
        return finalize(json({
          ok: false,
          error: "GET hanya dibenarkan untuk tindakan baca sahaja. Gunakan POST untuk semua perubahan.",
        }, 405));
      }
      return finalize(await direct(name, tool ? coerce(tool, url.searchParams) : {}, uid, false, tid));
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return finalize(json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400));
    }

    if (body && !Array.isArray(body) && typeof body.tool === "string" && body.jsonrpc === undefined) {
      return finalize(await direct(body.tool, body.args, uid, body.confirm === true || body.confirm === "yes", tid));
    }
    if (Array.isArray(body)) {
      const results = (await Promise.all(body.map((message) => handle(message, uid, tid))).then((items) => items.filter(Boolean)));
      return finalize(results.length ? json(results) : new Response(null, { status: 202, headers: cors }));
    }
    const result = await handle(body, uid, tid);
    return finalize(result ? json(result) : new Response(null, { status: 202, headers: cors }));
  };
}
