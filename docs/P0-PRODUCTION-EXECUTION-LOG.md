# P0 — Production Execution Log
**Tarikh:** 7 Disember 2026  
**Sasaran:** Supabase production `penulisan` (`vzqofmpigybhabnvtyhp`)  
**Keputusan ketika P0:** Pengguna memilih untuk tidak mencipta Supabase Development Branch kerana kos; kerja P0 diteruskan pada produksi dengan perubahan additive sahaja. **Keputusan susulan pada 7 Disember 2026:** pengguna menetapkan bahawa branch pembangunan tidak akan digunakan dan perubahan VNext yang diluluskan akan terus disasarkan ke database produksi utama, dengan kawalan perubahan produksi yang diperketat.

## 1. Baseline semasa
Semakan terkini melalui Supabase:
- Status projek: ACTIVE_HEALTHY
- PostgreSQL: 17.12
- Jadual awam: 7, semuanya RLS enabled
- Anggaran baris: projects 15, documents 1,447, sections 307, trash_items 55, mcp_tokens 2, mcp_log 1,949, project_audit_records 0
- Migration history sebelum perubahan: 8 migrasi

Angka ini menggantikan kiraan audit awal yang telah berubah.

## 2. Audit integriti baca-sahaja
| Pemeriksaan | Bilangan |
|---|---:|
| Dokumen tanpa projek | 0 |
| Pemilik dokumen tidak sama dengan pemilik projek | 0 |
| Bahagian tanpa projek | 0 |
| Pemilik bahagian tidak sama dengan pemilik projek | 0 |
| Dokumen/section tidak sepadan dari segi projek atau pemilik | 0 |
| Kiraan words tidak sepadan dengan kandungan | 0 |
| Tajuk dokumen kosong | 0 |
| Kandungan dokumen kosong | 0 |
| Kumpulan kandungan dokumen pendua tepat dalam projek sama | 0 |
| Kumpulan nama section pendua dalam projek sama | 0 |

### Rekod tong sampah
39 rekod trash jenis document dan 16 jenis project merujuk kepada rekod aktif yang sudah tiada. Ini berkemungkinan selaras dengan reka bentuk tombstone/trash kerana jadual menyimpan payload sendiri; ia **bukan bukti kerosakan data**. Payload belum diaudit secara mendalam, jadi rekod ini tidak dipadam atau diubah.

## 3. Perubahan produksi yang telah dilaksanakan
Linter Supabase mengenal pasti dua foreign key dalam `project_audit_records` tanpa index penutup. Jadual ini ketika diperiksa mempunyai 0 baris. Satu migrasi additive telah berjaya digunakan:

`20261207092127 — p0_index_project_audit_record_foreign_keys`

Index baharu:
- `project_audit_records_project_id_idx` pada `project_audit_records(project_id)`
- `project_audit_records_user_id_idx` pada `project_audit_records(user_id)`

Pengesahan selepas migrasi:
- Kedua-dua index wujud.
- Migration history menunjukkan migrasi baharu.
- Amaran unindexed foreign keys telah hilang.
- Linter kini menandakan kedua-dua index sebagai unused kerana jadual audit masih kosong; ini maklumat penggunaan semasa, bukan kegagalan migrasi.
- Amaran Auth `Leaked Password Protection Disabled` masih wujud dan belum diubah.

## 4. Perkara yang belum dibuat
- Tiada data manuskrip dipadam, ditulis semula atau dipindahkan.
- Tiada perubahan pada jadual projects/documents/sections.
- Tiada perubahan pada MCP Edge Function.
- Tiada perubahan pada tetapan Auth.
- Tiada deployment frontend.
- Tiada snapshot/backup baru dijana melalui aplikasi; backup sedia ada pengguna tidak disahkan secara bebas dalam sesi ini.

## 5. Langkah seterusnya
1. Selesaikan audit payload tong sampah dan semak struktur restore V23.
2. Jalankan ujian negatif RLS terhadap hubungan pemilik projek/dokumen/section.
3. Semak strategi snapshot/manifest sebelum mencipta jadual baharu.
4. Teruskan perubahan produksi secara additive, satu migrasi pada satu masa, dengan pengesahan selepas setiap migrasi.


## 6. Ujian RLS negatif dan pemilik
Ujian dilakukan dalam transaksi read-only yang di-ROLLBACK selepas selesai.
- Identiti rawak yang bukan pemilik: 0 baris kelihatan pada projects, documents, sections dan project_audit_records.
- Identiti pemilik sebenar: 15 projek, 1,448 dokumen, 307 sections dan 0 project_audit_records kelihatan.
- Ini mengesahkan pengasingan SELECT asas bagi pemilik dan identiti bukan pemilik. Ujian INSERT/UPDATE/DELETE rentas pemilik belum dijalankan.

