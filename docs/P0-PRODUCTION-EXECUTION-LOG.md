# P0 — Production Execution Log
**Tarikh:** 7 Disember 2026  
**Sasaran:** Supabase production `penulisan` (`vzqofmpigybhabnvtyhp`)  
**Keputusan:** Pengguna memilih untuk tidak mencipta Supabase Development Branch kerana kos; kerja P0 diteruskan pada produksi dengan perubahan additive sahaja.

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
