import test from "node:test";
import assert from "node:assert/strict";
import { authenticateOAuthBearer } from "../supabase/functions/mcp/mcp-auth.mjs";

const BASE_URL = "https://project-ref.supabase.co";
const NOW = 1_800_000_000;
const SESSION_ID = "11111111-1111-4111-8111-111111111111";

function request(headers = {}) {
  return new Request("https://project-ref.supabase.co/functions/v1/mcp", { headers });
}

function claims(overrides = {}) {
  return {
    iss: BASE_URL + "/auth/v1",
    aud: "authenticated",
    role: "authenticated",
    sub: "user-123",
    user_id: "user-123",
    exp: NOW + 3600,
    client_id: "oauth-client-uuid",
    session_id: SESSION_ID,
    ...overrides,
  };
}

function dbWithClaims(value, error = null, sessionActive = true, sessionError = null) {
  return {
    auth: {
      getClaims: async (token) => {
        assert.equal(token, "signed-access-token");
        return { data: { claims: value }, error };
      },
    },
    rpc: async (name, args) => {
      assert.equal(name, "is_mcp_auth_session_active");
      assert.deepEqual(args, {
        p_session_id: value?.session_id,
        p_user_id: value?.user_id ?? value?.sub,
      });
      return { data: sessionActive, error: sessionError };
    },
  };
}

const authenticate = (
  value,
  headers = { authorization: "Bearer signed-access-token" },
  error = null,
  sessionActive = true,
  sessionError = null,
) =>
  authenticateOAuthBearer({
    request: request(headers),
    db: dbWithClaims(value, error, sessionActive, sessionError),
    baseUrl: BASE_URL,
    nowSeconds: () => NOW,
  });

test("accepts verified OAuth claims only when the associated Auth session is active", async () => {
  assert.deepEqual(await authenticate(claims()), { uid: "user-123", tid: null });
});

test("accepts authenticated audience when represented as an array", async () => {
  assert.deepEqual(await authenticate(claims({ aud: ["authenticated", "other"] })), {
    uid: "user-123",
    tid: null,
  });
});

test("rejects missing bearer token without calling claim verification", async () => {
  let calls = 0;
  const result = await authenticateOAuthBearer({
    request: request(),
    db: { auth: { getClaims: async () => { calls++; return { data: { claims: claims() } }; } } },
    baseUrl: BASE_URL,
    nowSeconds: () => NOW,
  });
  assert.equal(result, null);
  assert.equal(calls, 0);
});

test("does not reinterpret an explicit x-api-key as an OAuth bearer token", async () => {
  let calls = 0;
  const result = await authenticateOAuthBearer({
    request: request({ authorization: "Bearer signed-access-token", "x-api-key": "legacy-key" }),
    db: { auth: { getClaims: async () => { calls++; return { data: { claims: claims() } }; } } },
    baseUrl: BASE_URL,
    nowSeconds: () => NOW,
  });
  assert.equal(result, null);
  assert.equal(calls, 0);
});

test("rejects wrong issuer, role, or audience", async () => {
  for (const override of [
    { iss: "https://attacker.example/auth/v1" },
    { role: "anon" },
    { aud: "anon" },
  ]) {
    assert.equal(await authenticate(claims(override)), null);
  }
});

test("rejects expired tokens and tokens without OAuth client identity", async () => {
  assert.equal(await authenticate(claims({ exp: NOW })), null);
  assert.equal(await authenticate(claims({ client_id: "" })), null);
  assert.equal(await authenticate(claims({ client_id: null })), null);
});

test("rejects missing or malformed session_id claims", async () => {
  assert.equal(await authenticate(claims({ session_id: null })), null);
  assert.equal(await authenticate(claims({ session_id: "not-a-uuid" })), null);
});

test("rejects revoked sessions and session lookup failures", async () => {
  assert.equal(await authenticate(claims(), undefined, null, false), null);
  assert.equal(await authenticate(claims(), undefined, null, true, new Error("database unavailable")), null);
});

test("rejects mismatched sub and user_id claims", async () => {
  assert.equal(await authenticate(claims({ user_id: "another-user" })), null);
});

test("fails closed when Supabase JWT verification returns an error or throws", async () => {
  assert.equal(await authenticate(claims(), undefined, new Error("invalid signature")), null);
  const result = await authenticateOAuthBearer({
    request: request({ authorization: "Bearer signed-access-token" }),
    db: { auth: { getClaims: async () => { throw new Error("verification unavailable"); } } },
    baseUrl: BASE_URL,
    nowSeconds: () => NOW,
  });
  assert.equal(result, null);
});
