# Penulisan VNext — Engineering Decision & Change Log

**Status:** ACTIVE  
**Created:** 8 December 2026  
**Purpose:** satu tempat untuk merekod keputusan, kerja teknikal, perubahan produksi, ujian, risiko dan handoff supaya konteks projek tidak bergantung pada sejarah chat.

## 1. Documentation rules

1. Rekod perkara penting pada hari kerja yang sama.
2. Setiap perubahan kod, schema, MCP, deployment atau konfigurasi mesti mempunyai Change ID.
3. Setiap keputusan produk/teknikal yang mempengaruhi skop, keselamatan, kos, data atau release mesti mempunyai Decision ID.
4. Jangan edit sejarah seolah-olah rekod lama tidak pernah berlaku. Gunakan dated addendum atau entry baharu yang merujuk rekod terdahulu.
5. Bezakan fakta yang disahkan, laporan pengguna, pemerhatian kod, inferens dan perkara yang belum diketahui.
6. Setiap status mesti menyatakan environment, branch/commit atau deployment yang dirujuk.
7. Jangan tandakan DONE/VERIFIED tanpa bukti yang boleh diperiksa.
8. Jangan rekod credential, token, service-role key, password, private manuscript body atau data sensitif dalam log.
9. Simpan ID snapshot, job, migration, request, commit, PR dan deploy apabila relevan.
10. Selepas setiap tugas, kemas kini roadmap/status dan berikan handoff dengan satu tugas seterusnya yang jelas.

## 2. Status vocabulary

| Status | Maksud |
|---|---|
| PROPOSED | Dicadangkan; belum diluluskan untuk implementasi. |
| DESIGNED | Kontrak, skop, risiko dan acceptance criteria didokumenkan. |
| IMPLEMENTED | Kod/schema tersedia pada branch atau environment yang dinyatakan. |
| DEPLOYED | Versi tertentu aktif pada environment sasaran. |
| VERIFIED | Ujian khusus lulus; bukti direkodkan. |
| USER-ACCEPTED | Pengguna menguji dan menerima hasil. |
| RELEASED | Release/cutover diluluskan secara khusus. |
| BLOCKED | Ada penghalang yang dikenal pasti; nyatakan bukti dan pemilik tindakan. |
| NOT STARTED | Belum ada implementasi yang disahkan. |

Status yang lebih tinggi tidak boleh disimpulkan daripada status yang lebih rendah. DEPLOYED bukan automatik VERIFIED.

## 3. Change record template

Salin template ini untuk setiap perubahan:

### CHG-YYYYMMDD-NNN — [tajuk ringkas]

- **Tarikh/masa:**
- **Status:**
- **Environment / target:**
- **Branch / commit / PR / deploy:**
- **Objektif:**
- **Sebab / impak:**
- **Pre-change evidence:**
- **Backup / recovery reference:**
- **Files / migrations / RPC / tools changed:**
- **Execution steps:**
- **Tests performed:**
- **Post-change evidence:**
- **Data impact:**
- **Rollback / forward recovery:**
- **Remaining risks / limitations:**
- **Next task:**

## 4. Decision record template

### DEC-YYYYMMDD-NNN — [keputusan]

- **Tarikh:**
- **Keputusan:**
- **Status:** proposed / accepted / superseded
- **Konteks:**
- **Pilihan yang dipertimbangkan:**
- **Sebab:**
- **Impak:**
- **Keselamatan/data/cost implications:**
- **Rujukan bukti:**
- **Keputusan terdahulu yang diganti (jika ada):**

## 5. Task handoff template

### TASK-YYYYMMDD-NNN — [objektif]

- **Objective:**
- **Scope included:**
- **Scope excluded:**
- **Inputs / source IDs:**
- **Files / records touched:**
- **Result:**
- **Tests and evidence:**
- **Known limitations:**
- **Open questions:**
- **Next single task:**

## 6. Production change protocol

Sebelum setiap perubahan produksi:

1. Baca keadaan live dan source code/migration yang berkaitan.
2. Semak sama ada objek/perubahan setara sudah wujud.
3. Semak owner, RLS, grants, trigger, dependencies dan caller.
4. Nilai risiko, lock, downtime, data impact dan recovery.
5. Pastikan backup/snapshot sesuai dan boleh disahkan.
6. Buat satu perubahan additive/reversible.
7. Uji perubahan serta laluan kegagalan.
8. Rekod post-change evidence.
9. Kemas kini register dan roadmap.
10. Hentikan proses jika keadaan sebenar berbeza daripada preflight.

