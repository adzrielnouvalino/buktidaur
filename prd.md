\# Product Requirements Document (PRD): BuktiDaur (Backend \& Database)



\## 1. Ringkasan Produk

\* \*\*Nama Produk:\*\* BuktiDaur

\* \*\*Event / Track:\*\* Sustainable Industry Hack 2026 — Track 3: Digital Circular Economy (STP UPN "Veteran" Jawa Timur)

\* \*\*Masalah:\*\* Pelaporan daur ulang plastik (EPR \& SIPSN) rentan terhadap manipulasi berat, klaim ganda (\*double counting\*), transaksi fiktif, dan kurangnya koneksi terverifikasi antara pemasok (TPS3R/pengepul) dan pembeli (pabrik daur ulang/brand).

\* \*\*Solusi:\*\* Lapisan verifikasi (\*verification layer\*) dan pencocokan rantai pasok limbah plastik berbasis \*chained hash\*, tanda tangan digital, graf neraca massa, Merkle Tree, dan deteksi anomali statistik.



\---



\## 2. Ruang Lingkup Kerja \& Handoff (Scope)

\* \*\*Fokus Utama (Local Only):\*\* Membangun \*\*Backend (Python FastAPI)\*\* dan \*\*Database (MySQL 8 / MySQL Workbench)\*\* hingga seluruh API (Auth + F1–F9 + Seeder) berjalan dan dapat diuji secara interaktif di lokal (`http://localhost:8000/docs`).

\* \*\*Di Luar Ruang Lingkup:\*\* Pembuatan desain UI/UX final dan halaman frontend Next.js dikerjakan oleh anggota tim lain berdasarkan kontrak API dari backend ini.

\* \*\*Aturan UI Sementara (Opsional):\*\* Jika dibutuhkan antarmuka sementara untuk pengujian lokal, \*\*wajib dipisahkan\*\* di folder tersendiri (`temp\\\\\\\_ui/`) agar dapat dihapus bersih saat \*handoff\* ke tim frontend tanpa memengaruhi kode backend.

\* \*\*Syarat Handoff ke Tim Frontend:\*\* CORS aktif untuk `http://localhost:3000` (dan `null`/localhost untuk `temp\\\\\\\_ui`), dokumentasi Swagger (`/docs`) rapi, dan tersedia akun demo hasil \*seeding\*.



\---



\## 3. Tech Stack \& Struktur Proyek

\* \*\*Backend:\*\* Python FastAPI (`backend/`)

\* \*\*Database:\*\* MySQL 8 lokal via MySQL Workbench (`database/schema.sql`), driver `pymysql` + `cryptography`

\* \*\*Core Libraries:\*\*

&#x20; \* `cryptography` (ECDSA P-256, SHA-256)

&#x20; \* `networkx` (Graf neraca massa \& deteksi siklus DFS)

&#x20; \* `numpy` (Deteksi anomali Median \& MAD)

&#x20; \* `pyjwt` \& `bcrypt` (Autentikasi JWT \& hashing password)

\* \*\*Target Deploy Nanti:\*\* Backend + MySQL di Railway, Frontend di Vercel.



\---



\## 4. Autentikasi (Sign Up, Login \& RBAC JWT)

Mendukung 5 peran (\*role\*): `TPS3R`, `PENGEPUL`, `DAUR\\\\\\\_ULANG`, `BRAND`, dan `REGULATOR`.

\* \*\*`POST /auth/register` (Sign Up):\*\* Mendaftarkan akun baru (`name`, `email`, `password`, `role`, `region`). Password di-hash menggunakan `bcrypt`, dan sistem otomatis men-generate pasangan kunci \*\*ECDSA P-256\*\* (`public\\\\\\\_key\\\\\\\_pem` disimpan ke tabel `parties`).

\* \*\*`POST /auth/login` (Login):\*\* Memverifikasi `email` \& `password`, mengembalikan JWT `access\\\\\\\_token` berisi `party\\\\\\\_id`, `name`, dan `role`.

\* \*\*`GET /auth/me`:\*\* Mengembalikan profil user yang sedang login berdasarkan header `Authorization: Bearer <token>`.

\* \*\*Proteksi Endpoint:\*\* Endpoint transaksi, audit, matching, dan dashboard dilindungi verifikasi JWT dan pengecekan `role`.



\---



\## 5. Spesifikasi Fitur Inti (F1–F9)



| Kode | Nama Fitur | Spesifikasi Teknis |

| :--- | :--- | :--- |

| \*\*F1\*\* | \*\*Ledger Anti-Ubah\*\* | Setiap event di `ledger\\\\\\\_events` menyimpan `prev\\\\\\\_hash` dan `event\\\\\\\_hash` (SHA-256). Dilindungi trigger MySQL (`BEFORE UPDATE` \& `BEFORE DELETE`) agar bersifat \*append-only\*. |

| \*\*F2\*\* | \*\*Tanda Tangan Digital\*\* | Setiap transaksi ditandatangani dengan kunci privat \*\*ECDSA P-256\*\* dan diverifikasi menggunakan `public\\\\\\\_key\\\\\\\_pem` milik aktor di tabel `parties`. |

