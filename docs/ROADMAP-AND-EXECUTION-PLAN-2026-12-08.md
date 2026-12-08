# Penulisan VNext — Roadmap Pembangunan dan Pelaksanaan

**Versi:** 2.0  
**Tarikh baseline:** 8 Disember 2026  
**Status:** ROADMAP AKTIF — berdasarkan bukti semasa; belum menjadi kelulusan automatik untuk perubahan produksi  
**Repositori:** `klery6959-dot/penulisan-vnext`  
**Rujukan produksi:** Story Projek / Penulisan V23  
**Sasaran utama:** menjadikan MCP rakan kerja yang boleh mengurus manuskrip besar secara tepat, selamat, boleh disambung semula dan boleh diaudit.

> Dokumen ini menggantikan keutamaan roadmap P1 versi 1.0 apabila diterima. Ia tidak menandakan ciri yang belum dibina sebagai siap. Status mesti disokong oleh bukti operasi, ujian atau pemeriksaan kod yang dinyatakan.

---

## 1. Matlamat produk

Penulisan VNext bukan sekadar editor manuskrip. Ia perlu menjadi sistem pengurusan manuskrip yang membolehkan AI/MCP:

1. Menemui projek, seksyen, bab dan nota tanpa perlu meneka ID.
2. Membaca kandungan penuh dan metadata dengan respons yang konsisten.
3. Memahami struktur, susunan, hubungan, versi dan keadaan semasa manuskrip.
4. Melakukan operasi banyak dokumen dengan selamat, idempotent dan boleh disambung semula.
5. Mengesan masalah integriti sebelum mencadangkan atau melaksanakan pembaikan.
6. Membuat snapshot, mengesahkan checksum dan memulihkan data dengan bukti.
7. Mengekalkan konteks kerja antara sesi melalui PROJECT_STATE dan task ledger.
8. Merekod setiap perubahan penting supaya keputusan dan sejarah tidak hilang.

### Prinsip keutamaan

- **Keselamatan manuskrip dahulu:** jangan korbankan data asal demi kemudahan.
- **MCP-first:** utamakan operasi API/MCP yang mengurangkan panggilan rapuh dan kerja manual.
- **Read-before-write:** baca, semak pemilikan, versi dan kesan sebelum mutasi.
- **Preview-before-execute:** operasi besar atau berisiko mesti ada pratonton.
- **Idempotent + resumable:** retry tidak boleh menggandakan atau merosakkan data.
- **Evidence-based status:** hanya bukti yang boleh diperiksa membolehkan status VERIFIED.
- **V23 compatibility:** kekalkan V23 sebagai rujukan produksi sehingga cutover diluluskan secara khusus.
- **Additive and reversible first:** satu perubahan terkawal pada satu masa.

---

## 2. Baseline semasa — 8 Disember 2026

### 2.1 Perkara yang telah dibuktikan

| Komponen | Status semasa | Bukti / nota |
|---|---|---|
| V23 sebagai rujukan produksi | ACTIVE | VNext belum menggantikan V23. |
| Sambungan MCP P.vnext | AVAILABLE | Katalog MCP semasa berjaya memanggil operasi projek, dokumen, statistik, eksport dan snapshot. |
| MCP Edge Function | DEPLOYED v7 | Versi 7 dilaporkan aktif selepas penambahan enam operasi snapshot. |
| Senarai projek/dokumen | VERIFIED BASIC | `list_projects`, `list_documents` dan `get_stats` telah digunakan. |
| Export projek | VERIFIED | `export_project` memulangkan bundle dan kandungan dokumen. |
| Project Snapshot | VERIFIED | Snapshot persisten berjaya dicipta, disenaraikan dan disahkan. |
| Document Snapshot | VERIFIED | Snapshot persisten dokumen berjaya dicipta, disenaraikan dan disahkan. |
| Snapshot verification | VERIFIED FOR TESTED RECORDS | Pemeriksaan checksum/manifest untuk rekod yang diuji berjaya. |
| Snapshot UI dalam PR #3 | USER-ACCEPTED PREVIEW | Pengguna melaporkan semua ujian UI preview lulus. Pengesahan ini direkod sebagai penerimaan pengguna, bukan dakwaan ujian browser bebas. |