Jangan replay migration yang telah digunakan. Jangan buat destructive change hanya berdasarkan arahan umum untuk meneruskan pembangunan.

## 7. Approval gates

Pengesahan khusus diperlukan sebelum:

- memadam atau purge manuskrip/trash;
- overwrite project atau restore ke sumber asal;
- rotate/revoke token produksi;
- mengubah auth/security setting produksi;
- melakukan production cutover;
- merge PR yang menjadi release gate jika belum ada penerimaan yang dinyatakan.

Kerja dokumentasi, audit read-only, design, ujian terkawal dan perubahan additive/reversible boleh diteruskan mengikut change-control yang direkod.

## 8. Initial project records — 8 December 2026

### DEC-20261208-001 — V23 kekal production reference

- **Status:** accepted
- **Decision:** V23 kekal rujukan produksi sehingga VNext melalui release rehearsal dan kelulusan cutover khusus.
- **Reason:** kesinambungan manuskrip, sync, import/export, trash/restore dan operasi mobile perlu dilindungi.

### DEC-20261208-002 — Tiada Supabase Development Branch baharu

- **Status:** accepted
- **Decision:** jangan jadikan Supabase Development Branch berbayar sebagai prasyarat pembangunan.
- **Reason:** keputusan kos pengguna terdahulu.
- **Control:** kerja produksi mesti additive/reversible, satu perubahan pada satu masa, dengan preflight dan post-verification.

### CHG-20261208-001 — MCP Snapshot tools verification

- **Status:** VERIFIED
- **Target:** production Penulisan MCP via P.vnext connector.
- **MCP Edge Function:** version 7 (deployment status recorded in project context).
- **Verified operations:** create/list/verify project snapshots; create/list/verify document snapshots.
- **Project:** Penulisan VNext, ID `4ad12bbb-3139-4fcb-8194-0deecaec65b7`.
- **Project snapshot:** `a8f50077-0b44-4f4f-aef9-df24568012df`; verified `valid: true`.
- **Second project snapshot:** `2a2f58ce-52cc-4141-942b-13cba2fb8c23`; listed as completed.
- **Document snapshot:** `214f8012-24ed-4012-bec9-3c44ac349d76`; verified `valid: true`.
- **Data impact:** source manuscripts were not modified by snapshot creation.
- **Limitation:** snapshot restore and full restore drill are not implemented/verified.

### CHG-20261208-002 — GitHub roadmap documentation

- **Status:** COMMITTED TO DOCUMENTATION BRANCH; PR pending creation
- **Repository:** `klery6959-dot/penulisan-vnext`.
- **Branch:** `docs/vnext-roadmap-and-recordkeeping`.
- **Commit:** `8022feb3543ddfe7812c6e84bd4ad089eebfd205`.
- **File:** `docs/ROADMAP-AND-EXECUTION-PLAN-2026-12-08.md`.
- **Scope:** evidence-based roadmap v2 and execution sequence.
- **Data impact:** no production manuscript/database changes.

## 9. Current known unresolved items

- `get_document` returned `{}` in a recent MCP session; `export_project` remains a working full-content fallback.
- Current stats: 15 projects, 307 chapters, 1,143 notes, 56 trash items, 1,944,438 words.
- Derived document total 1,450 differs from earlier register value 1,449; Integrity Auditor must reconcile.
- PR #2 remains open + draft and contains older baseline documentation.
- PR #3 remains open + draft + unmerged. User reported the preview UI acceptance checks passed; do not label PR merged/released.
- MCP v6 security findings require a fresh audit against deployed v7; do not assume fixed.
- No full backup/restore drill has been verified.
- V23 local IndexedDB queue and localStorage custom order may not be included in database snapshots.
- Migration source reconciliation remains open.
- Supabase leaked-password protection warning was previously recorded; no change is implied here.

## 10. Log maintenance

After every meaningful task, append a new CHG, DEC, TASK or dated addendum. Keep IDs unique. Update the roadmap only when priority, scope, status or acceptance criteria materially change. Link evidence using canonical GitHub, Supabase migration, MCP record, PR or deployment identifiers.
