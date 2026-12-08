import test from "node:test";
import assert from "node:assert/strict";
import { buildDocumentReadResult } from "../supabase/functions/mcp/document-result.mjs";

test("get_document returns full Markdown under markdown, never top-level content", () => {
  const markdown = "# Bab Ujian\n\nTeks **penuh** dengan aksara Melayu: cerita, dunia, watak.\n\nconst ok = true;";
  const result = buildDocumentReadResult(
    { id: "doc-1", project_id: "project-1", title: "Bab Ujian", version: 7, words: 12 },
    markdown,
    1,
  );

  assert.equal(result.id, "doc-1");
  assert.equal(result.version, 7);
  assert.equal(result.markdown, markdown);
  assert.equal(result.read_minutes, 1);
  assert.equal(Object.hasOwn(result, "content"), false);
});

test("get_document preserves a legitimately empty Markdown body", () => {
  const result = buildDocumentReadResult(
    { id: "doc-empty", project_id: "project-1", title: "Empty Content Fixture", version: 1, words: 0 },
    "",
    1,
  );

  assert.equal(result.id, "doc-empty");
  assert.equal(result.markdown, "");
  assert.equal(result.read_minutes, 1);
  assert.equal(Object.hasOwn(result, "content"), false);
});

test("MCP text content parses without confusing manuscript Markdown with protocol content blocks", () => {
  const markdown = "# Tajuk\n\nBaris pertama\nBaris kedua — aksara Unicode ✓";
  const document = buildDocumentReadResult({ id: "doc-2", section: "Nota" }, markdown, 2);
  const wire = {
    jsonrpc: "2.0",
    id: 9,
    result: { content: [{ type: "text", text: JSON.stringify(document) }] },
  };

  assert.ok(Array.isArray(wire.result.content));
  const parsed = JSON.parse(wire.result.content[0].text);
  assert.equal(parsed.markdown, markdown);
  assert.equal(parsed.id, "doc-2");
  assert.equal(Object.hasOwn(parsed, "content"), false);
});

test("legacy content in summary is stripped defensively", () => {
  const result = buildDocumentReadResult({ id: "doc-3", content: "legacy" }, "# Canonical", 1);
  assert.deepEqual(result, { id: "doc-3", markdown: "# Canonical", read_minutes: 1 });
});