### 2.2 Rekod snapshot persisten yang diketahui

- Project snapshot: `a8f50077-0b44-4f4f-aef9-df24568012df`
  - Projek: Penulisan VNext
  - Kandungan: 1 project, 1 section, 5 documents
  - Verification: `valid: true`
- Project snapshot terdahulu: `2a2f58ce-52cc-4141-942b-13cba2fb8c23`
  - Rekod disenaraikan sebagai completed.
- Document snapshot: `214f8012-24ed-4012-bec9-3c44ac349d76`
  - Dokumen sumber: `23d14141-3305-4637-9a64-1d9602f718b1`
  - Verification: `valid: true`

Snapshot ialah salinan perlindungan. Ia **belum** bermaksud fungsi restore telah tersedia atau latihan pemulihan penuh telah lulus.

### 2.3 Skala data yang direkodkan

Statistik MCP terkini yang direkodkan:

- 15 projek
- 307 chapters
- 1,143 notes
- 56 item trash
- 1,944,438 jumlah perkataan

**Isu rekonsiliasi:** 307 chapters + 1,143 notes = 1,450 dokumen, sedangkan daftar terdahulu menyatakan 1,449 dokumen. Perbezaan ini belum diselesaikan. Jangan mengubah atau menyelaraskan rekod berdasarkan andaian; Integrity Auditor perlu mengenal pasti sumber perbezaan.

### 2.4 Had dan isu yang masih terbuka

1. `get_document` pernah memulangkan objek kosong `{}` dalam sesi MCP, walaupun `list_documents` dan `export_project` berfungsi. Ini ialah isu kebolehpercayaan bacaan yang perlu diasingkan dan diuji.
2. Belum ada Integrity Auditor menyeluruh yang menghasilkan laporan isu berasaskan semua projek.
3. Belum ada Snapshot Restore yang disahkan melalui latihan pemulihan sebenar.
4. Belum ada job engine persisten dengan checkpoint, retry, resume dan item-level result.
5. Belum ada Batch Operations khusus yang selamat untuk ratusan dokumen.
6. Belum ada Revision History lengkap dengan diff dan restore-as-new-revision.
7. Search asas wujud, tetapi carian lanjutan, backlinks dan dependency graph belum disahkan.
8. AI Workspace / PROJECT_STATE belum tersedia sebagai sistem yang dibina semula daripada rekod berversi.
9. Tiada latihan full backup/restore yang telah disahkan.
10. V23 local IndexedDB queue dan custom ordering dalam localStorage (`ORD`) tidak semestinya termasuk dalam database snapshot.
11. Terdapat percanggahan statistik dokumen yang perlu diaudit.
12. Security findings yang direkod untuk MCP v6 mesti diaudit semula terhadap kod dan deployment v7. Jangan anggap ia telah diperbaiki hanya kerana versi bertambah.
13. Rekonsiliasi source migration lama masih perlu diselesaikan; jangan replay migration yang telah digunakan.
14. Auth warning berkaitan Leaked Password Protection pernah direkod. Sebarang perubahan auth memerlukan penilaian impak dan kelulusan khusus.

### 2.5 Status GitHub dan deployment

- PR #1: merged.
- PR #2: open + draft; mengandungi baseline reka bentuk dan dokumen terdahulu.
- PR #3: open + draft + unmerged; mengandungi Snapshot Verification Engine dan UI.
- PR #3 preview: deploy `6b175969e599b65d376816aa`, state `ready`; pengguna melaporkan ujian UI lulus.
- PR #3 tidak boleh dianggap merged atau released.
- Dokumen baseline P1 terdahulu berada pada branch `vnext/p1-design-baseline`; dokumen roadmap ini diletakkan pada branch dokumentasi berasingan berasaskan `main` supaya tidak menyalin keseluruhan kandungan PR #2.

