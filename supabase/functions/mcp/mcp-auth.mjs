/**
 * Verify a Supabase OAuth access token for the MCP endpoint.
 *
 * getClaims() verifies JWT signature and expiry. We additionally require a
 * live Auth session row so a signed-out/revoked session cannot keep using an
 * otherwise-unexpired access token.
 */
export async function authenticateOAuthBearer({
  request,
  db,
  baseUrl,
  nowSeconds = () => Math.floor(Date.now() / 1000),
}) {
  // An explicit API key is a separate credential transport; never reinterpret it as OAuth.
  if (request.headers.get("x-api-key")) return null;

  const token = (request.headers.get("authorization") || "")
    .match(/^Bearer\\s+(.+)$/i)?.[1] ?? null;
  if (!token) return null;

  try {
    const { data, error } = await db.auth.getClaims(token);
    const claims = data?.claims;
    if (error || !claims || typeof claims !== "object") return null;

    const issuer = String(baseUrl || "").replace(/\\/+$/, "") + "/auth/v1";
    const audience = claims.aud;
    const audienceOk = audience === "authenticated" ||
      (Array.isArray(audience) && audience.includes("authenticated"));
    const subject = typeof claims.sub === "string" && claims.sub.length > 0
      ? claims.sub
      : null;
    const userId = typeof claims.user_id === "string" && claims.user_id.length > 0
      ? claims.user_id
      : subject;
    const expiryOk = typeof claims.exp === "number" &&
      Number.isFinite(claims.exp) && claims.exp > nowSeconds();
    const clientIdOk = typeof claims.client_id === "string" &&
      claims.client_id.trim().length > 0;
    const sessionId = typeof claims.session_id === "string"
      ? claims.session_id
      : null;
    const sessionIdOk = !!sessionId &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId);

    if (
      claims.iss !== issuer ||
      claims.role !== "authenticated" ||
      !audienceOk ||
      !subject ||
      !userId ||
      (claims.user_id != null && claims.user_id !== subject) ||
      !expiryOk ||
      !clientIdOk ||
      !sessionIdOk
    ) return null;

    // Supabase removes auth.sessions rows on sign-out. Fail closed on missing
    // sessions, ownership mismatch, expired not_after, or RPC/database errors.
    const session = await db.rpc("is_mcp_auth_session_active", {
      p_session_id: sessionId,
      p_user_id: userId,
    });
    if (session.error || session.data !== true) return null;

    return { uid: userId, tid: null };
  } catch {
    // Invalid, expired, revoked, or unverifiable tokens fail closed.
    return null;
  }
}