Kiraan dokumen berubah daripada 1,447 kepada 1,448 antara dua pemeriksaan. Angka perlu disahkan semula pada setiap audit; perubahan itu tidak dianggap sebagai kehilangan data.


## 7. Pengesahan struktur payload tong sampah
Semakan kod V23 mengesahkan format restore menggunakan `payload.document` bagi rekod document, dan `payload.project` bersama `payload.documents` bagi rekod project. Semakan produksi mengesahkan:
- 39/39 rekod document mempunyai objek `payload.document` dan kandungan dokumen.
- 16/16 rekod project mempunyai objek `payload.project` dan array `payload.documents`.
- Semua 55 rekod mempunyai medan wajib yang diperiksa (ID/projek/tajuk/kandungan untuk dokumen; ID/nama/array dokumen untuk projek).

Kesimpulan: rujukan aktif yang tiada adalah normal bagi rekod dalam tong sampah. Tiada item tong sampah diubah atau dipadam. Ujian pemulihan sebenar belum dijalankan kerana ia akan menulis data produksi.


## 8. Ujian RLS write — 7 Disember 2026
Semua ujian dijalankan di dalam transaksi dan diakhiri dengan ROLLBACK; tiada test row kekal.

**Identiti pemilik:** INSERT project, section dan document dibenarkan; UPDATE document dibenarkan (1 row); DELETE document, section dan project dibenarkan (1 row setiap satu).

**Identiti bukan pemilik:** UPDATE projek pemilik lain ditapis RLS (0 row); DELETE dokumen pemilik lain ditapis RLS (0 row); INSERT projek dengan user_id dipalsukan ditolak RLS (SQLSTATE 42501); INSERT dokumen ke projek pemilik lain ditolak trigger `documents_before_write()` (SQLSTATE P0001: project_id bukan milik pengguna ini).

Kesimpulan terhad kepada kes yang diuji pada projects, sections dan documents. Tiada policy atau trigger produksi diubah. Audit write bagi project_audit_records, trash_items, semua laluan section rentas pemilik dan MCP masih belum lengkap.

## 9. Reka bentuk Project Snapshot v1
Dokumen reka bentuk berasingan telah disimpan: `P0 — RLS Write Test & Project Snapshot Design`. Cadangan menggunakan dua jadual baharu `project_snapshots` (header/manifest/status) dan `project_snapshot_items` (payload setiap project/section/document bersama SHA-256). Snapshot menyimpan source UUID dan urutan, tidak bergantung pada FK ke rekod aktif, dan menggunakan manifest berversi serta checksum.

PostgreSQL `pgcrypto` 1.3 disahkan tersedia. Cadangan checksum menggunakan SHA-256 ke atas representasi JSONB yang dilabel `pg-jsonb-text-v1`. Capture perlu satu transaksi REPEATABLE READ, lengkapkan manifest dan semak checksum sebelum status completed. RLS perlu memisahkan akses header/item, item tidak boleh diubah selepas completed, dan restore ialah proses berasingan yang bermula dengan preview.

**Status:** reka bentuk sahaja. Tiada jadual snapshot, RPC, policy atau fungsi baharu dicipta dalam langkah ini.


## 10. Migrasi Project Snapshot v1 — 7 Disember 2026
Migrasi additive berjaya digunakan pada Supabase production:

`20261207094953 — create_project_snapshots_v1`

**Objek baharu:**
- `public.project_snapshots`: header, pemilik, rujukan projek sumber tanpa FK ke jadual projects, format/schema version, status, manifest, SHA-256, kiraan item dan cap masa.
- `public.project_snapshot_items`: payload JSONB per item untuk project/section/document, source UUID, parent UUID, ordinal dan SHA-256.
- 3 index tambahan untuk senarai snapshot mengikut pemilik/sumber dan capaian item.
- 6 polisi RLS: header SELECT/INSERT/UPDATE/DELETE milik sendiri; item SELECT/INSERT milik sendiri ketika parent masih building.
- Trigger `project_snapshots_guard_update` melindungi medan identiti dan menolak perubahan selepas status bukan building.
- FK komposit item ke (snapshot_id,user_id) dengan ON DELETE CASCADE; source_project_id sengaja tiada FK supaya snapshot kekal selepas projek asal dipadam.