---

## 3. Roadmap mengikut fasa dan keutamaan

## P0 — MCP Reliability & Manuscript Read Path

**Keutamaan:** paling tinggi  
**Tujuan:** pastikan MCP boleh membaca kandungan manuskrip dengan betul dan mengembalikan hasil yang stabil sebelum menambah automasi yang lebih kompleks.

### Skop

- Siasat dan baiki tingkah laku `get_document` yang pernah menghasilkan `{}`.
- Bandingkan laluan `get_document`, `list_documents`, `export_project` dan implementasi RPC/API yang mendasarinya.
- Tetapkan response envelope yang konsisten: `ok`, `data`, `error`, `meta.request_id`.
- Bezakan dokumen tidak wujud, bukan milik pengguna, kandungan kosong dan kegagalan connector.
- Pastikan output kandungan Markdown tidak terpotong tanpa amaran.
- Tambah pagination/cursor yang stabil untuk senarai dokumen dan hasil carian besar.
- Sediakan operasi ringkasan metadata supaya MCP tidak perlu memuat turun semua body dokumen untuk setiap pertanyaan.
- Pastikan semua mutasi mempunyai pengesahan pemilikan dan `expected_version` jika berkaitan.
- Audit semula keselamatan MCP v7: token melalui header, GET read-only, destructive confirmation pada semua transport, CORS, scope dan redacted logging.
- Kekalkan kontrak alat sedia ada semasa menambah baik gateway; perubahan nama/schema perlu versi dan migration path.

### Acceptance gate

- `get_document` lulus ujian untuk dokumen biasa, dokumen panjang, dokumen kosong, ID tidak wujud dan dokumen bukan milik pengguna.
- Kandungan penuh boleh diambil melalui MCP tanpa kehilangan senyap.
- Pagination tidak menggandakan atau melangkau item apabila digunakan mengikut kontrak.
- Semua respons mempunyai request ID dan error code yang stabil.
- GET tidak boleh mengubah data.
- Laluan MCP JSON-RPC dan direct mode menggunakan authorization/confirmation pipeline yang sama.
- Regression test untuk alat MCP sedia ada lulus.

**Status:** NOT COMPLETE — reliability fix dan security re-audit belum dibuktikan.

---

## P1 — Integrity Auditor (read-only dahulu)

**Keutamaan:** sangat tinggi  
**Tujuan:** memberi gambaran yang boleh dipercayai tentang kesihatan manuskrip sebelum operasi pemindahan, restore atau batch.

### Skop audit

- Perbezaan bilangan projek/dokumen/sections antara statistik, export dan query.
- Dokumen tanpa projek/section yang sah atau parent mismatch.
- ID pendua dan rujukan silang yang tidak sah.
- Dokumen kosong, kandungan tidak boleh dibaca atau metadata tidak lengkap.
- Susunan dokumen/section dan perbezaan persisted position dengan custom local order.
- Potensi kandungan pendua melalui hash kandungan; persamaan perkataan sahaja bukan bukti pendua.
- Hubungan orphan, missing reference dan broken links.
- Snapshot yang tidak lengkap, manifest tidak sepadan atau checksum gagal.
- Status migration yang tidak sepadan dengan source SQL dalam Git.
- Ringkasan saiz projek: bilangan dokumen, jumlah perkataan, dokumen terbesar dan rekod yang mencurigakan.

### Output

Setiap isu mesti mempunyai:

- `issue_id`
- `project_id` dan `document_id` jika berkaitan
- kategori dan severity
- bukti yang boleh diperiksa
- status: open / reviewed / resolved / accepted-risk
- cadangan tindakan
- sama ada tindakan itu read-only atau memerlukan kelulusan

