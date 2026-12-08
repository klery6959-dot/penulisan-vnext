# PENULISAN VNEXT — SPESIFIKASI TEKNIKAL LENGKAP
**Dokumen:** Technical Product & System Specification  
**Dokumen:** Technical Product & System Specification  
**Versi:** 1.0  
**Status:** BASELINE / PROPOSED — P0 Preparation & Safety Foundation  
**Tarikh:** 7 Disember 2026  
**Sasaran:** Penulisan VNext  
**Repositori:** `klery6959-dot/penulisan-vnext`  
**Asas sedia ada:** Story Projek / Penulisan V23

---

## 1. Ringkasan Eksekutif

Penulisan VNext ialah evolusi aplikasi Story Projek yang menumpukan keselamatan manuskrip, integriti data, operasi berskala besar, kebolehkesanan perubahan dan aliran kerja penulisan yang lebih kukuh. VNext tidak boleh menganggap V23 sebagai kod yang boleh dibuang begitu sahaja: tingkah laku sedia ada, struktur data, MCP, eksport/import, autosave dan penggunaan mudah alih mesti diaudit serta dipelihara semasa migrasi.

Pelaksanaan dibuat secara berperingkat. V23 dan pangkalan data produksi kekal sebagai sistem rujukan sehingga pengganti diuji dan diluluskan. Keputusan pengguna pada 7 Disember 2026 menetapkan database produksi utama sebagai sasaran terus bagi perubahan skema VNext; Supabase Development Branch atau database pembangunan berasingan tidak diperlukan. Setiap perubahan mesti disertakan migrasi berversi, preflight, ujian selamat, pengesahan selepas perubahan dan pelan rollback/forward-recovery.

## 2. Matlamat Produk

1. Melindungi manuskrip daripada kehilangan, penduaan atau kerosakan.
2. Menyediakan snapshot dan manifest projek yang boleh disahkan.
3. Menjadikan import, eksport, pemulihan dan migrasi boleh disambung semula.
4. Menyediakan operasi pukal dengan hasil per item dan perlindungan idempotensi.
5. Menyediakan sejarah versi, diff dan pemulihan versi.
6. Mempertingkat carian, hubungan dokumen dan navigasi manuskrip.
7. Menjadikan MCP konsisten, boleh diaudit dan selamat.
8. Menyediakan konteks AI yang tidak mengubah canon tanpa kebenaran.
9. Mengekalkan pengalaman mobile-first yang ringan.

## 3. Prinsip Kejuruteraan

- **Data first:** manuskrip pengguna lebih penting daripada kemudahan UI.
- **Backward compatibility:** jangan putuskan format V23 sebelum laluan migrasi disahkan.
- **No silent data loss:** setiap operasi destruktif mesti mempunyai preview, rekod dan pemulihan yang munasabah.
- **Idempotent by design:** retry tidak boleh mencipta pendua.
- **Optimistic concurrency:** elakkan overwrite sunyi apabila dua sesi mengubah dokumen.
- **Least privilege:** akses pengguna dan MCP mesti dibatasi pada pemilik data.
- **Observable operations:** operasi panjang mempunyai job ID, status, progress dan log.
- **Mobile-first:** fungsi penting mesti boleh digunakan pada telefon.
- **Evidence-based migration:** kiraan, checksum dan audit sebelum/selepas mesti boleh dibandingkan.

## 4. Skop Sistem

### 4.1 Komponen utama
1. Manuscript Core — projek, bahagian, bab dan nota.
2. Project Intelligence — snapshot, manifest, statistik dan status.
3. Integrity Auditor — pengesanan pendua, rujukan rosak, ID tidak sah dan struktur tidak konsisten.
4. Migration Manager — import, migrasi, verifikasi dan rollback.
5. Background Job Manager — operasi panjang dengan checkpoint dan retry.
6. Batch Operations — kemas kini/pindah/padam/pulih berbilang dokumen secara terkawal.
7. Revision History — versi, diff dan restore.
8. Search & Relationships — carian lanjutan, backlink dan hubungan dokumen.
9. Backup & Recovery — eksport penuh, manifest, checksum dan ujian pemulihan.
10. MCP Gateway — API alat yang berversi, konsisten dan boleh diaudit.
11. AI Workspace — context package, tugasan AI dan perlindungan canon.
12. VNext UI — dashboard, explorer, editor, pusat backup dan job center.

