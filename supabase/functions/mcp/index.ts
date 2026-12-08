import { createClient } from "npm:@supabase/supabase-js@2";
import { buildDocumentReadResult } from "./document-result.mjs";
import { createMcpHttpHandler, createMcpProtocolHandler, createDirectToolExecutor, extractMcpToken, coerceToolQuery, paginateItems } from "./mcp-http.mjs";
import { authenticateOAuthBearer } from "./mcp-auth.mjs";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, mcp-session-id, mcp-protocol-version, x-client-info, apikey, x-api-key",
  "Access-Control-Allow-Methods": "POST, GET, DELETE, OPTIONS",
  "Access-Control-Expose-Headers": "WWW-Authenticate, X-Request-Id",
};

/* ---- peraturan sama seperti app (index.html) ---- */
const DEF_SECTIONS = ["Watak", "Dunia", "Plot", "Nota"];
const titleOf = (t: string) => {
  const l = (t || "").split("\n").find((x) => x.trim()) || "";
  return l.replace(/^[#>\-*\s]+/, "").replace(/[*_`~]/g, "").trim().slice(0, 60) || "Tanpa tajuk";
};
const snip = (t: string) => (t || "").split("\n").filter((x) => x.trim()).slice(1).join(" ").replace(/[#>*_`~|-]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
// Serasi dengan app lama: bahagian juga disimpan sebagai awalan tajuk "[Watak] Tajuk" (selain section_id).
const secOf = (t: string) => { const m = /^\[([^\]\n]{1,20})\]\s/.exec(t || ""); return m ? m[1] : ""; };
const stripSec = (t: string) => (t || "").replace(/^\[[^\]\n]{1,20}\]\s/, "");
const cleanSec = (s: unknown) => {
  const n = String(s ?? "").replace(/[\[\]<>"'&]/g, "").trim().slice(0, 20);
  return n.toLowerCase() === "bab" ? "" : n; // "Bab" = bab biasa (tiada bahagian)
};
const mkTitle = (sec: string, content: string) => (sec ? `[${sec}] ` : "") + titleOf(content);
const words = (t: string) => { t = (t || "").trim(); return t ? t.split(/\s+/).length : 0; };
const readMin = (w: number) => Math.max(1, Math.round(w / 200));
const fname = (s: string) => String(s || "").replace(/[\\\/:*?"<>|\u0000-\u001f]+/g, "-").replace(/^[\s.]+|[\s.]+$/g, "").slice(0, 60) || "tanpa-nama";
const uniq = (seen: Record<string, number>, n: string, ext: string) => {
  let k = n, i = 2;
  while (seen[(k + ext).toLowerCase()]) k = `${n} (${i++})`;
  seen[(k + ext).toLowerCase()] = 1;
  return k + ext;
};

// deno-lint-ignore no-explicit-any
const must = (r: { data: any; error: any }): any => {
  if (r.error) throw new Error(r.error.message);
  if (r.data == null) throw new Error("Tidak dijumpai");
  return r.data;
};
const now = () => new Date().toISOString();
const sha256 = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))).map((b) => b.toString(16).padStart(2, "0")).join("");

// Nama bahagian: dari jadual sections (section_id), jika tiada guna awalan tajuk (data lama).
// deno-lint-ignore no-explicit-any
const secName = (d: any): string => d?.sections?.name ?? secOf(d?.title);
const DOC_COLS = "id,project_id,title,content,created_at,updated_at,position,version,section_id,sections(name)";
const DOC_OUT = "id,project_id,title,created_at,updated_at,version,words,section_id,sections(name)";

// deno-lint-ignore no-explicit-any
async function pageAll(make: (from: number, to: number) => any): Promise<any[]> {
  // deno-lint-ignore no-explicit-any
  const out: any[] = [];
  const size = 1000;
  for (let from = 0; ; from += size) {
    const r = await make(from, from + size - 1);
    if (r.error) throw new Error(r.error.message);
    out.push(...(r.data ?? []));
    if (!r.data || r.data.length < size) break;
  }
  return out;
}

async function project(id: string, uid: string) {
  return must(await db.from("projects").select("id,name").eq("id", id).eq("user_id", uid).maybeSingle());
}
async function doc(id: string, uid: string) {
  return must(await db.from("documents").select(DOC_COLS).eq("id", id).eq("user_id", uid).maybeSingle());
}
async function touch(pid: string, uid: string) {
  await db.from("projects").update({ updated_at: now() }).eq("id", pid).eq("user_id", uid);
}
async function ensureSection(pid: string, uid: string, name: string): Promise<string | null> {
  if (!name) return null;
  const find = () => db.from("sections").select("id").eq("project_id", pid).eq("user_id", uid).eq("name", name).maybeSingle();
  const f = await find();
  if (f.error) throw new Error(f.error.message);
  if (f.data) return f.data.id;
  const mx = await db.from("sections").select("position").eq("project_id", pid).eq("user_id", uid).order("position", { ascending: false }).limit(1);
  const pos = (mx.data?.[0]?.position ?? 0) + 1;
  const ins = await db.from("sections").insert({ user_id: uid, project_id: pid, name, position: pos }).select("id").maybeSingle();
  if (ins.error) {
    const again = await find(); // kemungkinan dicipta serentak
    if (again.data) return again.data.id;
    throw new Error(ins.error.message);
  }
  return must(ins).id;
}
// deno-lint-ignore no-explicit-any
const guard = (d: any, a: any) => {
  if (a.if_version !== undefined && a.if_version !== null && Number(a.if_version) !== d.version)
    throw new Error(`Versi dokumen sekarang ${d.version}, bukan ${a.if_version}. Dokumen telah diubah (mungkin dari app). Baca semula dengan get_document.`);
  if (a.if_updated_at && Date.parse(a.if_updated_at) !== Date.parse(d.updated_at))
    throw new Error("Dokumen telah diubah sejak dibaca (mungkin dari app). Baca semula dengan get_document.");
};
const CONFLICT = "Dokumen berubah ketika disimpan (konflik versi). Baca semula dengan get_document dan cuba lagi.";
// deno-lint-ignore no-explicit-any
async function saveDoc(d: any, content: string, uid: string) {
  if (!String(content).trim()) throw new Error("Kandungan kosong. Guna delete_document untuk memadam.");
  const r = await db.from("documents").update({ content, title: mkTitle(secName(d), content) })
    .eq("id", d.id).eq("user_id", uid).eq("version", d.version).select(DOC_OUT).maybeSingle();
  if (r.error) throw new Error(r.error.message);
  if (!r.data) throw new Error(CONFLICT);
  await touch(d.project_id, uid);
  return brief(r.data);
}
// deno-lint-ignore no-explicit-any
const brief = (d: any) => ({
  id: d.id, project_id: d.project_id, title: stripSec(d.title), section: secName(d) || "Bab",
  ...(d.content !== undefined ? { words: words(d.content), preview: snip(d.content), characters: d.content.length } : d.words !== undefined ? { words: d.words } : {}),
  ...(d.position != null ? { position: d.position } : {}),
  ...(d.version != null ? { version: d.version } : {}),
  ...(d.created_at ? { created_at: d.created_at } : {}), updated_at: d.updated_at,
});
async function allDocs(pid: string, uid: string) {
  return await pageAll((a, b) => db.from("documents").select(DOC_COLS).eq("project_id", pid).eq("user_id", uid).order("id").range(a, b));
}
// Susunan baca: bab ikut masa dicipta; bahagian lain ikut nama bahagian kemudian tajuk.
// deno-lint-ignore no-explicit-any
const readOrder = (a: any, b: any) => {
  const sa = secName(a), sb = secName(b);
  if (!sa && sb) return -1;
  if (sa && !sb) return 1;
  if (sa !== sb) return sa.localeCompare(sb);
  const pa = a.position, pb = b.position; // susunan manual (seret) dahulu, selebihnya ikut asal
  if (pa != null && pb != null) return pa - pb;
  if (pa != null) return -1;
  if (pb != null) return 1;
  return sa ? stripSec(a.title).localeCompare(stripSec(b.title)) : Date.parse(a.created_at) - Date.parse(b.created_at);
};
const withHeading = (content: unknown, title: unknown) => {
  let c = String(content ?? "").replace(/\r\n?/g, "\n");
  if (title && !/^\s*#/.test(c)) c = `# ${String(title).trim()}\n\n${c}`;
  return c;
};
// Simpan salinan penuh ke tong sampah sebelum memadam (boleh dipulihkan dengan restore).
// deno-lint-ignore no-explicit-any
async function toTrash(uid: string, kind: string, refId: string, projectId: string, label: string, payload: any): Promise<string> {
  const r = await db.from("trash_items").insert({ user_id: uid, kind, ref_id: refId, project_id: projectId, label, payload }).select("id").maybeSingle();
  if (r.error) throw new Error("Gagal simpan ke tong sampah, tiada apa dipadam: " + r.error.message);
  return must(r).id;
}
const untrash = (id: string) => db.from("trash_items").delete().eq("id", id);

const str = (description: string) => ({ type: "string", description });
const num = (description: string) => ({ type: "number", description });
const ID_P = str("Story (project) ID, UUID");
const ID_D = str("Chapter/note (document) ID, UUID");
const SEC_P = str("Section name, e.g. Watak, Dunia, Plot, Nota or any custom name (max 20 chars, no [ ] < > \" ' &). Empty or \"Bab\" = a normal chapter.");
const IFV = { type: "number", description: "Optional: the document's version from get_document; the write fails if the document changed since" };

// deno-lint-ignore no-explicit-any
type Tool = { name: string; description: string; props: Record<string, unknown>; req: string[]; ro?: boolean; destructive?: boolean; fn: (a: any, uid: string) => Promise<unknown> };

const TOOLS: Tool[] = [
  /* ===== Cerita (projects) ===== */
  {
    name: "list_projects", ro: true,
    description: "List all stories (projects) with chapter count, note count, total chapter words and last activity, in the app's order (newest activity first unless manually ordered).", props: {}, req: [],
    fn: async (_a, uid) => {
      const ps = must(await db.from("projects").select("id,name,created_at,updated_at,position,version").eq("user_id", uid).order("updated_at", { ascending: false }));
      const ds = await pageAll((a, b) => db.from("documents").select("id,project_id,title,words,section_id,sections(name)").eq("user_id", uid).order("id").range(a, b));
      // deno-lint-ignore no-explicit-any
      const out = ps.map((p: any) => {
        const mine = ds.filter((d) => d.project_id === p.id), ch = mine.filter((d) => !secName(d));
        return { ...p, documents: mine.length, chapters: ch.length, notes: mine.length - ch.length, chapter_words: ch.reduce((n, d) => n + (d.words || 0), 0) };
      });
      // deno-lint-ignore no-explicit-any
      return out.filter((p: any) => p.position == null).concat(out.filter((p: any) => p.position != null).sort((x: any, y: any) => x.position - y.position));
    },
  },
  {
    name: "create_project", description: "Create a new story (project) that holds chapters and notes.", props: { name: str("Story name (max 60 chars)") }, req: ["name"],
    fn: async (a, uid) => {
      const name = String(a.name ?? "").trim().slice(0, 60);
      if (!name) throw new Error("Nama kosong");
      return must(await db.from("projects").insert({ user_id: uid, name }).select("id,name").maybeSingle());
    },
  },
  {
    name: "rename_project", description: "Rename a story.", props: { project_id: ID_P, name: str("New name") }, req: ["project_id", "name"],
    fn: async (a, uid) => {
      await project(a.project_id, uid);
      const name = String(a.name ?? "").trim().slice(0, 60);
      if (!name) throw new Error("Nama kosong");
      return must(await db.from("projects").update({ name, updated_at: now() }).eq("id", a.project_id).eq("user_id", uid).select("id,name").maybeSingle());
    },
  },
  {
    name: "delete_project", destructive: true,
    description: "Delete a story AND all its chapters, notes and sections. A full copy is first saved to the trash, so it can be brought back with restore (trash_id in the response). Still confirm with the user first.", props: { project_id: ID_P }, req: ["project_id"],
    fn: async (a, uid) => {
      const p = must(await db.from("projects").select("*").eq("id", a.project_id).eq("user_id", uid).maybeSingle());
      const ds = await pageAll((x, y) => db.from("documents").select("*").eq("project_id", p.id).eq("user_id", uid).order("id").range(x, y));
      const ss = must(await db.from("sections").select("*").eq("project_id", p.id).eq("user_id", uid));
      const tid = await toTrash(uid, "project", p.id, p.id, p.name, { project: p, documents: ds, sections: ss });
      const r = await db.from("projects").delete().eq("id", p.id).eq("user_id", uid);
      if (r.error) { await untrash(tid); throw new Error(r.error.message); }
      return { deleted: p.name, documents_deleted: ds.length, trash_id: tid };
    },
  },
  {
    name: "export_project", ro: true,
    description: "Export a whole story as Markdown, like the app's 'Eksport cerita' (.zip). Default returns one file per chapter/note ({name, content}); with combined=true returns a single Markdown string (chapters in reading order, then notes) that is handy for reading the entire story.",
    props: { project_id: ID_P, combined: { type: "boolean", description: "Return one combined Markdown string instead of separate files" } }, req: ["project_id"],
    fn: async (a, uid) => {
      const p = await project(a.project_id, uid);
      const ds = (await allDocs(a.project_id, uid)).filter((d) => d.content.trim()).sort(readOrder);
      if (a.combined) return { story: p.name, documents: ds.length, markdown: ds.map((d) => d.content.trim()).join("\n\n---\n\n") };
      const seen: Record<string, number> = {};
      return { story: p.name, zip_name: fname(p.name) + ".zip", files: ds.map((d) => ({ name: uniq(seen, fname(d.title), ".md"), content: d.content })) };
    },
  },
  {
    name: "export_all", ro: true,
    description: "Export every story as Markdown files grouped in a folder per story, like the app's 'Eksport semua'. Can be large; prefer export_project for one story.", props: {}, req: [],
    fn: async (_a, uid) => {
      const ps = must(await db.from("projects").select("id,name").eq("user_id", uid).order("created_at")) as { id: string; name: string }[];
      const ds = await pageAll((a, b) => db.from("documents").select(DOC_COLS).eq("user_id", uid).order("id").range(a, b));
      const folders: Record<string, number> = {}, files: { name: string; content: string }[] = [];
      for (const p of ps) {
        const dir = uniq(folders, fname(p.name), ""), seen: Record<string, number> = {};
        ds.filter((d) => d.project_id === p.id && d.content.trim()).sort(readOrder).forEach((d) => files.push({ name: `${dir}/${uniq(seen, fname(d.title), ".md")}`, content: d.content }));
      }
      return { zip_name: `penulisan-${now().slice(0, 10)}.zip`, files };
    },
  },
  {
    name: "get_stats", ro: true,
    description: "Overview of the whole library: totals (stories, chapters, notes, words, trash items) and, per story, chapters, notes, words and last activity.", props: {}, req: [],
    fn: async (_a, uid) => {
      const ps = must(await db.from("projects").select("id,name,updated_at").eq("user_id", uid).order("updated_at", { ascending: false })) as { id: string; name: string; updated_at: string }[];
      const ds = await pageAll((a, b) => db.from("documents").select("id,project_id,title,words,section_id,sections(name)").eq("user_id", uid).order("id").range(a, b));
      const tr = await db.from("trash_items").select("id", { count: "exact", head: true }).eq("user_id", uid);
      const stories = ps.map((p) => {
        const mine = ds.filter((d) => d.project_id === p.id), ch = mine.filter((d) => !secName(d));
        return { id: p.id, name: p.name, chapters: ch.length, notes: mine.length - ch.length, chapter_words: ch.reduce((n, d) => n + (d.words || 0), 0), total_words: mine.reduce((n, d) => n + (d.words || 0), 0), last_activity: p.updated_at };
      });
      return {
        totals: { stories: ps.length, chapters: stories.reduce((n, s) => n + s.chapters, 0), notes: stories.reduce((n, s) => n + s.notes, 0), chapter_words: stories.reduce((n, s) => n + s.chapter_words, 0), total_words: stories.reduce((n, s) => n + s.total_words, 0), trash_items: tr.count ?? 0 },
        stories,
      };
    },
  },

  /* ===== Snapshot ===== */
  {
    name: "create_project_snapshot",
    description: "Create an immutable point-in-time snapshot of a whole story, including its project metadata, sections and all documents. The source story is not modified.",
    props: { project_id: ID_P }, req: ["project_id"],
    fn: async (a, uid) => {
      await project(a.project_id, uid);
      return must(await db.rpc("capture_project_snapshot_for_user_v1", {
        p_project_id: a.project_id, p_user_id: uid,
      }));
    },
  },
  {
    name: "create_document_snapshot",
    description: "Create an immutable point-in-time snapshot of one chapter or note, including its full Markdown content and source metadata. The source document is not modified.",
    props: { document_id: ID_D }, req: ["document_id"],
    fn: async (a, uid) => {
      await doc(a.document_id, uid);
      return must(await db.rpc("capture_document_snapshot_for_user_v1", {
        p_document_id: a.document_id, p_user_id: uid,
      }));
    },
  },
  {
    name: "list_project_snapshots", ro: true,
    description: "List the latest 50 project snapshots owned by the connected user. Optionally filter to one story.",
    props: { project_id: ID_P }, req: [],
    fn: async (a, uid) => {
      if (a.project_id) await project(a.project_id, uid);
      let q = db.from("project_snapshots")
        .select("id,source_project_id,source_project_name,status,format_version,section_count,document_count,captured_at,created_at,manifest_sha256,error")
        .eq("user_id", uid).order("created_at", { ascending: false }).limit(50);
      if (a.project_id) q = q.eq("source_project_id", a.project_id);
      return must(await q);
    },
  },
  {
    name: "list_document_snapshots", ro: true,
    description: "List the latest 50 individual document snapshots owned by the connected user. Optionally filter by document_id or project_id.",
    props: { document_id: ID_D, project_id: ID_P }, req: [],
    fn: async (a, uid) => {
      if (a.document_id) await doc(a.document_id, uid);
      if (a.project_id) await project(a.project_id, uid);
      let q = db.from("document_snapshots")
        .select("id,source_document_id,source_project_id,source_project_name,source_document_title,source_section_name,status,format_version,document_version,captured_at,created_at,payload_sha256,manifest_sha256")
        .eq("user_id", uid).order("created_at", { ascending: false }).limit(50);
      if (a.document_id) q = q.eq("source_document_id", a.document_id);
      if (a.project_id) q = q.eq("source_project_id", a.project_id);
      return must(await q);
    },
  },
  {
    name: "verify_restored_project_against_snapshot", ro: true,
    description: "Verify a restored new project against its source snapshot. Checks snapshot integrity, section/document counts, exact content groups, section mapping, ownership and orphan references. Read-only.",
    props: {
      snapshot_id: str("Source project snapshot ID, UUID"),
      restored_project_id: str("Newly restored project ID, UUID"),
    },
    req: ["snapshot_id", "restored_project_id"],
    fn: async (a, uid) => must(await db.rpc("verify_restored_project_against_snapshot_v1", {
      p_snapshot_id: a.snapshot_id,
      p_restored_project_id: a.restored_project_id,
      p_user_id: uid,
    })),
  },
  {
    name: "run_integrity_audit",
    description: "Run a repeatable read-only integrity audit across the connected user's entire manuscript library. Persists audit run/issues only; never changes manuscript rows.",
    props: {},
    req: [],
    fn: async (_a, uid) => must(await db.rpc("run_integrity_audit_v1", { p_user_id: uid })),
  },
  {
    name: "verify_project_snapshot", ro: true,
    description: "Recompute and verify the integrity of one owned project snapshot. Read-only; does not restore or modify data.",
    props: { snapshot_id: str("Project snapshot ID, UUID") }, req: ["snapshot_id"],
    fn: async (a, uid) => must(await db.rpc("verify_project_snapshot_for_user_v1", {
      p_snapshot_id: a.snapshot_id, p_user_id: uid,
    })),
  },
  {
    name: "restore_project_snapshot_to_new_project",
    description: "Restore an owned, verified project snapshot into a NEW project. Never overwrites or changes the source project.",
    props: {
      snapshot_id: str("Project snapshot ID, UUID"),
      new_project_name: str("Optional name for the restored project (maximum 60 characters)"),
    },
    req: ["snapshot_id"],
    fn: async (a, uid) => must(await db.rpc("restore_project_snapshot_to_new_project_v1", {
      p_snapshot_id: a.snapshot_id,
      p_user_id: uid,
      p_new_project_name: a.new_project_name ?? null,
    })),
  },
  {
    name: "verify_document_snapshot", ro: true,
    description: "Recompute and verify the integrity of one owned document snapshot. Read-only; does not restore or modify data.",
    props: { snapshot_id: str("Document snapshot ID, UUID") }, req: ["snapshot_id"],
    fn: async (a, uid) => must(await db.rpc("verify_document_snapshot_for_user_v1", {
      p_snapshot_id: a.snapshot_id, p_user_id: uid,
    })),
  },

  {
    name: "list_document_revisions", ro: true,
    description: "List preserved prior versions for an owned document, including full content, version, actor and timestamps. Current version is returned separately.",
    props: { document_id: str("Chapter/note ID, UUID") }, req: ["document_id"],
    fn: async (a, uid) => must(await db.rpc("list_document_revisions_v1", {
      p_document_id: a.document_id, p_user_id: uid,
    })),
  },
  {
    name: "restore_document_revision", destructive: true,
    description: "Restore a selected prior revision as a NEW document version. Requires the current expected_version; prior history remains preserved.",
    props: {
      revision_id: str("Revision ID, UUID"),
      expected_version: num("Current document version from get_document"),
    },
    req: ["revision_id", "expected_version"],
    fn: async (a, uid) => must(await db.rpc("restore_document_revision_v1", {
      p_revision_id: a.revision_id, p_expected_version: a.expected_version, p_user_id: uid,
    })),
  },
  {
    name: "search_documents_vnext", ro: true,
    description: "Full-text search across owned documents with stable offset pagination, relevance ranking, and snippets. Limit 1-100.",
    props: {
      query: str("Full-text search query"),
      project_id: str("Optional project ID, UUID"),
      limit: num("Page size 1-100"),
      offset: num("Zero-based offset"),
    },
    req: ["query"],
    fn: async (a, uid) => must(await db.rpc("search_documents_v1", {
      p_query: a.query, p_project_id: a.project_id ?? null,
      p_limit: a.limit ?? 20, p_offset: a.offset ?? 0, p_user_id: uid,
    })),
  },
  {
    name: "upsert_document_relationship", 
    description: "Create or update an owned-document relationship. Supported types: character, location, event, chapter, source, canon_fact, depends_on, related_to.",
    props: {
      source_document_id: str("Source document ID, UUID"),
      target_document_id: str("Target document ID, UUID"),
      relation_type: str("Typed relationship"),
      label: str("Optional short relationship label"),
      evidence: { type: "object", description: "Optional structured evidence or notes" },
    },
    req: ["source_document_id","target_document_id","relation_type"],
    fn: async (a, uid) => must(await db.rpc("upsert_document_relationship_v1", {
      p_source_document_id: a.source_document_id, p_target_document_id: a.target_document_id,
      p_relation_type: a.relation_type, p_label: a.label ?? null, p_evidence: a.evidence ?? {}, p_user_id: uid,
    })),
  },
  {
    name: "list_document_relationships", ro: true,
    description: "List outgoing, incoming, or both directions of typed relationships for an owned document.",
    props: {
      document_id: str("Document ID, UUID"),
      direction: str("outgoing, incoming, or both"),
    },
    req: ["document_id","direction"],
    fn: async (a, uid) => must(await db.rpc("list_document_relationships_v1", {
      p_document_id: a.document_id, p_direction: a.direction, p_user_id: uid,
    })),
  },
  {
    name: "create_batch_import_job",
    description: "Create a durable, resumable batch-import job (1-1000 documents). Uses a per-user idempotency key and stores item-level checkpoints.",
    props: {
      project_id: str("Target project ID, UUID"),
      idempotency_key: str("Unique stable key, 8-120 characters"),
      items: {
        type: "array", minItems: 1, maxItems: 1000,
        items: { type: "object", properties: {
          content: { type: "string" }, title: { type: "string" }, section: { type: "string" },
        }, required: ["content"] },
      },
    },
    req: ["project_id","idempotency_key","items"],
    fn: async (a, uid) => must(await db.rpc("create_batch_import_job_v1", {
      p_project_id: a.project_id, p_items: a.items, p_idempotency_key: a.idempotency_key, p_user_id: uid,
    })),
  },
  {
    name: "process_batch_import_job_chunk",
    description: "Process the next 1-100 pending import items for a durable job. Safe to call repeatedly; each chunk commits checkpoints.",
    props: { job_id: str("Job ID, UUID"), batch_size: num("Batch size 1-100") },
    req: ["job_id"],
    fn: async (a, uid) => must(await db.rpc("process_batch_import_job_chunk_v1", {
      p_job_id: a.job_id, p_batch_size: a.batch_size ?? 20, p_user_id: uid,
    })),
  },
  {
    name: "get_background_job", ro: true,
    description: "Read a job's status, progress and per-item results/errors.",
    props: { job_id: str("Job ID, UUID") }, req: ["job_id"],
    fn: async (a, uid) => must(await db.rpc("get_background_job_v1", { p_job_id: a.job_id, p_user_id: uid })),
  },
  {
    name: "transition_background_job",
    description: "Pause, resume (including retryable failed items), or cancel an owned background job.",
    props: { job_id: str("Job ID, UUID"), action: str("pause, resume, or cancel") },
    req: ["job_id","action"],
    fn: async (a, uid) => must(await db.rpc("transition_background_job_v1", {
      p_job_id: a.job_id, p_action: a.action, p_user_id: uid,
    })),
  },
  /* ===== Bahagian (sections) ===== */
  {
    name: "list_sections", ro: true,
    description: "List the sections of a story with note counts: normal chapters ('Bab') plus Watak, Dunia, Plot, Nota and any custom section. 'saved' tells whether the section is stored for this story (empty saved sections stay visible). Use create_section to add one.",
    props: { project_id: ID_P }, req: ["project_id"],
    fn: async (a, uid) => {
      await project(a.project_id, uid);
      const ds = await allDocs(a.project_id, uid);
      const rows = must(await db.from("sections").select("name,position").eq("project_id", a.project_id).eq("user_id", uid).order("position")) as { name: string }[];
      const saved = new Set(rows.map((r) => r.name)), names = rows.map((r) => r.name);
      ds.map(secName).forEach((n) => { if (n && !names.includes(n)) names.push(n); });
      DEF_SECTIONS.forEach((n) => { if (!names.includes(n)) names.push(n); });
      return { chapters: ds.filter((d) => !secName(d)).length, sections: names.map((n) => ({ name: n, notes: ds.filter((d) => secName(d) === n).length, saved: saved.has(n) })) };
    },
  },
  {
    name: "create_section", description: "Create a section (e.g. Watak, Dunia, Plot, Nota or a custom name) for a story, even if it has no notes yet. Does nothing if it already exists.",
    props: { project_id: ID_P, section: SEC_P }, req: ["project_id", "section"],
    fn: async (a, uid) => {
      await project(a.project_id, uid);
      const sec = cleanSec(a.section);
      if (!sec) throw new Error("Nama bahagian tidak sah ('Bab' ialah bab biasa)");
      await ensureSection(a.project_id, uid, sec);
      return { section: sec };
    },
  },
  {
    name: "rename_section", description: "Rename a section of a story; all its notes move with it.",
    props: { project_id: ID_P, section: SEC_P, new_name: str("New section name (same rules as section)") }, req: ["project_id", "section", "new_name"],
    fn: async (a, uid) => {
      await project(a.project_id, uid);
      const from = cleanSec(a.section), to = cleanSec(a.new_name);
      if (!from || !to) throw new Error("Nama bahagian tidak sah");
      if (from === to) return { section: to, renamed_notes: 0 };
      const ds = (await allDocs(a.project_id, uid)).filter((d) => secName(d) === from);
      const clash = await db.from("sections").select("id").eq("project_id", a.project_id).eq("user_id", uid).eq("name", to).maybeSingle();
      if (clash.data || (await allDocs(a.project_id, uid)).some((d) => secName(d) === to)) throw new Error(`Bahagian "${to}" sudah wujud`);
      const old = await db.from("sections").select("id").eq("project_id", a.project_id).eq("user_id", uid).eq("name", from).maybeSingle();
      let sid: string | null;
      if (old.data) {
        const u = await db.from("sections").update({ name: to }).eq("id", old.data.id).eq("user_id", uid);
        if (u.error) throw new Error(u.error.message);
        sid = old.data.id;
      } else sid = await ensureSection(a.project_id, uid, to);
      for (const d of ds) {
        const r = await db.from("documents").update({ title: `[${to}] ${stripSec(d.title)}`, section_id: sid }).eq("id", d.id).eq("user_id", uid);
        if (r.error) throw new Error(r.error.message);
      }
      if (ds.length) await touch(a.project_id, uid);
      return { section: to, renamed_notes: ds.length };
    },
  },
  {
    name: "remove_section", destructive: true,
    description: "Remove a section like the app's 'Buang bahagian': its notes are NOT deleted, they are moved back to normal chapters ('Bab').", props: { project_id: ID_P, section: SEC_P }, req: ["project_id", "section"],
    fn: async (a, uid) => {
      await project(a.project_id, uid);
      const sec = cleanSec(a.section);
      if (!sec) throw new Error("Nama bahagian tidak sah (Bab tidak boleh dibuang)");
      const ds = (await allDocs(a.project_id, uid)).filter((d) => secName(d) === sec);
      for (const d of ds) {
        const r = await db.from("documents").update({ title: stripSec(d.title), section_id: null }).eq("id", d.id).eq("user_id", uid);
        if (r.error) throw new Error(r.error.message);
      }
      const del = await db.from("sections").delete().eq("project_id", a.project_id).eq("user_id", uid).eq("name", sec);
      if (del.error) throw new Error(del.error.message);
      if (ds.length) await touch(a.project_id, uid);
      return { section: sec, moved_to_chapters: ds.length };
    },
  },

  /* ===== Bab & catatan (documents) ===== */
  {
    name: "list_documents", ro: true,
    description: "List chapters and notes of a story (title, section, words, preview, version, times) in reading order: chapters first, then notes by section. Optionally filter by section ('Bab' = chapters only). Use get_document for the full text. Order is the same as in the app: manual order (dragged in the app or set by reorder_documents) first, otherwise by creation time.",
    props: { project_id: ID_P, section: SEC_P, limit: { type: "integer", minimum: 1, maximum: 200, description: "Page size (default 50, maximum 200)" }, offset: { type: "integer", minimum: 0, description: "Zero-based result offset (default 0)" } }, req: ["project_id"],
    fn: async (a, uid) => {
      await project(a.project_id, uid);
      let ds = (await allDocs(a.project_id, uid)).sort(readOrder);
      if (a.section !== undefined && a.section !== null) { const s = cleanSec(a.section); ds = ds.filter((d) => secName(d) === s); }
      return paginateItems(ds.map(brief), a);
    },
  },
  {
    name: "get_document", ro: true, description: "Read a chapter or note. Returns metadata plus the full Markdown body in the markdown field (not content, to avoid collision with MCP protocol content blocks), word count, reading time and version.", props: { document_id: ID_D }, req: ["document_id"],
    fn: async (a, uid) => { const d = await doc(a.document_id, uid), w = words(d.content); return buildDocumentReadResult(brief(d), d.content, readMin(w)); },
  },
  {
    name: "create_document",
    description: "Create a chapter or note in a story. Content is Markdown; the title is taken from its first line (e.g. '# Bab 1'). If you pass title and the content has no heading, '# title' is added on top. Pass section (Watak, Dunia, Plot, Nota or a new custom name) to make it a note in that section; omit it for a normal chapter. Provide content and/or title.",
    props: { project_id: ID_P, content: str("Markdown content"), title: str("Optional title"), section: SEC_P }, req: ["project_id"],
    fn: async (a, uid) => {
      await project(a.project_id, uid);
      const c = withHeading(a.content, a.title);
      if (!c.trim()) throw new Error("Beri content atau title");
      const sec = cleanSec(a.section), sid = await ensureSection(a.project_id, uid, sec);
      const r = await db.from("documents").insert({ user_id: uid, project_id: a.project_id, content: c, title: mkTitle(sec, c), section_id: sid }).select(DOC_OUT).maybeSingle();
      const o = must(r);
      await touch(a.project_id, uid);
      return brief(o);
    },
  },
  {
    name: "update_document",
    description: "Replace the ENTIRE content of a chapter/note with new Markdown (its section is kept). For small changes prefer replace_in_document or append_to_document. Pass if_version (from get_document) to refuse the write if the text was changed meanwhile, e.g. edited in the app.",
    props: { document_id: ID_D, content: str("New full Markdown content"), if_version: IFV, if_updated_at: str("Optional (older alternative to if_version): updated_at you last read") }, req: ["document_id", "content"],
    fn: async (a, uid) => { const d = await doc(a.document_id, uid); guard(d, a); return saveDoc(d, String(a.content), uid); },
  },
  {
    name: "append_to_document", description: "Append Markdown to the end of a chapter/note.",
    props: { document_id: ID_D, content: str("Markdown to append"), if_version: IFV }, req: ["document_id", "content"],
    fn: async (a, uid) => { const d = await doc(a.document_id, uid); guard(d, a); const sep = d.content ? (d.content.endsWith("\n\n") ? "" : d.content.endsWith("\n") ? "\n" : "\n\n") : ""; return saveDoc(d, d.content + sep + String(a.content), uid); },
  },
  {
    name: "replace_in_document", description: "Find exact text in a chapter/note and replace it. Fails if the text is not found. By default only the first match is replaced.",
    props: { document_id: ID_D, find: str("Exact text to find"), replace: str("Replacement text"), all: { type: "boolean", description: "Replace every occurrence" }, if_version: IFV }, req: ["document_id", "find", "replace"],
    fn: async (a, uid) => {
      const d = await doc(a.document_id, uid);
      guard(d, a);
      if (!a.find || !d.content.includes(a.find)) throw new Error("Teks tidak dijumpai dalam dokumen");
      const c = a.all ? d.content.split(a.find).join(a.replace) : d.content.replace(a.find, () => a.replace);
      return saveDoc(d, c, uid);
    },
  },
  {
    name: "rename_document", description: "Change the title of a chapter/note (rewrites its first heading, or adds a '# title' heading on top if it has none). Its section is kept.",
    props: { document_id: ID_D, title: str("New title (max 60 chars)"), if_version: IFV }, req: ["document_id", "title"],
    fn: async (a, uid) => {
      const d = await doc(a.document_id, uid), t = String(a.title ?? "").trim().slice(0, 60);
      guard(d, a);
      if (!t) throw new Error("Tajuk kosong");
      const L = String(d.content).split("\n"), i = L.findIndex((x: string) => x.trim());
      if (i >= 0 && /^\s*#{1,6}\s/.test(L[i])) L[i] = L[i].replace(/^(\s*#{1,6}\s+).*$/, (_m: string, p: string) => p + t);
      else if (i >= 0) L.splice(i, 0, "# " + t, "");
      else L.push("# " + t, "");
      return saveDoc(d, L.join("\n"), uid);
    },
  },
  {
    name: "move_document", description: "Move a chapter/note into another section (Watak, Dunia, Plot, Nota or a custom name), or back to normal chapters with section 'Bab'.",
    props: { document_id: ID_D, section: SEC_P }, req: ["document_id", "section"],
    fn: async (a, uid) => {
      const d = await doc(a.document_id, uid), sec = cleanSec(a.section), sid = await ensureSection(d.project_id, uid, sec);
      const r = await db.from("documents").update({ title: mkTitle(sec, d.content), section_id: sid }).eq("id", d.id).eq("user_id", uid).eq("version", d.version).select(DOC_OUT).maybeSingle();
      if (r.error) throw new Error(r.error.message);
      if (!r.data) throw new Error(CONFLICT);
      await touch(d.project_id, uid);
      return brief(r.data);
    },
  },
  {
    name: "delete_document", destructive: true,
    description: "Delete a chapter/note. A full copy is first saved to the trash, so it can be brought back with restore (trash_id in the response). The response also contains its full content and section.", props: { document_id: ID_D }, req: ["document_id"],
    fn: async (a, uid) => {
      const d = await doc(a.document_id, uid);
      // deno-lint-ignore no-unused-vars
      const { sections: _s, ...row } = d;
      const tid = await toTrash(uid, "document", d.id, d.project_id, stripSec(d.title), { document: row, section: secName(d) });
      const r = await db.from("documents").delete().eq("id", d.id).eq("user_id", uid);
      if (r.error) { await untrash(tid); throw new Error(r.error.message); }
      await touch(d.project_id, uid);
      return { deleted: stripSec(d.title), section: secName(d) || "Bab", project_id: d.project_id, content: d.content, trash_id: tid };
    },
  },
  {
    name: "search_documents", ro: true,
    description: "Search chapters and notes by text in title or content (case-insensitive). Returns {items,total,limit,offset,has_more}; limit defaults to 50 (maximum 200), offset defaults to 0. Optionally filter by story and/or section.",
    props: { query: str("Text to search for"), project_id: ID_P, section: SEC_P, limit: { type: "integer", minimum: 1, maximum: 200, description: "Page size (default 50, maximum 200)" }, offset: { type: "integer", minimum: 0, description: "Zero-based result offset (default 0)" } }, req: ["query"],
    fn: async (a, uid) => {
      const q = String(a.query).replace(/[%_,()]/g, " ").trim();
      if (!q) throw new Error("Kata carian kosong");
      let qb = db.from("documents").select(DOC_COLS).eq("user_id", uid).or(`title.ilike.%${q}%,content.ilike.%${q}%`).order("updated_at", { ascending: false }).order("id");
      if (a.project_id) qb = qb.eq("project_id", a.project_id);
      let ds = await pageAll((from, to) => qb.range(from, to)) as any[]; // deno-lint-ignore no-explicit-any
      if (a.section !== undefined && a.section !== null) { const s = cleanSec(a.section); ds = ds.filter((d) => secName(d) === s); }
      const results = ds.map((d) => { const i = d.content.toLowerCase().indexOf(q.toLowerCase()); return { id: d.id, project_id: d.project_id, title: stripSec(d.title), section: secName(d) || "Bab", match: i >= 0 ? d.content.slice(Math.max(0, i - 60), i + 100) : snip(d.content) }; });
      return paginateItems(results, a);
    },
  },
  {
    name: "reorder_documents",
    description: "Set the order of chapters (or of the notes in ONE section) of a story, exactly like dragging in the app. order = document IDs of that one scope, first to last (omit section or use 'Bab' for chapters). Documents of the scope you leave out follow after the listed ones. reset=true clears the manual order (back to automatic).",
    props: { project_id: ID_P, section: SEC_P, order: { type: "array", items: { type: "string" }, description: "Document IDs in the wanted order" }, reset: { type: "boolean", description: "Clear manual order instead" } }, req: ["project_id"],
    fn: async (a, uid) => {
      await project(a.project_id, uid);
      const sec = cleanSec(a.section), scope = (await allDocs(a.project_id, uid)).filter((d) => secName(d) === sec).sort(readOrder);
      let fin: any[] = []; // deno-lint-ignore no-explicit-any
      if (!a.reset) {
        if (!Array.isArray(a.order) || !a.order.length) throw new Error("Beri order (senarai ID dokumen) atau reset=true");
        const seen = new Set<string>(), first: any[] = []; // deno-lint-ignore no-explicit-any
        for (const id of a.order) {
          const d = scope.find((x) => x.id === id);
          if (!d) throw new Error(`ID bukan dalam skop ini (bahagian "${sec || "Bab"}"): ${id}`);
          if (!seen.has(id)) { seen.add(id); first.push(d); }
        }
        fin = first.concat(scope.filter((d) => !seen.has(d.id)));
      }
      const rs = await Promise.all((a.reset ? scope : fin).map((d, i) => db.from("documents").update({ position: a.reset ? null : i }).eq("id", d.id).eq("user_id", uid)));
      const bad = rs.find((r) => r.error); if (bad) throw new Error(bad.error!.message);
      return { section: sec || "Bab", reset: !!a.reset, order: (a.reset ? scope : fin).map((d) => ({ id: d.id, title: stripSec(d.title) })) };
    },
  },
  {
    name: "reorder_projects",
    description: "Set the order of the stories list, like dragging in the app. order = story IDs first to last; stories left out follow after. reset=true clears the manual order.",
    props: { order: { type: "array", items: { type: "string" }, description: "Story IDs in the wanted order" }, reset: { type: "boolean", description: "Clear manual order instead" } }, req: [],
    fn: async (a, uid) => {
      const ps = must(await db.from("projects").select("id,name,updated_at,position").eq("user_id", uid).order("updated_at", { ascending: false })) as any[]; // deno-lint-ignore no-explicit-any
      const cur = ps.filter((p) => p.position == null).concat(ps.filter((p) => p.position != null).sort((x, y) => x.position - y.position));
      let fin: any[] = []; // deno-lint-ignore no-explicit-any
      if (!a.reset) {
        if (!Array.isArray(a.order) || !a.order.length) throw new Error("Beri order (senarai ID cerita) atau reset=true");
        const seen = new Set<string>(), first: any[] = []; // deno-lint-ignore no-explicit-any
        for (const id of a.order) {
          const p = cur.find((x) => x.id === id);
          if (!p) throw new Error("ID cerita tidak dijumpai: " + id);
          if (!seen.has(id)) { seen.add(id); first.push(p); }
        }
        fin = first.concat(cur.filter((p) => !seen.has(p.id)));
      }
      const rs = await Promise.all((a.reset ? cur : fin).map((p, i) => db.from("projects").update({ position: a.reset ? null : i }).eq("id", p.id).eq("user_id", uid)));
      const bad = rs.find((r) => r.error); if (bad) throw new Error(bad.error!.message);
      return { reset: !!a.reset, order: (a.reset ? cur : fin).map((p) => ({ id: p.id, name: p.name })) };
    },
  },
  {
    name: "import_documents",
    description: "Bulk import Markdown/text into a story, like the app's 'Import fail' (.md/.txt/.zip). Each item becomes a chapter (or a note when it has a section). Items whose text is identical to an existing document in the same story are skipped as duplicates. Target the story with project_id, or project_name (found or created by name); if neither is given, a story named 'Diimport' is used.",
    props: {
      project_id: ID_P, project_name: str("Story name to find or create"),
      items: { type: "array", minItems: 1, maxItems: 100, description: "Up to 100 documents to import; whitespace-only content is skipped", items: { type: "object", properties: { content: str("Markdown/text"), title: str("Optional title if content has no heading"), section: SEC_P }, required: ["content"] } },
    }, req: ["items"],
    fn: async (a, uid) => {
      if (!Array.isArray(a.items) || !a.items.length) throw new Error("Tiada item untuk diimport");
      if (a.items.length > 100) throw new Error("Maksimum 100 item sekali import");
      let p: any; // deno-lint-ignore no-explicit-any
      if (a.project_id) p = await project(a.project_id, uid);
      else {
        const nm = String(a.project_name || "Diimport").trim().slice(0, 60) || "Diimport";
        const f = must(await db.from("projects").select("id,name").eq("user_id", uid).eq("name", nm).limit(1)) as any[]; // deno-lint-ignore no-explicit-any
        p = f[0] ?? must(await db.from("projects").insert({ user_id: uid, name: nm }).select("id,name").maybeSingle());
      }
      const have = new Set((await allDocs(p.id, uid)).map((d) => d.content.trim()));
      const rows: any[] = []; let dup = 0, empty = 0; // deno-lint-ignore no-explicit-any
      const sids: Record<string, string | null> = {};
      for (const it of a.items) {
        // Reject whitespace-only source content before adding an optional title heading.
        // A title alone must not turn an empty imported file into a saved document.
        const rawContent = String(it?.content ?? "").replace(/\r\n?/g, "\n");
        if (!rawContent.trim()) { empty++; continue; }
        const c = withHeading(rawContent, it?.title);
        if (have.has(c.trim())) { dup++; continue; }
        have.add(c.trim());
        const sec = cleanSec(it.section);
        if (!(sec in sids)) sids[sec] = await ensureSection(p.id, uid, sec);
        rows.push({ user_id: uid, project_id: p.id, content: c, title: mkTitle(sec, c), section_id: sids[sec] });
      }
      let made: any[] = []; // deno-lint-ignore no-explicit-any
      if (rows.length) { made = must(await db.from("documents").insert(rows).select(DOC_OUT)) as any[]; await touch(p.id, uid); }
      return { project: { id: p.id, name: p.name }, imported: made.length, duplicates_skipped: dup, empty_skipped: empty, documents: made.map(brief) };
    },
  },

  /* ===== Klon (salin) ===== */
  {
    name: "clone_project",
    description: "Duplicate a whole story: creates a new story with copies of all its chapters, notes and sections (text, order and dates kept). The original is not touched. Default name is '<name> (salinan)'.",
    props: { project_id: ID_P, name: str("Optional name for the copy (max 60 chars)") }, req: ["project_id"],
    fn: async (a, uid) => {
      const p = must(await db.from("projects").select("id,name").eq("id", a.project_id).eq("user_id", uid).maybeSingle());
      const suf = " (salinan)";
      const name = (String(a.name ?? "").trim() || (String(p.name).slice(0, 60 - suf.length).trimEnd() + suf)).slice(0, 60);
      const ds = await allDocs(p.id, uid);
      const ss = must(await db.from("sections").select("id,name,position").eq("project_id", p.id).eq("user_id", uid)) as any[]; // deno-lint-ignore no-explicit-any
      const np = must(await db.from("projects").insert({ user_id: uid, name }).select("id,name").maybeSingle());
      try {
        const map: Record<string, string> = {};
        for (const s of ss) {
          const r = must(await db.from("sections").insert({ user_id: uid, project_id: np.id, name: s.name, position: s.position }).select("id").maybeSingle());
          map[s.id] = r.id;
        }
        const rows = ds.map((d) => ({
          user_id: uid, project_id: np.id, title: d.title, content: d.content, created_at: d.created_at,
          updated_at: d.updated_at, position: d.position, section_id: d.section_id ? (map[d.section_id] ?? null) : null,
        }));
        for (let i = 0; i < rows.length; i += 100) {
          const r = await db.from("documents").insert(rows.slice(i, i + 100));
          if (r.error) throw new Error(r.error.message);
        }
      } catch (e) {
        await db.from("documents").delete().eq("project_id", np.id).eq("user_id", uid); // batalkan salinan separuh siap
        await db.from("sections").delete().eq("project_id", np.id).eq("user_id", uid);
        await db.from("projects").delete().eq("id", np.id).eq("user_id", uid);
        throw e;
      }
      return { original: { id: p.id, name: p.name }, clone: { id: np.id, name: np.name }, documents: ds.length, sections: ss.length };
    },
  },
  {
    name: "clone_document",
    description: "Duplicate a chapter or note. By default the copy goes into the same story and section with ' (salinan)' added to its title. Pass project_id to copy it into another story instead (its section is kept, and created there if missing; the title stays the same unless you pass title). The original is not touched.",
    props: { document_id: ID_D, project_id: str("Optional target story ID; default = the same story"), title: str("Optional title for the copy (max 60 chars)") }, req: ["document_id"],
    fn: async (a, uid) => {
      const d = await doc(a.document_id, uid);
      const target = a.project_id ? String(a.project_id) : d.project_id, same = target === d.project_id;
      if (!same) await project(target, uid);
      const sec = secName(d);
      let t = String(a.title ?? "").trim().slice(0, 60);
      if (!t && same) { const suf = " (salinan)"; t = titleOf(d.content).slice(0, 60 - suf.length).trimEnd() + suf; }
      let c = String(d.content);
      if (t) {
        const L = c.split("\n"), i = L.findIndex((x: string) => x.trim());
        if (i >= 0 && /^\s*#{1,6}\s/.test(L[i])) L[i] = L[i].replace(/^(\s*#{1,6}\s+).*$/, (_m: string, p: string) => p + t);
        else if (i >= 0) L.splice(i, 0, "# " + t, "");
        else L.push("# " + t, "");
        c = L.join("\n");
      }
      const sid = await ensureSection(target, uid, sec);
      const o = must(await db.from("documents").insert({ user_id: uid, project_id: target, content: c, title: mkTitle(sec, c), section_id: sid }).select(DOC_OUT).maybeSingle());
      await touch(target, uid);
      return { ...brief(o), copied_from: d.id };
    },
  },

  /* ===== Tong sampah ===== */
  {
    name: "list_trash", ro: true,
    description: "List items in the trash (deleted chapters/notes and stories), newest first. Use restore with the trash id to bring one back.", props: {}, req: [],
    fn: async (_a, uid) => must(await db.from("trash_items").select("id,kind,label,project_id,deleted_at").eq("user_id", uid).order("deleted_at", { ascending: false }).limit(200)),
  },
  {
    name: "restore",
    description: "Restore an item from the trash (see list_trash). A chapter/note returns to its original story and section (the story must still exist); a story returns with all its chapters, notes and sections.", props: { trash_id: str("Trash item ID, UUID") }, req: ["trash_id"],
    fn: async (a, uid) => {
      const t = must(await db.from("trash_items").select("*").eq("id", a.trash_id).eq("user_id", uid).maybeSingle());
      if (t.kind === "document") {
        const { document: row, section } = t.payload;
        const pr = await db.from("projects").select("id").eq("id", row.project_id).eq("user_id", uid).maybeSingle();
        if (!pr.data) throw new Error("Cerita asal sudah dipadam. Pulihkan ceritanya dahulu (restore), kemudian pulihkan dokumen ini.");
        const taken = await db.from("documents").select("id").eq("id", row.id).maybeSingle();
        const sec = cleanSec(section), sid = await ensureSection(row.project_id, uid, sec);
        const title = sec && !secOf(row.title) ? `[${sec}] ${row.title}` : row.title;
        const ins = await db.from("documents").insert({
          ...(taken.data ? {} : { id: row.id }), user_id: uid, project_id: row.project_id, title, content: row.content,
          created_at: row.created_at, updated_at: row.updated_at, position: row.position, section_id: sid,
        }).select(DOC_OUT).maybeSingle();
        const o = must(ins);
        await untrash(t.id);
        await touch(row.project_id, uid);
        return { restored: "document", ...brief(o) };
      }
      const { project: p, documents: ds, sections: ss } = t.payload;
      const exists = await db.from("projects").select("id").eq("id", p.id).maybeSingle();
      if (exists.data) throw new Error("Cerita dengan ID ini sudah wujud");
      must(await db.from("projects").insert({ id: p.id, user_id: uid, name: p.name, created_at: p.created_at, updated_at: now(), position: p.position }).select("id").maybeSingle());
      try {
        const map: Record<string, string> = {};
        for (const s of ss as any[]) { // deno-lint-ignore no-explicit-any
          const r = must(await db.from("sections").insert({ user_id: uid, project_id: p.id, name: s.name, position: s.position }).select("id").maybeSingle());
          map[s.id] = r.id;
        }
        const rows = (ds as any[]).map((d) => ({ // deno-lint-ignore no-explicit-any
          id: d.id, user_id: uid, project_id: p.id, title: d.title, content: d.content, created_at: d.created_at,
          updated_at: d.updated_at, position: d.position, section_id: d.section_id ? (map[d.section_id] ?? null) : null,
        }));
        for (let i = 0; i < rows.length; i += 100) {
          const r = await db.from("documents").insert(rows.slice(i, i + 100));
          if (r.error) throw new Error(r.error.message);
        }
      } catch (e) {
        await db.from("projects").delete().eq("id", p.id).eq("user_id", uid); // batalkan separuh pulih
        throw e;
      }
      await untrash(t.id);
      return { restored: "project", id: p.id, name: p.name, documents: ds.length, sections: ss.length };
    },
  },
  {
    name: "purge", destructive: true,
    description: "Permanently delete items from the trash (cannot be undone). Give trash_id for one item, or older_than_days to clear everything deleted more than that many days ago.",
    props: { trash_id: str("Trash item ID, UUID"), older_than_days: { type: "number", description: "Delete trash items older than this many days" } }, req: [],
    fn: async (a, uid) => {
      if (a.trash_id) {
        const r = await db.from("trash_items").delete().eq("id", a.trash_id).eq("user_id", uid).select("id");
        if (r.error) throw new Error(r.error.message);
        return { purged: r.data?.length ?? 0 };
      }
      const days = Number(a.older_than_days);
      if (!(days >= 0)) throw new Error("Beri trash_id atau older_than_days");
      const cut = new Date(Date.now() - days * 86400000).toISOString();
      const r = await db.from("trash_items").delete().eq("user_id", uid).lt("deleted_at", cut).select("id");
      if (r.error) throw new Error(r.error.message);
      return { purged: r.data?.length ?? 0 };
    },
  },
];

// Log aktiviti: tindakan tulis dan semua ralat (tanpa kandungan teks).
const NO_LOG = ["content", "find", "replace", "items", "order"];
// deno-lint-ignore no-explicit-any
const detailOf = (a: any) => Object.entries(a || {}).filter(([k]) => !NO_LOG.includes(k)).map(([k, v]) => `${k}=${String(v).slice(0, 40)}`).join(" ").slice(0, 160);
// deno-lint-ignore no-explicit-any
async function logUse(uid: string, tid: string | null, t: Tool, a: any, ok: boolean, err?: string) {
  if (t.ro && ok) return;
  try { await db.from("mcp_log").insert({ user_id: uid, token_id: tid, tool: t.name, ok, detail: (ok ? detailOf(a) : `${err ?? "ralat"} | ${detailOf(a)}`).slice(0, 200) }); } catch (_e) { /* log tidak boleh gagalkan tindakan */ }
}

const INSTRUCTIONS = [
  "Manage the user's writing app 'Story Projek / Penulisan'. A story (project) holds chapters and notes (documents), all written in Markdown.",
  "A document's title is its first line. Notes belong to sections (Watak, Dunia, Plot, Nota or custom); plain chapters have no section ('Bab'). Use create_section / rename_section / remove_section to manage sections, or just create a document with a section name.",
  "Preserve the user's writing: prefer replace_in_document / append_to_document over update_document, read with get_document first and pass its version as if_version, and confirm before delete_project, delete_document, remove_section or purge.",
  "Deleted chapters, notes and stories go to the trash first: use list_trash and restore to undo a delete. purge is permanent.",
  "The app renders a Markdown subset: # to ###### headings, **bold**, *italic*, ~~strike~~, `code`, fenced code, bullet/numbered/task lists, > quotes, --- rules, pipe tables, links and data: images. Do not begin a document with a '---' line (it is treated as front matter and hidden).",
  "Use clone_project to duplicate a whole story and clone_document to duplicate a chapter/note (in the same story, or into another story with project_id). Cloning never changes the original. "+
  "Snapshots: use create_project_snapshot for a whole story and create_document_snapshot for one chapter/note. Use list_project_snapshots / list_document_snapshots to find them and verify_project_snapshot / verify_document_snapshot to check SHA-256 integrity. Snapshot tools never edit the source. Restore from snapshots is not available through MCP.",
  "Order can be changed with reorder_documents / reorder_projects. Not available: theme, font size, toolbar and MCP token management (done inside the app).",
].join(" ");

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });


const manual = (base: string) => [
  "PENULISAN (Story Projek) - akses terus, tanpa penyambung MCP atau Supabase.",
  `Endpoint MCP: ${base}. Hantar token hanya melalui HTTP header Authorization: Bearer <TOKEN> atau x-api-key. Token dalam query URL (?key= / ?token=) ditolak. Balasan tindakan terus ialah JSON {ok, result}.`,
  `GET hanya untuk baca sahaja dan memerlukan header pengesahan. Untuk teks panjang atau senarai (import_documents), guna POST ke endpoint dengan JSON {"tool":"<tindakan>","args":{...}}. Jika hanya GET boleh, hantar teks panjang berpotong-potong (kira-kira 2000 aksara sekali) guna append_to_document. Senarai ID untuk order dipisahkan koma pada GET.`,
  "Tindakan bertanda [PADAM] memadam atau mengubah banyak data: ia hanya boleh melalui POST dan perlukan \"confirm\":true - tanya pengguna dahulu.",
  INSTRUCTIONS, "", "Tindakan (* = wajib):",
  ...TOOLS.map((t) => `- ${t.name}${t.destructive ? " [PADAM]" : ""}(${Object.keys(t.props).map((k) => k + (t.req.includes(k) ? "*" : "")).join(", ")}): ${t.description}`),
  "", `Mula dengan: GET ${base}?do=list_projects (sertakan header Authorization atau x-api-key).`,
].join("\n");
const text = (value: string) => new Response(value, { headers: { ...CORS, "Content-Type": "text/plain; charset=utf-8" } });

const handle = createMcpProtocolHandler({ tools: TOOLS, logUse, instructions: INSTRUCTIONS });
const direct = createDirectToolExecutor({ tools: TOOLS, logUse, json });
const requestHandler = createMcpHttpHandler({
  tools: TOOLS,
  handle,
  direct,
  manual,
  coerce: coerceToolQuery,
  json,
  text,
  cors: CORS,
  authenticate: async (_req: Request, _url: URL) => {
    const key = extractMcpToken(_req);
    const baseUrl = Deno.env.get("SUPABASE_URL")!.replace(/\/$/, "");
    const resourceMetadataUrl = baseUrl + "/functions/v1/mcp-oauth-metadata";
    const unauthorized = (message: string) => new Response(JSON.stringify({
      jsonrpc: "2.0", id: null, error: { code: -32001, message },
    }), {
      status: 401,
      headers: {
        ...CORS,
        "Content-Type": "application/json",
        "WWW-Authenticate": 'Bearer resource_metadata="' + resourceMetadataUrl + '"',
      },
    });

    // Legacy static MCP tokens remain supported during the OAuth transition.
    if (key && key.length >= 32) {
      const r = await db.from("mcp_tokens").select("id,user_id,expires_at,last_used_at")
        .eq("token_hash", await sha256(key)).maybeSingle();
      if (r.data) {
        if (r.data.expires_at && Date.parse(r.data.expires_at) < Date.now()) {
          return unauthorized("Token MCP lama telah tamat tempoh. Cipta token baharu dalam app atau sambung melalui OAuth.");
        }
        const uid = r.data.user_id, tid = r.data.id;
        if (!r.data.last_used_at || Date.now() - Date.parse(r.data.last_used_at) > 600000) {
          await db.from("mcp_tokens").update({ last_used_at: now() }).eq("id", tid);
          await db.from("mcp_log").delete().eq("user_id", uid)
            .lt("created_at", new Date(Date.now() - 90 * 86400000).toISOString());
        }
        return { uid, tid };
      }
    }

    // Supabase Auth verifies the JWT signature and expiry before claims are trusted.
    const oauthAuth = await authenticateOAuthBearer({ request: _req, db, baseUrl });
    if (oauthAuth) return oauthAuth;

    return unauthorized("Token tidak sah, tamat tempoh, atau bukan token OAuth untuk projek ini.");
  },
});

Deno.serve(requestHandler);
