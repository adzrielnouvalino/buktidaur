# PRD Frontend: BuktiDaur (React + Vite — Aligned with FastAPI Backend)

## 1. Tujuan & Konteks Eksekusi
Membangun aplikasi web *front-end* **React (Vite + TypeScript)** di dalam folder `/frontend` (sejajar dengan `/backend` dan `/database`). Aplikasi berjalan di `http://localhost:3000` dan terhubung langsung ke REST API FastAPI di `http://localhost:8000`.
* **Bahasa UI:** 100% Bahasa Indonesia.
* **Responsivitas:** Desktop-first untuk Regulator/Brand, tetap nyaman di HP untuk petugas TPS3R/Pengepul.
* **Label Data:** Menampilkan badge **Data Simulasi & Baseline Satu Data Indonesia** secara jelas.

## 2. Tech Stack & Konfigurasi
* **Framework:** React 18+ dengan **Vite** & TypeScript
* **Routing:** `react-router-dom` (v6+)
* **Styling:** Tailwind CSS
* **Visualisasi:** `recharts` (grafik ringkasan & tren) + `@xyflow/react` atau `reactflow` (graf neraca massa & deteksi siklus F4/F5)
* **Ikon:** `lucide-react`
* **HTTP Client:** `axios` atau `fetch` wrapper dengan header otomatis `Authorization: Bearer <access_token>`
* **Konfigurasi Port (`vite.config.ts`):** Wajib set `server: { port: 3000 }` agar cocok dengan konfigurasi CORS backend (`http://localhost:3000`).
* **Environment (`.env`):** `VITE_API_URL=http://localhost:8000`

## 3. Design System & Pola UI
Mengikuti referensi desain dashboard yang dilampirkan:
* **Palet Warna:**
  * Background utama: Putih bersih (`#FFFFFF`) & abu-abu terang (`#F8FAFC`).
  * Warna primer (Aksen, Sidebar aktif, Tombol utama, Header kartu highlight): **Hijau Tua / Forest Green** (`#14532D` / `#166534`).
  * Warna status: Hijau (Terverifikasi/Bersih), Kuning/Oranye (Peringatan), Merah (Alert/Fraud).
* **Layout:** Persistent **Sidebar di kiri** dengan menu dinamis sesuai `role` yang sedang login.
* **Komponen Reusable:** `SidebarLayout`, `KpiCard`, `StatusBadge`, `DataTable`, dan `ConfirmModal` (dengan *backdrop* gelap untuk aksi transaksi, verifikasi, & demo).

## 4. Autentikasi & Hak Akses (5 Role RBAC)
Terhubung ke `POST /auth/register`, `POST /auth/login`, dan `GET /auth/me`:
* **Halaman Login & Register (`/login`, `/register`):**
  * Form Login (`email`, `password`) dan Sign Up (`name`, `email`, `password`, `role`, `region`).
  * **Quick Demo Login (Khusus Demo Juri):** Tombol sekali klik untuk login akun hasil *seeding* (`tps3r@buktidaur.id`, `regulator@buktidaur.id`, dll. dengan password `password123`).
* **Pemetaan Menu per Role:**
  * **`TPS3R` (Pemasok Hulu):** Dashboard, Buat Batch & Catat Pengiriman (F2), Riwayat Transaksi.
  * **`PENGEPUL` (Perantara):** Dashboard, Konfirmasi Terima & Kirim Lanjutan (F2/F3), Riwayat Transaksi.
  * **`DAUR_ULANG` & `BRAND` (Pembeli):** Dashboard, **Verified Supplier–Buyer Matching (F9)**, Konfirmasi Terima (F3), Audit Batch.
  * **`REGULATOR` (Auditor / DLH / PRO):** Dashboard Penuh, Graf Neraca Massa & Siklus (F4/F5), Audit Ledger & Merkle Tree (F1/F6), Daftar Alerts (F7), **Simulator Penipuan S1–S9 (F8)**.

## 5. Spesifikasi Halaman & Pemetaan Fitur (F1–F9)

### A. Dashboard Utama (`/`)
* **KPI Cards:** Total Batch, Total Berat (kg), Persentase Terverifikasi, Jumlah Alert Aktif, dan Status Integritas Ledger.
* **Grafik Ringkas (Recharts):** Distribusi volume per `plastic_type` dan perbandingan dengan `regional_baselines` (jika tersedia).
* **Recent Alerts:** Tabel ringkas temuan terbaru dari tabel `alerts` (`rule_code`, `severity`, `description`).