### 4.2 Di luar skop awal
- Penulisan semula total tanpa audit V23.
- Menghapuskan atau menggantikan data produksi secara terus.
- AI yang meluluskan perubahan canon secara automatik.
- Ciri kolaborasi masa nyata berbilang pengguna sebelum model konflik diuji.
- Pembayaran atau ciri sosial yang tidak diperlukan untuk integriti manuskrip.

## 5. Seni Bina Sasaran

**Frontend:** HTML/CSS/JavaScript modular sebagai laluan migrasi awal; pemisahan modul secara beransur-ansur. Kekalkan sokongan PWA dan skrin kecil.  
**Backend:** Supabase Auth, PostgreSQL, Edge Functions dan Storage.  
**Client storage:** IndexedDB untuk cache/queue tempatan jika diperlukan; localStorage hanya untuk tetapan kecil dan bukan sumber kebenaran manuskrip.  
**Hosting:** Netlify atau hosting sedia ada selepas konfigurasi dan aliran deployment diaudit.  
**Testing:** unit, integration, migration, security/RLS, MCP contract dan end-to-end mobile.

Aliran umum:
Client UI → Application Services → MCP/API Gateway → Supabase Auth + PostgreSQL/Storage.  
Semua operasi penulisan melalui lapisan servis yang mengesahkan pemilik, versi dokumen, idempotency key dan skop transaksi.

## 6. Model Data dan Penemuan Skema V23

### 6.1 Skema produksi yang diperiksa secara read-only pada 7 Disember 2026
Jadual awam yang ditemui:
- `projects`: 14 baris; id, user_id, name, timestamps, position, version.
- `documents`: 1,445 baris; id, user_id, project_id, title, content, timestamps, position, section_id, words, version.
- `sections`: 306 baris; id, user_id, project_id, name, position, timestamps.
- `trash_items`: 55 baris; jenis, ref_id, project_id, label, payload, deleted_at.
- `mcp_tokens`: 2 baris; token metadata/hash, user_id, expiry dan last-used.
- `mcp_log`: 1,943 baris; user_id, token_id, tool, ok, detail, created_at.
- `project_audit_records`: 0 baris; rekod audit projek.

Semua tujuh jadual yang disenaraikan mempunyai RLS enabled. Foreign key utama menghubungkan projects, documents dan sections. Ini ialah pemerhatian skema pada masa audit, bukan jaminan bahawa tiada objek lain dalam schema lain.

### 6.2 Migration history yang ditemui
- 20261126093318 — init_penulisan
- 20261128102954 — add_manual_order_position
- 20261128112555 — fasa_a1_sections_rebuild
- 20261128112608 — fasa_a2_columns_triggers
- 20261128112907 — fasa_b1_trash_items
- 20261129103542 — fasa_d1_drop_deleted_at
- 20261129103740 — fasa_d2_token_hash_and_log
- 20261202121158 — create_project_audit_records

### 6.3 Jadual sasaran VNext — cadangan, belum dicipta
- `document_revisions`
- `background_jobs`
- `background_job_items`
- `migration_runs`
- `migration_items`
- `backup_records`
- `backup_items`
- `document_relationships`
- `project_states`
- `project_tags`
- `document_tags`
- `ai_tasks`
- `operation_idempotency`
- `integrity_audits`
- `integrity_issues`

Setiap jadual baharu perlu mempunyai pemilikan yang jelas, foreign key/index yang sesuai, RLS dan polisi berdasarkan pemilikan sebenar. Jangan menyalin polisi generik tanpa memeriksa model akses. Jangan dedahkan service-role key pada frontend.

## 7. Spesifikasi Sub-sistem

### 7.1 Project Snapshot & Manifest
Snapshot menyimpan gambaran konsisten projek: project metadata, senarai section, dokumen dalam urutan, versi, jumlah perkataan, masa snapshot dan checksum. Manifest menyatakan format, versi skema, jumlah item dan algoritma checksum. Snapshot mesti boleh dieksport dan digunakan untuk membandingkan keadaan sebelum/selepas operasi.

### 7.2 Integrity Auditor
Audit memeriksa:
- dokumen tanpa projek atau section yang sah;
- section yatim dan hubungan foreign key;
- ID berulang atau format tidak sah dalam fail import;
- tajuk/kandungan kosong mengikut peraturan produk;
- pendua berdasarkan checksum kandungan ternormal;
- ketidakpadanan words count;
- susunan/position bertindih atau tidak konsisten;
- item trash yang rujukannya tidak lagi wujud.

Hasil audit: audit_id, masa, skop, status, ringkasan kiraan, isu individu, severity, cadangan tindakan dan status resolusi. Auditor tidak membetulkan data secara automatik tanpa mod preview dan kelulusan.

