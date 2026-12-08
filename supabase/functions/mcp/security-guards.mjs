/**
 * Server-side MCP access policy shared by JSON-RPC and direct HTTP routes.
 * Tool annotations are descriptive only; this function is the enforcement point.
 */
export function toolAccessError(tool, transport, confirmed = false) {
  if (transport === "get" && !tool?.ro) {
    return "GET hanya dibenarkan untuk tindakan baca sahaja. Gunakan POST untuk semua perubahan.";
  }
  if (tool?.destructive && !confirmed) {
    return "Pengesahan eksplisit diperlukan. Minta persetujuan pengguna dahulu, kemudian hantar confirm=true.";
  }
  return null;
}