### Peraturan keselamatan

Versi pertama **read-only**. Jangan auto-merge, auto-delete, auto-repair atau auto-normalize manuskrip.

### Acceptance gate

- Audit seluruh 15 projek yang direkodkan dan bandingkan hasil dengan statistik/export.
- Isu kiraan 1,449 vs 1,450 diterangkan dengan bukti.
- Laporan boleh diulang dan menghasilkan keputusan konsisten.
- Tiada row manuskrip berubah semasa audit.

**Status:** NOT STARTED.

---

## P2 — Snapshot Restore & Recovery Drill

**Keutamaan:** sangat tinggi  
**Tujuan:** menjadikan snapshot sebagai mekanisme pemulihan sebenar, bukan sekadar rekod backup yang boleh disahkan.

### Skop

- Restore preview: tunjuk projek, section, dokumen, jumlah perkataan, konflik dan item yang akan dicipta.
- Restore-to-new-project sebagai mod lalai.
- Kekalkan pemetaan ID sumber kepada ID baharu.
- Kekalkan urutan, metadata, section parent dan kandungan Markdown.
- Verify checksum sebelum dan selepas restore.
- Sediakan dry-run dan laporan hasil.
- Sokong restore status dan recovery log.
- Rancang konflik jika sumber asal masih wujud atau telah berubah.
- Tambah pilihan overwrite hanya selepas reka bentuk, backup tambahan dan pengesahan khusus; bukan lalai.
- Tentukan cara snapshot merangkumi atau mengecualikan local queue dan local order.

### Acceptance gate

- Restore satu projek ujian ke projek baharu.
- Bandingkan bilangan, checksum kandungan, struktur, urutan dan rujukan.
- Ulang restore dengan idempotency tanpa mencipta salinan tidak terkawal.
- Simulasikan kegagalan pertengahan proses dan buktikan recovery/resume.
- Latihan pemulihan direkod lengkap.
- Tiada restore-overwrite ke manuskrip asal dalam ujian awal.

**Status:** NOT STARTED.

---

## P3 — Durable Background Jobs & Batch Operations

**Keutamaan:** tinggi  
**Tujuan:** membolehkan MCP mengurus ratusan atau ribuan dokumen tanpa satu panggilan besar yang rapuh.

### Job engine

- Job header dengan jenis operasi, pemilik, status, input hash, progress dan timestamps.
- Item table dengan status setiap dokumen.
- Checkpoint berkala.
- Retry terhad dengan backoff.
- Resume selepas timeout atau connector disconnect.
- Pause, resume dan cancel.
- Idempotency key dan request hash.
- Audit trail bagi setiap item.
- Error isolation supaya satu dokumen gagal tidak menghentikan keseluruhan job kecuali polisi menyatakannya.

### Batch operations

- Preview jumlah dan skop item sebelum execute.
- Import/move/clone/reorder/update metadata secara batch.
- Result per item: succeeded / skipped / failed / conflict.
- Dry-run dan duplicate detection.
- Export laporan CSV/JSON.
- Rate limit dan saiz batch yang terkawal.

### Rehearsal

Mulakan dengan ujian 100 dokumen menggunakan dataset ujian/sanitized. Naikkan skala hanya selepas ukuran prestasi dan pemulihan stabil.

### Acceptance gate

- Job boleh dihentikan dan disambung tanpa kehilangan checkpoint.
- Retry tidak menghasilkan duplicate write.
- Item gagal boleh dikenal pasti dan diulang secara berasingan.
- Operasi batch mempunyai preview dan result per item.
- Ujian 100 dokumen lulus sebelum rehearsal berskala lebih besar.

**Status:** NOT STARTED.

---

## P4 — Revision History & Versioned Editing

**Keutamaan:** tinggi  
**Tujuan:** setiap perubahan manuskrip boleh dijejak dan dipulihkan tanpa kehilangan versi sebelumnya.