**Pengesahan selepas migrasi:**
- Kedua-dua jadual wujud dan RLS enabled.
- Polisi RLS, constraints, indexes dan trigger disahkan melalui katalog PostgreSQL.
- Ujian transaksi owner berjaya INSERT header + item dan menukar header kepada completed.
- Bukan pemilik mendapat 0 rekod dan INSERT silang pemilik ditolak.
- UPDATE item dan header completed tidak berjaya melalui authenticated; trigger juga menolak UPDATE completed melalui service_role.
- Semua ujian menggunakan transaksi ROLLBACK; tiada rekod ujian kekal.
- Supabase issue scan selesai; amaran sedia ada `auth_leaked_password_protection` (Leaked Password Protection Disabled) masih dilaporkan dan tidak disentuh.

**Had skop / perkara belum dibuat:**
- Tiada capture RPC atau restore RPC dicipta.
- Belum ada snapshot sebenar diambil daripada mana-mana projek.
- Belum ada pengesahan checksum payload secara automatik di pangkalan data; v1 menyimpan digest yang dihantar oleh proses capture.
- Restore kekal di luar skop migrasi ini.
- Tiada jadual atau data sedia ada diubah/dipadam.


## 11. Capture Project Snapshot v1 RPC — 7 Disember 2026
Migrasi additive berjaya digunakan pada Supabase production:

`20261207100709 — create_capture_project_snapshot_v1_rpc`

**RPC baharu:** `public.capture_project_snapshot_v1(p_project_id uuid) returns jsonb`

**Aliran capture:**
1. Memerlukan `auth.uid()`; panggilan tanpa identiti disekat.
2. Sahkan projek wujud dan dimiliki pengguna yang sedang log masuk.
3. Dalam satu SELECT, tangkap row projek, semua seksyen dan semua dokumen. Satu arahan ini menggunakan satu MVCC statement snapshot; penulisan berikutnya menggunakan payload JSONB yang telah ditangkap, bukan membaca semula sumber.
4. Cipta header `building`, kemudian item project/section/document dengan source UUID, parent reference, ordinal dan payload JSONB.
5. Kira SHA-256 bagi setiap payload melalui `extensions.digest`, kemudian bina manifest berversi dengan counts, item descriptors, captured_at dan kontrak `pg-jsonb-text-v1`.
6. Kira checksum manifest, kemas kini header kepada `completed`, dan pulangkan snapshot_id, status, counts serta manifest_sha256.
7. Sebarang exception membatalkan keseluruhan panggilan/transaksi; tiada header separa atau item separa patut kekal.

**Keselamatan:**
- Function ialah `SECURITY INVOKER`, bukan SECURITY DEFINER.
- `search_path` dikunci kepada string kosong; objek dan fungsi extension dirujuk dengan schema penuh.
- EXECUTE ditarik balik daripada `PUBLIC` dan `anon`, hanya diberi kepada `authenticated`.
- RLS jadual snapshot kekal sebagai lapisan pemilikan; fungsi tidak menggunakan service_role atau bypass RLS.
- Supabase catalog mengesahkan `prosecdef=false`, authenticated boleh execute, anon/public tidak boleh.

**Ujian transaksi (semua di-ROLLBACK):**
- Owner berjaya capture projek ujian: 1 project, 25 sections, 25 documents, 51 items.
- Status pulangan: `completed`; snapshot_id, captured_at dan manifest_sha256 dijana.
- Pengesahan checksum payload dan manifest lulus; tiada mismatch.
- Counts dalam manifest sepadan dengan header.
- Non-owner tidak dapat capture projek pemilik lain (P0002) dan melihat 0 snapshot pemilik tersebut.
- Selepas semua ujian, kiraan produksi kekal 0 snapshot header dan 0 snapshot item; tiada snapshot sebenar pengguna dicipta.

**Panggilan client (selepas integrasi UI):**
`await supabase.rpc('capture_project_snapshot_v1', { p_project_id: projectId })`

**Had/nota integrasi V23:**
- RPC menangkap data yang sudah berada di database sahaja. Klien perlu flush/selesaikan sync queue sebelum memanggilnya; perubahan lokal yang belum disegerakkan tidak termasuk.
- Kolum database `position` dikekalkan. V23 juga mempunyai susunan custom `ORD` dalam localStorage; susunan lokal itu sendiri bukan data database dan tidak termasuk dalam snapshot.
- Capture RPC siap, tetapi belum dihubungkan kepada butang/UI V23 dan belum ada restore RPC.
- Fungsi menggunakan `extensions.digest` kerana pgcrypto `digest` dipasang dalam schema `extensions` pada projek ini.
- Amaran Auth sedia ada `auth_leaked_password_protection` kekal; migrasi ini tidak mengubah Auth.
