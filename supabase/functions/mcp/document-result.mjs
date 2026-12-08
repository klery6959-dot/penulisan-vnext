// Keep manuscript Markdown out of the MCP CallToolResult.content namespace.
// The gateway serializes this value inside a protocol content block; a top-level
// application property named "content" is ambiguous to some MCP adapters.
export function buildDocumentReadResult(summary, markdown, readMinutes) {
  const { content: _legacyContent, ...safeSummary } = summary ?? {};
  return {
    ...safeSummary,
    markdown: String(markdown ?? ""),
    read_minutes: Number(readMinutes ?? 1),
  };
}