### Skop

- Revision record bagi setiap dokumen.
- Simpan author/actor, timestamp, source, version dan content hash.
- Diff antara dua revision.
- Optimistic concurrency dengan `expected_version`.
- Restore sebagai revision baharu, bukan memadam sejarah.
- Label/checkpoint untuk milestone manuskrip.
- Hubungkan revision dengan MCP request/job ID.
- Bezakan autosave checkpoint daripada revision bermakna jika perlu.

### Acceptance gate

- Perubahan content menghasilkan revision yang boleh dibaca.
- Diff menunjukkan perubahan tepat.
- Stale write ditolak sebagai conflict.
- Restore menghasilkan revision baharu dan sejarah lama kekal.
- Revision boleh dijejak kepada operasi MCP.

**Status:** NOT STARTED.

---

## P5 — Search, Relationships & Manuscript Graph

**Keutamaan:** sederhana tinggi  
**Tujuan:** MCP boleh mencari dan memahami hubungan antara dokumen tanpa membaca keseluruhan projek.

### Skop

- Full-text search dengan pagination dan snippet.
- Filter mengikut projek, section, jenis dokumen, tag dan metadata.
- Backlinks dan outgoing links.
- Typed relationships: character, location, event, chapter, source, canon fact.
- Dependency impact: tunjuk dokumen yang terkesan apabila satu fakta berubah.
- Search by ID/title/exact phrase/content.
- Relationship validation dan orphan report.

### Acceptance gate

- Search besar tidak mengembalikan keputusan pendua atau kehilangan halaman.
- Backlinks boleh dibina semula daripada data.
- Dependency report menunjukkan semua rekod yang berkaitan untuk fixture ujian.
- Perubahan relationship boleh diaudit dan dibatalkan secara terkawal.

**Status:** PARTIAL / LEGACY — carian asas wujud; graph/backlinks belum disahkan.

---

## P6 — AI Workspace & PROJECT_STATE

**Keutamaan:** sederhana tinggi selepas data layer stabil  
**Tujuan:** memulihkan konteks cerita dan status kerja dengan ringkas, tepat dan berstruktur.

### Skop

- `PROJECT_STATE` versioned context package.
- Project summary, struktur, dokumen utama, task aktif dan keputusan belum selesai.
- Canon/source hierarchy.
- Fact IDs yang stabil.
- Timeline precision: EXACT / APPROXIMATE / RELATIVE / UNKNOWN.
- POV knowledge boundary.
- Spoiler boundary.
- Applicability dan confidence.
- Research coverage dan source registry.
- Canon change proposal/approval workflow.
- Task ledger: objective, inputs, outputs, touched document IDs, decisions, pending work.
- Context package mesti boleh dibina semula daripada rekod, bukan bergantung pada ingatan chat semata-mata.

### Acceptance gate

- Context package untuk projek besar dibina dalam panggilan MCP terkawal.
- Output mempunyai versi dan tarikh sumber.
- Fakta bercanggah atau unresolved decision ditandakan, bukan disatukan secara senyap.
- Cadangan canon tidak menjadi canon tanpa kelulusan penulis.
- Spoiler dan POV boundary diuji dengan fixture.

**Status:** NOT STARTED.

---

## P7 — VNext Management UI

**Keutamaan:** selepas API dan job engine stabil  
**Tujuan:** menyediakan kawalan manusia yang jelas untuk operasi MCP dan manuskrip.

### Pusat pengurusan

- Dashboard dan Manuscript Explorer.
- Backup/Snapshot Center.
- Integrity Audit Center.
- Job Center.
- Revision History.
- Search & Relationship Explorer.
- AI Agent Activity / Task Ledger.
- Conflict Center.
- Status saved / saving / offline / syncing / conflict / failed.
- Paparan preview sebelum operasi besar.
- Mobile/PWA usability dan service-worker update safety.

### Acceptance gate

