/**
 * Verify a Supabase OAuth access token for the MCP endpoint.
 *
 * getClaims() performs cryptographic JWT verification against Supabase Auth's
 * signing keys. This module then applies the application-specific issuer,
 * audience, role, expiry, and OAuth-client claim checks.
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
    .match(/^Bearer\s+(.+)$/i)?.[1] ?? null;
  if (!token) return null;

  try {
    const { data, error } = await db.auth.getClaims(token);
    const claims = data?.claims;
    if (error || !claims || typeof claims !== "object") return null;

    const issuer = String(baseUrl || "").replace(/\/+$/, "") + "/auth/v1";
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

    if (
      claims.iss !== issuer ||
      claims.role !== "authenticated" ||
      !audienceOk ||
      !subject ||
      !userId ||
      (claims.user_id != null && claims.user_id !== subject) ||
      !expiryOk ||
      !clientIdOk
    ) return null;

    return { uid: userId, tid: null };
  } catch {
    // Invalid, expired, or unverifiable tokens fail closed.
    return null;
  }
}
