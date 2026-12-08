import test from "node:test";
import assert from "node:assert/strict";
import { authenticateOAuthBearer } from "../supabase/functions/mcp/mcp-auth.mjs";

const BASE_URL = "https://project-ref.supabase.co";
const NOW = 1_800_000_000;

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
    ...overrides,
  };
}

function dbWithClaims(value, error = null) {
  return {
    auth: {
      getClaims: async (token) => {
        assert.equal(token, "signed-access-token");
        return { data: { claims: value }, error };
      },
    },
  };
}

const authenticate = (value, headers = { authorization: "Bearer signed-access-token" }, error = null) =>
  authenticateOAuthBearer({
    request: request(headers),
    db: dbWithClaims(value, error),
    baseUrl: BASE_URL,
    nowSeconds: () => NOW,
  });

test("accepts verified Supabase OAuth claims and returns the authenticated user id", async () => {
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
