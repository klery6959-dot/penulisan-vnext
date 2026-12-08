# P0 — V23 & Supabase Baseline Audit
**Tarikh:** 7 Disember 2026  
**Status:** Initial static/read-only audit  
**Git branch:** `vnext/p0-preparation-safety`  
**Supabase project:** `penulisan` (`vzqofmpigybhabnvtyhp`)

## 1. Ringkasan

Arkib V23 berjaya dibaca. Pemeriksaan kod statik awal dan audit read-only terhadap skema, migration history, RLS, trigger, fungsi dan Edge Function MCP telah dibuat. Tiada kod V23 diubah, tiada migrasi database dijalankan dan tiada deployment dibuat.

## 2. Bukti sumber V23

Arkib: `story-projek-netlify-v23-klon.zip`  
SHA-256: `696220ae8b3fd4c0dd7229346f6fd7479291806815f239723deb24e91df2094b`

| Fail | Saiz |
|---|---:|
| index.html | 75,912 bytes |
| fx.js | 8,774 bytes |
| sw.js | 2,434 bytes |
| manifest.json | 715 bytes |
| icons/icon-maskable-512.png | 8,921 bytes |
| icons/icon-192.png | 6,322 bytes |
| icons/icon-512.png | 19,520 bytes |

## 3. Peta fungsi V23

Kod utama berada dalam `index.html` dan menggunakan Supabase JS v2.45.4 melalui CDN. Peta fungsi yang dikenal pasti termasuk:
- Manuskrip/UI: `route`, `renderList`, `renderTabs`, `save`, `sync`, `load`, `moveItem`.
- Penyegerakan/cache: `persistNow`, `persist`, `loadCacheAsync`, `mark`, `markDel`, `flush`, `pull`, `conflict`, `cfFix`.
- Import/export: `importFiles`, `exportDoc`, `exportProject`, `exportAll`, `docFiles`, `unzip`, `zipBlob`.
- Auth: `boot`, `enter`, `logout`.
- MCP bridge: `tkCreate`, `mcpKey`, `bridgeCall`, `bridgeManual`, `bridgeRun`.
- Lain-lain: carian, tong sampah, bahagian, tema, backup/restore tempatan, IndexedDB dan service worker.

V23 menggunakan IndexedDB untuk cache `mdp5:<user>` dengan fallback localStorage. Perubahan dimasukkan ke queue dan dihantar melalui `flush()`. Pull berkala berjalan setiap 20 saat. Untuk dokumen sedia ada, update menggunakan `version` sebagai optimistic-lock guard; konflik ditunjukkan dengan pilihan versi sendiri, versi pelayan atau simpan kedua-duanya.

## 4. Penemuan Supabase produksi — read-only

Project: `penulisan`, status `ACTIVE_HEALTHY`, PostgreSQL 17.12, region `ap-southeast-1`.

| Jadual | Baris yang dilaporkan |
|---|---:|
| projects | 14 |
| documents | 1,445 |
| sections | 306 |
| trash_items | 55 |
| mcp_tokens | 2 |
| mcp_log | 1,943 |
| project_audit_records | 0 |

Semua tujuh jadual awam ini mempunyai RLS aktif. Migration history mengandungi lapan migrasi, bermula `init_penulisan` dan berakhir `create_project_audit_records`.

RLS utama mengehadkan jadual kepada `auth.uid() = user_id`. `project_audit_records` juga mengesahkan pemilikan projek melalui EXISTS. Polisi UPDATE yang diperiksa mempunyai USING dan WITH CHECK. Fungsi trigger yang ditemui ialah `count_words`, `documents_before_write`, `mcp_tokens_before_insert`, `projects_before_write` dan `sections_before_write`; kesemuanya dilaporkan bukan SECURITY DEFINER.

## 5. Penemuan MCP

Edge Function `mcp` aktif pada version 6 dengan `verify_jwt=false`. Ia menggunakan service-role key di sisi server dan pengesahan token tersuai melalui SHA-256 hash pada `mcp_tokens`. Ia mendedahkan 30 tools termasuk operasi projek, dokumen, bahagian, import, eksport, clone, trash dan restore.

### Isu keselamatan yang perlu ditangani dalam VNext

**MCP API key dihantar melalui query string.** Kod V23 memanggil `/functions/v1/mcp?key=<token>` dalam `bridgeCall` dan `bridgeManual`. Edge Function menerima key daripada query parameter, selain header. Token dalam URL berisiko direkod dalam log URL, sejarah diagnostik atau sistem perantaraan. Reka bentuk VNext patut menghantar token melalui `Authorization: Bearer <token>` atau `x-api-key` sahaja, dan menghapuskan query-string token selepas tempoh keserasian.

**RLS ownership gap yang perlu diuji.** `documents` dan `sections` mempunyai polisi own-row berdasarkan `user_id`, sementara foreign key yang diperiksa menghubungkan `project_id` kepada `projects.id` sahaja. Audit statik belum membuktikan bahawa pemilik dokumen/section mesti sama dengan pemilik projek. Tambah ujian negatif RLS dan pertimbangkan composite ownership constraint/trigger atau polisi parent-ownership sebelum VNext cutover.

**CORS wildcard.** MCP Edge Function menetapkan `Access-Control-Allow-Origin: *`. Ini bukan bukti akses tanpa token kerana token custom masih diperiksa, tetapi VNext patut menilai origin allowlist untuk mengurangkan permukaan serangan browser.

## 6. Amaran Supabase

Security advisor melaporkan satu amaran: **Leaked Password Protection Disabled**. Ini ialah tetapan Auth, bukan migrasi jadual. Ia perlu dinilai dan diaktifkan melalui tetapan Auth yang sesuai selepas semakan impak dan ujian log masuk.

## 7. Keputusan P0 dan keputusan susulan

1. Spesifikasi teknikal disimpan dalam projek Penulisan dan folder `docs/` pada branch VNext.
2. Branch GitHub `vnext/p0-preparation-safety` diwujudkan daripada `main`.
3. Pada tarikh audit, tiada Supabase Development Branch wujud.
4. Kos branch pembangunan yang dipetik ketika audit ialah **USD 0.01344 sejam** (anggaran sekitar USD 9.81 bagi 30 hari jika berjalan berterusan). Ini ialah rekod sejarah, bukan kos yang perlu diluluskan.
5. **Keputusan pengguna pada 7 Disember 2026:** Supabase Development Branch tidak akan digunakan. Perubahan VNext yang diluluskan akan dibuat terus pada database produksi utama melalui protokol kawalan perubahan produksi. Dokumen lama yang mewajibkan branch pembangunan dianggap digantikan oleh keputusan ini.
6. Tiada kod V23, database produksi, Edge Function produksi atau deployment produksi diubah dalam audit awal ini.

## 8. Langkah seterusnya

- Ikuti protokol perubahan terus ke produksi: baseline terkini, semakan migrasi, preflight, satu perubahan pada satu masa, pengesahan selepas perubahan, dan rollback/forward-recovery.
- Lengkapkan semakan mendalam terhadap semua fungsi MCP dan kontrak data.
- Wujudkan baseline tests untuk import/export, autosave, conflict handling, restore dan RLS ownership.
- Pindahkan pembangunan dan migrasi ke persekitaran ujian berasingan sebelum sebarang cutover.