- Critical journey lulus ujian mobile.
- Status operasi jelas dan tidak mengelirukan.
- Pengguna boleh melihat skop dan hasil operasi agent.
- UI tidak memintas permission/confirmation yang dikuatkuasakan oleh server.

**Status:** PARTIAL — Snapshot UI tersedia dalam kerja PR #3; pusat pengurusan penuh belum dibina.

---

## P8 — Release Rehearsal & Controlled Cutover

**Keutamaan:** terakhir  
**Tujuan:** hanya menggantikan V23 selepas sistem pemulihan, integriti dan penerimaan benar-benar terbukti.

### Skop

- Freeze release candidate.
- Full backup + manifest verification.
- Sanitized migration rehearsal.
- Count/hash/reference/order comparison.
- Restore drill dan rollback/forward-recovery rehearsal.
- Browser, mobile, auth, RLS, MCP contract dan offline sync tests.
- Old-client compatibility.
- Performance test pada manuskrip berskala besar.
- Explicit author approval sebelum cutover.
- Staged deployment dan monitoring.
- Rollback window.

### Acceptance gate

- Semua blocker kritikal ditutup.
- Backup/restore drill lulus.
- Data parity disahkan.
- Mobile/browser/MCP acceptance lulus.
- Penulis memberi kelulusan cutover secara khusus.

**Status:** NOT STARTED. V23 kekal sebagai rujukan produksi.

---

## 4. Urutan kerja yang disyorkan

| Urutan | Work item | Sebab |
|---:|---|---|
| 1 | P0.1 — Reproduce/fix `get_document` response | MCP mesti boleh membaca manuskrip dengan boleh dipercayai. |
| 2 | P0.2 — MCP v7 security/contract re-audit | Elak automasi berkuasa berjalan melalui laluan yang tidak konsisten. |
| 3 | P0.3 — Pagination + response envelope | Mengurangkan panggilan dan kegagalan pada projek besar. |
| 4 | P1.1 — Read-only Integrity Auditor | Mengetahui keadaan data sebelum restore/migration/batch. |
| 5 | P2.1 — Restore preview + restore-to-new-project | Membolehkan pemulihan yang boleh diuji tanpa overwrite. |
| 6 | P3.1 — Job engine minimum | Menjadi asas semua operasi besar. |
| 7 | P3.2 — Batch import/move/clone/reorder | Menjimatkan masa pengurusan banyak dokumen. |
| 8 | P4 — Revision History | Melindungi perubahan harian dan kerja AI. |
| 9 | P5 — Search & Relationships | Memudahkan navigasi dan analisis manuskrip. |
| 10 | P6 — PROJECT_STATE / AI Workspace | Memulihkan konteks secara konsisten. |
| 11 | P7 — Management UI | Menyediakan kawalan visual bagi sistem yang sudah stabil. |
| 12 | P8 — Release rehearsal/cutover | Hanya selepas semua acceptance gates. |

Setiap work item mesti dipecahkan kepada tugas kecil. Satu tugas = satu objektif = satu output yang diuji = satu laporan handoff.

---

## 5. Definition of Done

Sesuatu ciri hanya boleh ditandakan:

- **PROPOSED:** idea/skop telah didokumenkan.
- **DESIGNED:** kontrak, model data, risiko dan acceptance criteria telah ditulis.
- **IMPLEMENTED:** kod/schema telah dibina pada branch atau target yang dinyatakan.
- **DEPLOYED:** versi yang dinyatakan benar-benar aktif pada environment sasaran.
- **VERIFIED:** ujian yang dinyatakan lulus dan bukti direkodkan.
- **USER-ACCEPTED:** pengguna telah menguji dan menerima hasilnya.
- **RELEASED:** release/cutover diluluskan secara khusus.

Status ini tidak boleh digabungkan. Contohnya, DEPLOYED tidak bermaksud VERIFIED, dan USER-ACCEPTED tidak bermaksud RELEASED.