| \*\*F3\*\* | \*\*Rekonsiliasi Selisih Berat\*\* | Membandingkan `weight\\\\\\\_out\\\\\\\_kg` pengirim dengan `weight\\\\\\\_in\\\\\\\_kg` penerima. Jika selisih melebihi toleransi, otomatis membuat \*alert\* `F3\\\\\\\_WEIGHT`. |

| \*\*F4\*\* | \*\*Graf Neraca Massa\*\* | Menggunakan \*\*NetworkX\*\* untuk memetakan aliran massa per aktor/batch dan memastikan total \*output\* tidak melebihi total \*input\* (`F4\\\\\\\_MASS\\\\\\\_BALANCE`). |

| \*\*F5\*\* | \*\*Deteksi Putaran Fiktif\*\* | Menggunakan algoritma \*\*DFS (Depth-First Search)\*\* pada graf transaksi untuk mendeteksi siklus tertutup seperti `A → B → C → A` (`F5\\\\\\\_CYCLE`). |

| \*\*F6\*\* | \*\*Verifikasi Parsial (Merkle Tree)\*\* | Membangun Merkle Tree dari kumpulan `event\\\\\\\_hash` dan menghasilkan \*Merkle Root\* serta \*Merkle Proof\* untuk audit selektif tanpa membuka seluruh data. |

| \*\*F7\*\* | \*\*Deteksi Anomali Statistik\*\* | Menggunakan \*\*NumPy (Median \& MAD / Median Absolute Deviation)\*\* untuk mendeteksi lonjakan berat atau frekuensi transaksi yang tidak wajar (`F7\\\\\\\_MAD`). |

| \*\*F8\*\* | \*\*Simulator Demo Penipuan (S1–S9)\*\* | Endpoint khusus untuk memicu 9 skenario kecurangan (manipulasi hash, tanda tangan palsu, susut berat ekstrem, putaran fiktif, dll.) secara \*real-time\* untuk demo. |

| \*\*F9\*\* | \*\*Verified Supplier–Buyer Matching\*\* | Endpoint `GET /matching/offers` (filter opsional: `plastic\\\\\\\_type`, `region`, `min\\\\\\\_weight\\\\\\\_kg`) yang mencocokkan \*batch\* tersedia dari `TPS3R`/`PENGEPUL` untuk `DAUR\\\\\\\_ULANG`/`BRAND`, hanya menampilkan \*batch\* yang \*\*terverifikasi bersih\*\* (tanpa \*alert\* fraud aktif). Tanpa tabel baru. |



\---



\## 6. Arsitektur Database (MySQL 8)

Didefinisikan di `database/schema.sql`:

1\. \*\*`parties`\*\*: Profil aktor \& kredensial (`id`, `name`, `role`, `region`, `email`, `password\\\\\\\_hash`, `public\\\\\\\_key\\\\\\\_pem`, `created\\\\\\\_at`).

2\. \*\*`batches`\*\*: Identitas batch plastik (`id`, `code`, `plastic\\\\\\\_type`, `origin\\\\\\\_party\\\\\\\_id`, `initial\\\\\\\_weight\\\\\\\_kg`, `created\\\\\\\_at`).

3\. \*\*`ledger\\\\\\\_events`\*\*: Tabel \*append-only\* (`seq`, `id`, `batch\\\\\\\_id`, `event\\\\\\\_type`, `from\\\\\\\_party\\\\\\\_id`, `to\\\\\\\_party\\\\\\\_id`, `weight\\\\\\\_in\\\\\\\_kg`, `weight\\\\\\\_out\\\\\\\_kg`, `payload\\\\\\\_json`, `signature\\\\\\\_b64`, `prev\\\\\\\_hash`, `event\\\\\\\_hash`, `created\\\\\\\_at`) + trigger anti-`UPDATE` \& anti-`DELETE`.

4\. \*\*`alerts`\*\*: Temuan anomali \& fraud (`id`, `batch\\\\\\\_id`, `event\\\\\\\_id`, `rule\\\\\\\_code`, `severity`, `description`, `details\\\\\\\_json`, `created\\\\\\\_at`).

5\. \*\*`regional\\\\\\\_baselines` \*(Opsional)\*\*\*: Data agregat resmi dari Satu Data Indonesia sebagai referensi kapasitas wilayah.



\---



\## 7. Strategi Data (Hybrid) \& Kesesuaian Luaran Track 3

\* \*\*Dashboard:\*\* Backend menyediakan seluruh endpoint data dashboard (ringkasan ledger, graf, \*alerts\*, dan matching) untuk ditampilkan tim frontend.

\* \*\*Dataset:\*\* Menggabungkan data agregat resmi dari \*\*Satu Data Indonesia (`data.go.id`)\*\* sebagai \*baseline\* wilayah dengan dataset transaksi \& \*fraud\* hasil `backend/seed\\\\\\\_dataset.py` (termasuk akun demo `tps3r@buktidaur.id`, `regulator@buktidaur.id`, dll. dengan password `password123`).

\* \*\*Sistem Pengujian:\*\* Endpoint simulator S1–S9 (F8) dan validasi otomatis F1–F7 dapat langsung diuji melalui Swagger UI (`/docs`).

\* \*\*Rencana Integrasi:\*\* Arsitektur REST API + JWT siap diintegrasikan dengan SIPSN, Pemda, dan sistem unit pengelola sampah.