### B. Transaksi & Batch (`/transfers`) — *F2 & F3*
* **Buat Batch & Pengiriman:** Form pilih `plastic_type`, `to_party_id`, `weight_out_kg`, dan detail payload.
* **Konfirmasi Penerimaan:** Daftar kiriman masuk untuk input `weight_in_kg`. Menampilkan status rekonsiliasi berat dan peringatan otomatis jika memicu alert `F3_WEIGHT`.
* **Tanda Tangan Digital (F2):** Menampilkan status validasi `signature_b64` (ECDSA P-256) pada setiap `ledger_events`. *(Cek kontrak endpoint `/backend` apakah penandatanganan dilakukan di server atau client).*

### C. Graf Neraca Massa & Putaran Fiktif (`/graph`) — *F4 & F5*
* Visualisasi interaktif menggunakan **React Flow** untuk aliran antar `parties` (TPS3R → Pengepul → Daur Ulang/Brand).
* **Highlight F4 (`F4_MASS_BALANCE`):** Node yang total *output*-nya melebihi *input* disorot merah beserta detail selisih beratnya.
* **Highlight F5 (`F5_CYCLE`):** Siklus tertutup (`A → B → C → A`) disorot dengan garis animasi merah beserta panel daftar pihak dan volume yang berputar.

### D. Audit Ledger & Merkle Tree (`/audit`) — *F1 & F6*
* **Tab 1 — Ledger Anti-Ubah (F1):** Tabel `ledger_events` (`seq`, `batch_id`, `event_type`, `prev_hash`, `event_hash`, `created_at`) + tombol **"Verifikasi Rantai Hash"** yang menyorot baris pertama jika ada manipulasi.
* **Tab 2 — Verifikasi Parsial Merkle (F6):** Menampilkan *Merkle Root* periode aktif + form input `batch_id`/`event_id` untuk meminta *Merkle Proof* dan menampilkan hasil visual **Valid** atau **Ditolak**.

### E. Daftar Anomali & Alerts (`/alerts`) — *F3, F4, F5, F7*
* Tabel lengkap dari `alerts` dengan filter berdasarkan `rule_code` (`F3_WEIGHT`, `F4_MASS_BALANCE`, `F5_CYCLE`, `F7_MAD`) dan `severity`.
* Modal detail untuk melihat isi `details_json` (termasuk skor Median & MAD untuk `F7_MAD`).

### F. Verified Supplier–Buyer Matching (`/matching`) — *F9*
* Halaman katalog penawaran khusus untuk `DAUR_ULANG` dan `BRAND` (juga dapat dilihat `REGULATOR`).
* Memanggil `GET /matching/offers` dengan filter: `plastic_type`, `region`, dan `min_weight_kg`.
* Hanya menampilkan batch yang **Terverifikasi Bersih** (badge hijau: *Bebas Alert Fraud*) beserta detail asal `TPS3R`/`PENGEPUL`.

### G. Simulator Penipuan Demo Juri (`/simulator`) — *F8*
* Grid 9 kartu interaktif untuk memicu skenario **S1 sampai S9** secara *real-time* ke endpoint simulator backend.
* Setiap tombol menampilkan log respons langsung: status serangan (**Tertangkap / Ditolak**), `rule_code` penangkap, dan detail bukti.

## 6. Struktur Folder Target (`/frontend`)
```text
frontend/
├── src/
│   ├── pages/
│   │   ├── LoginPage.tsx       # Login, Register & Quick Demo Login
│   │   ├── DashboardPage.tsx   # Dashboard Utama
│   │   ├── TransfersPage.tsx   # Batch, Pengiriman & Konfirmasi (F2, F3)
│   │   ├── GraphPage.tsx       # Graf Neraca Massa & Siklus (F4, F5)
│   │   ├── AuditPage.tsx       # Ledger & Merkle Proof (F1, F6)
│   │   ├── AlertsPage.tsx      # Daftar Alerts & Anomali MAD (F7)
│   │   ├── MatchingPage.tsx    # Verified Supplier–Buyer Matching (F9)
│   │   └── SimulatorPage.tsx   # Simulator Penipuan S1–S9 (F8)
│   ├── components/
│   │   ├── ui/                 # Button, Card, Badge, Modal, Table
│   │   ├── layout/             # SidebarLayout, Topbar, ProtectedRoute
│   │   └── graph/              # React Flow custom nodes & edges
│   ├── context/
│   │   └── AuthContext.tsx     # State JWT, user (/auth/me), & RBAC helper
│   ├── lib/
│   │   └── api.ts              # Typed API client (import.meta.env.VITE_API_URL)
│   ├── types/                  # TypeScript interfaces sesuai schema backend
│   ├── App.tsx                 # React Router setup & ProtectedRoute
│   └── main.tsx
├── .env                        # VITE_API_URL=http://localhost:8000
├── vite.config.ts              # server: { port: 3000 }
└── package.json