---

## 6. Change-control dan keselamatan

- Kekalkan V23 sebagai production reference.
- Tiada Supabase Development Branch baharu diperlukan; keputusan kos terdahulu kekal.
- Perubahan produksi dibuat satu demi satu.
- Semak migration history dan live catalog sebelum menambah migration.
- Jangan replay migration yang telah digunakan.
- Gunakan perubahan additive/reversible dahulu.
- Simpan pre-change evidence, recovery path dan post-change verification.
- Jangan gunakan kandungan manuskrip peribadi sebagai fixture ujian.
- Operasi destructive, overwrite restore, purge trash, token rotation, auth setting changes dan production cutover memerlukan pengesahan khusus serta pelan pemulihan.
- Jangan commit token, service-role key, password atau kandungan sensitif.
- Security findings lama perlu diperiksa semula terhadap versi aktif sebelum membuat dakwaan status.

---

## 7. Risiko utama yang mesti dipantau

| Risiko | Tindakan kawalan |
|---|---|
| `get_document` menghasilkan `{}` | Reproduce, isolate transport/RPC/normalization, regression-test. |
| Count mismatch 1,449 vs 1,450 | Reconcile melalui auditor; jangan ubah data berdasarkan tekaan. |
| Local queue/order tidak masuk snapshot | Dokumentasikan coverage dan tambah manifest/sync-state strategy. |
| Restore merosakkan sumber | Restore-to-new-project sebagai default; overwrite gated. |
| Job retry menggandakan data | Idempotency key + request hash + per-item state. |
| MCP authorization tidak seragam | Shared execution pipeline + transport regression tests. |
| Migration SQL source hilang | Reconcile exact version/source; jangan replay unknown migration. |
| Context AI tidak konsisten | Versioned PROJECT_STATE + source references + task ledger. |
| PR/dokumen lama menyatakan status usang | Append-only dated addendum dan cross-link ke roadmap ini. |

---

## 8. Dokumen rujukan berkaitan

Dokumen reka bentuk P1 terdahulu berada pada branch `vnext/p1-design-baseline` dan PR #2 masih draft. Selepas dokumen itu digabungkan, pautan rujukan utama termasuk:

- `docs/AUTHORITATIVE-PROJECT-STATUS-AND-DECISION-REGISTER.md`
- `docs/P1-MCP-VNEXT-CONTRACT.md`
- `docs/P1-DATA-MODEL-AND-MIGRATION-PLAN.md`
- `docs/P1-REQUIREMENTS-TRACEABILITY.md`
- `docs/P1-IMPLEMENTATION-ROADMAP.md` (versi 1.0; digantikan oleh roadmap ini apabila diterima)

Dokumen ini ialah roadmap operasi semasa, bukan pengganti kepada kontrak API, migration plan atau register keputusan.

---

## 9. Log perubahan roadmap

### 2026-12-08 — ROADMAP-002

- Menyediakan roadmap berdasarkan keadaan MCP P.vnext dan bukti semasa Snapshot.
- Mengangkat MCP read reliability sebagai P0 kerana `get_document` pernah memulangkan `{}`.
- Merekod dua project snapshot dan satu document snapshot persisten yang telah disahkan melalui MCP.
- Merekod PR #3 sebagai open + draft + unmerged, dengan penerimaan preview UI yang dilaporkan pengguna.
- Mengemas kini keutamaan kepada Integrity Auditor, Restore, Jobs/Batch, Revision History, Search/Relationships dan AI Workspace.
- Merekod percanggahan kiraan dokumen 1,449 vs 1,450 untuk audit.
- Menegaskan bahawa snapshot verification tidak sama dengan restore dan tidak membuktikan full backup/restore drill.
- Tiada perubahan pada manuskrip atau database dibuat semasa penyediaan roadmap ini.

**Next task:** P0.1 — reproduce and resolve `get_document` returning an empty object.