### 7.3 Migration & Import Manager
Aliran: pilih sumber → parse → preview → mapping → checksum → duplicate detection → dry run → execute → verify → report.  
Setiap item mempunyai status: pending, processing, imported, skipped_duplicate, failed, verified atau rolled_back.  
Setiap run mempunyai migration_id, source fingerprint, target project, progress, checkpoint, error log dan masa mula/tamat. Retry menggunakan idempotency key dan tidak menggandakan item yang telah berjaya.

### 7.4 Background Job Manager
Job menyimpan job_id, type, owner, status, progress, total, checkpoint, attempts, idempotency key, error dan timestamps. Status: queued, running, paused, retrying, completed, failed, cancelled. Job mesti boleh disambung semula selepas timeout atau reload. Job yang gagal tidak boleh menandakan keseluruhan operasi berjaya.

### 7.5 Batch Operations
Sokong multi-select, bulk move, bulk tag, bulk export, bulk restore dan operasi kemas kini yang dibenarkan. Setiap item mengembalikan status tersendiri. Operasi perlu mempunyai preview, had saiz, transaksi atau strategi kompensasi, dan ringkasan berjaya/gagal. Pemadaman pukal memerlukan pengesahan eksplisit.

### 7.6 Revision History
Setiap revision menyimpan document_id, version, content snapshot atau delta yang boleh dipulihkan, checksum, author/source, created_at dan operation_id. Diff membandingkan versi. Restore menghasilkan versi baharu; ia tidak memadam sejarah lama. Update perlu membawa expected_version untuk mengelakkan lost update.

### 7.7 Advanced Search & Relationships
Carian menyokong tajuk, kandungan, projek, section, tag, jenis dokumen dan tarikh. Hubungan dokumen mempunyai source_document_id, target_document_id, relation_type, metadata dan pemilik. Backlinks dan outgoing links perlu dikira secara konsisten. Penghapusan sasaran perlu meninggalkan hubungan yang dipadam atau dibersihkan mengikut polisi yang ditetapkan.

### 7.8 Backup & Recovery
Backup merangkumi projek, sections, documents, urutan, metadata, hubungan dan manifest. Sertakan checksum setiap fail dan checksum keseluruhan. Sediakan verify-only mode dan restore ke projek baharu sebagai laluan paling selamat. Restore atas projek sedia ada memerlukan preview konflik dan pengesahan.

### 7.9 MCP Gateway
API MCP dibahagi kepada domain:
- project: list/get/snapshot/audit;
- document: list/get/create/update/move/batch;
- migration: preview/start/status/retry/cancel;
- backup: export/verify/restore;
- revision: list/diff/restore;
- search: query;
- relationships: list/create/remove.

Setiap respons menggunakan envelope konsisten: `ok`, `data`, `error`, `meta`, `request_id`. Operasi tulis memerlukan authorization, ownership check, input validation, idempotency dan audit log. Alat destructive memerlukan confirmation token atau langkah pengesahan khusus.

### 7.10 AI Workspace & Canon Protection
AI menerima context package dengan skop projek, dokumen terpilih, metadata dan arahan. AI task log menyimpan input reference, output reference, model/task metadata, status dan keputusan pengguna. Status canon: PROPOSED, APPROVED, LOCKED, REVISED, DEPRECATED. AI hanya mencadangkan perubahan; status APPROVED/LOCKED hanya ditetapkan melalui tindakan pengguna atau polisi eksplisit.

## 8. Reka Bentuk UI/UX

1. Dashboard: projek terkini, status autosave, amaran integriti, backup dan job aktif.
2. Manuscript Explorer: tree projek/section/dokumen, multi-select dan carian.
3. Editor: autosave state jelas, version conflict notice, revision history dan mobile layout.
4. Backup Center: create/export/verify/restore.
5. Job Center: progress, checkpoint, retry dan error detail.
6. Audit Center: senarai isu, severity, preview pembaikan dan rekod resolusi.

UI mesti menunjukkan perbezaan antara saved, saving, offline, conflict dan failed. Jangan memaparkan kejayaan sebelum server mengesahkan operasi.

## 9. Keselamatan dan Integriti

- RLS diaktifkan untuk semua jadual dalam schema terdedah.
- Polisi SELECT/INSERT/UPDATE/DELETE mengesahkan pemilik rekod dan hubungan parent.
- UPDATE polisi mesti mempunyai USING dan WITH CHECK.
- Jangan gunakan user-editable metadata sebagai sumber authorization.
- Service-role/secret key tidak boleh dihantar kepada client.
- MCP token disimpan sebagai hash, boleh tamat tempoh dan boleh dibatalkan.
- Rate limit operasi berat dan MCP.
- Idempotency key untuk operasi berulang.
- Audit log bagi perubahan penting.
- Optimistic locking menggunakan version/updated_at.
- Tiada hard delete lalai untuk manuskrip pengguna.
- Backup dan ujian restore berkala.

## 10. Strategi Migrasi V23 → VNext

Fasa A — Discovery: audit kod, semua fungsi V23, jadual, RLS, RPC/Edge Functions, MCP tools, local storage dan format backup.  
Fasa B — Production baseline: semak semula schema, migration history, RLS, dependency, row counts dan aplikasi yang sedang aktif; sediakan baseline bertarikh serta data sintetik/ujian yang tidak mendedahkan manuskrip.  
Fasa C — Core protection: snapshot, manifest, checksum, integrity auditor dan revision model.  
Fasa D — Migration engine: import preview, idempotency, job checkpoints dan verification.  
Fasa E — MCP/API: kontrak v1, structured responses dan tests.  
Fasa F — UI: explorer, editor, job center, backup center.  
Fasa G — Acceptance: ujian data berskala, recovery drill, mobile QA dan security review.  
Fasa H — Cutover: hanya selepas kelulusan eksplisit; backup akhir, migration rehearsal, verification, rollback window dan deployment berperingkat.

## 11. Ujian Penerimaan

1. Import 100 dokumen dan semua kandungan/section sepadan.
2. Import semula sumber sama tidak mencipta pendua.
3. Job boleh disambung selepas interruption.
4. Kegagalan item dilaporkan tanpa menyembunyikan item lain.
5. Batch move/update mengekalkan pemilikan dan urutan.
6. Diff menunjukkan perubahan antara dua revision.
7. Restore revision menghasilkan versi baharu dan sejarah kekal.
8. Export → import mengekalkan projek, section, dokumen dan order.
9. Snapshot checksum boleh disahkan.
10. RLS menghalang pengguna membaca atau mengubah projek pengguna lain.
11. MCP menolak token tidak sah/luput dan permintaan tanpa kebenaran.
12. Semua aliran utama boleh digunakan pada telefon.

## 12. P0 — Preparation & Safety Foundation

- Sahkan sumber V23 dan checksum arkib.
- Rekod baseline Git repository dan branch.
- Simpan spesifikasi teknikal dalam Penulisan dan repository.
- Audit read-only skema, migration history, RLS dan status Supabase.
- Sediakan baseline test plan dan migration inventory.
- Sediakan baseline test plan dan migration inventory.
- Tiada deployment produksi dalam P0.
- Tiada perubahan skema produksi dalam P0.

## 13. Status Pelaksanaan pada 7 Disember 2026

| Item | Status |
|---|---|
| V23 archive received and inspected | DONE — file inventory and initial code scan |
| GitHub repository baseline | DONE — main branch found |
| VNext Git branch | DONE — vnext/p0-preparation-safety |
| Penulisan project for specification | DONE |
| Technical specification storage | DONE — verified in Penulisan and GitHub branch |
| Supabase production schema audit | DONE — read-only |
| Supabase migration inventory | DONE — read-only |
| Supabase issues scan | DONE — one warning: leaked password protection disabled |
| Supabase Development Branch | NOT REQUIRED — user selected direct production changes on 7 Dec 2026 |
| V23 code deep audit | IN PROGRESS — initial static/read-only scan complete; deeper tests pending |
| Database schema changes | NOT STARTED |
| MCP implementation | NOT STARTED |
| VNext UI implementation | NOT STARTED |
| Production deployment | NOT STARTED |

## 14. Keputusan dan Risiko

Risiko utama ialah perubahan serentak terhadap manuskrip, operasi import yang terputus, perbezaan skema antara V23 dan VNext, polisi RLS yang tidak lengkap, serta kos persekitaran pembangunan. Mitigasi: snapshot, idempotency, optimistic locking, migration rehearsal, audit RLS dan approval gates.

**Keputusan P0:** spesifikasi ini ialah baseline reka bentuk. Keputusan pengguna yang dikemas kini menetapkan pelaksanaan database terus pada produksi utama, bukan branch pembangunan. Setiap perubahan memerlukan kebenaran tugasan yang jelas, baseline terkini, semakan risiko, migrasi berversi, ujian/preflight selamat, pengesahan selepas perubahan dan pelan pemulihan. Operasi destruktif atau transformasi data tetap memerlukan kelulusan eksplisit berasingan.
