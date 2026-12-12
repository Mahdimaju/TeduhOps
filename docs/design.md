# Design Document: TeduhOps

**Nama Produk:** TeduhOps (Sistem Operasional & Retensi Terpadu Kopi Teduh)  
**Referensi:** `prd.md` (Versi 1.0 — MVP 60 Hari)  
**Platform:** Progressive Web App (PWA) — Next.js (App Router) + Supabase  

---

## 1. Arsitektur Sistem (*High-Level Architecture*)

TeduhOps menggunakan arsitektur **Serverless Full-Stack Monolith** untuk meminimalkan biaya infrastruktur dan mempercepat waktu pengembangan dalam batas 60 hari.

```text
[ Perangkat Pengguna ]
 ├── Tablet Bar (Barista) ────────┐
 ├── Mobile (Kepala Shift) ───────┤── HTTPS / WSS ──▶ [ Vercel: Next.js App Router (PWA) ]
 ├── Desktop/Mobile (Pemilik) ────┤                          │
 └── Mobile Browser (Pelanggan) ──┘                          ├── Server Actions & Route Handlers
                                                             │
                                                             ▼
                                                  [ Supabase Cloud ]
                                                   ├── PostgreSQL (Data Utama & RLS)
                                                   ├── Supabase Auth (Role & Session)
                                                   └── Supabase Realtime (WebSocket Antrean Bar & Alert)
```

### Prinsip Arsitektur Utama
1. **Single Codebase, Multi-Role UI:** Satu aplikasi Next.js melayani 4 peran berbeda berdasarkan *route group*:
   * `/bar/*` — Antarmuka Tablet Bar (Barista)
   * `/shift/*` — Antarmuka Mobile (Kepala Shift)
   * `/owner/*` — Dasbor Analitik (Pemilik)
   * `/q/[token]` — Halaman QR Loyalty & Rating (Pelanggan, tanpa login)
2. **Realtime Event-Driven:** Perubahan status pesanan pada tabel `bar_orders` dan masuknya ulasan negatif ($\le 3$ bintang) pada `customer_feedbacks` langsung disiarkan via *Supabase Realtime* tanpa perlu *polling* berat.
3. **Offline-First untuk SOP:** *Service Worker* (PWA) menyimpan *cache* data `recipes` secara lokal di IndexedDB/Cache Storage agar barista tetap dapat melihat takaran resep meski Wi-Fi cabang sedang terputus.

---

## 2. Desain Antarmuka & Pengalaman Pengguna (UI/UX)

### 2.1. Identitas Visual & Aksesibilitas
Karena digunakan di lingkungan bar kopi yang sibuk, pencahayaan bervariasi, dan sering diakses dengan tangan yang sedikit basah, antarmuka mengutamakan **kontras tinggi, tipografi angka yang tegas, dan target sentuh besar**.

* **Palet Warna (Fungsional & Hangat):**
  * **Permukaan Utama (*Background*):** `#F7F4EF` (Oat) & `#FFFFFF` (Kertas/Kartu)
  * **Teks Utama:** `#1F1A17` (Espresso) & `#5C524B` (Walnut)
  * **Aksen Utama:** `#7C3F1C` (Terracotta)
  * **Status SLA & Indikator:**
    * Aman / Hijau (0–3 menit): `#1E6B45` (latar `#E8F3EC`)
    * Peringatan / Kuning (> 3–5 menit): `#9A5B0A` (latar `#FDF3E3`)
    * Kritis / Merah (> 5 menit / Stok Menipis): `#A62C2B` (latar `#FBEAEA`)
* **Tipografi:**
  * *UI & Heading:* **Plus Jakarta Sans** (keterbacaan tinggi pada layar kecil dan sedang).
  * *Angka, Timer, Gramasi, Rupiah:* **IBM Plex Mono** dengan `font-variant-numeric: tabular-nums` agar angka timer tidak bergeser saat berubah tiap detik.
* **Standar Interaksi:**
  * Ukuran tombol aksi utama minimal `44x44px` (di layar tablet bar diperbesar menjadi `56px` tinggi tombol).
  * Maksimal 3 ketukan untuk menyelesaikan pencatatan *waste* atau kalibrasi.

### 2.2. Tata Letak Layar per Peran

#### A. Layar Barista (`/bar` — Orientasi Landscape Tablet)
* **Top Bar:** Nama cabang, status koneksi (*Online/Offline Cache*), tombol cepat buka **Kartu Resep**, dan indikator status kalibrasi shift hari ini (Hijau = Sudah, Merah = Belum).
* **Main Area (Web Bar Display System):** Grid kartu pesanan 3–4 kolom berurutan dari kiri ke kanan (FIFO). Setiap kartu menampilkan:
  * Nomor pesanan & nama pelanggan
  * Daftar menu + modifikasi (mis. *less sugar*, *oat milk*)
  * Timer berjalan otomatis dengan bingkai warna SLA (Hijau $\rightarrow$ Kuning $\rightarrow$ Merah)
  * Satu tombol besar di bawah kartu: `Mulai Racik` $\rightarrow$ `Selesai`
* **Drawer Resep & Kalibrasi:** Panel geser cepat (*slide-over*) agar barista dapat mengecek gramasi resep tanpa meninggalkan layar antrean.

#### B. Layar Kepala Shift (`/shift` — Orientasi Portrait Mobile)
* **Bottom Navigation (4 Tab):** `Ringkasan`, `Stok & PO`, `Waste`, `Komplain`.
* **Kartu Aksi Cepat:**
  * *Alert* ulasan $\le 3$ bintang muncul di bagian paling atas dengan tombol `Tandai Ditangani`.
  * Form input *stock opname* harian menggunakan tombol `+` / `-` atau input angka langsung dengan indikator otomatis jika angka $\le$ *par-level*.

#### C. Dasbor Pemilik (`/owner` — Desktop & Mobile)
* **Komparasi 3 Cabang:** 3 kartu sejajar (Cabang Utama, Cabang 2, Cabang 3) menampilkan 4 metrik inti: Waktu Tunggu Rata-Rata, % *Waste*, Kepatuhan Kalibrasi, dan *Repeat Order*.
* **Antrean Persetujuan (1-Klik):** Daftar draf PO yang melebihi plafon cabang dengan tombol `Setujui` / `Tolak`.
* **Grafik Tren 8 Minggu:** Grafik garis sederhana untuk memantau progres target 60 hari.

#### D. Halaman Pelanggan (`/q/[token]` — Mobile Web)
* **Desain Ultra-Ringkas (1 Layar):**
  1. Tampilan kartu stempel digital (5 lingkaran stempel).
  2. Input nomor WhatsApp (tersimpan di `localStorage` untuk kunjungan berikutnya).
  3. Pertanyaan rating 1–5 bintang untuk **Rasa** dan **Kecepatan** + kolom komentar opsional.
  4. Tombol `Klaim Stempel` $\rightarrow$ menampilkan konfirmasi instan.

---

## 3. Desain Skema Database (PostgreSQL / Supabase)

Skema dirancang relasional dengan isolasi data per cabang menggunakan *Row Level Security* (RLS).

```sql
-- 1. Cabang
CREATE TABLE branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  address TEXT,
  po_approval_limit NUMERIC(12,2) DEFAULT 1000000, -- Plafon PO tanpa persetujuan owner
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Pengguna (Terhubung dengan auth.users Supabase)
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES branches(id), -- NULL untuk Owner (akses semua cabang)
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'shift_lead', 'barista')),
  pin_hash TEXT, -- Opsional untuk perpindahan cepat antar barista di tablet
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Master Resep & SOP
CREATE TABLE recipes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  menu_name TEXT NOT NULL,
  category TEXT NOT NULL, -- Espresso Based, Manual Brew, Non-Coffee
  ingredients_json JSONB NOT NULL, -- [{"item": "Espresso", "qty": "36g"}, {"item": "Susu", "qty": "150ml"}]
  steps_text TEXT NOT NULL,
  image_url TEXT,
  version INT DEFAULT 1,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Log Kalibrasi Awal Shift
CREATE TABLE calibration_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id),
  barista_id UUID NOT NULL REFERENCES profiles(id),
  shift_name TEXT NOT NULL CHECK (shift_name IN ('pagi', 'siang', 'malam')),
  dose_g NUMERIC(5,2) NOT NULL,
  yield_g NUMERIC(5,2) NOT NULL,
  time_sec INT NOT NULL,
  taste_notes TEXT,
  is_passed BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Antrean Pesanan Bar (Realtime Enabled)
CREATE TABLE bar_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id),
  order_code TEXT NOT NULL,
  customer_name TEXT,
  items_json JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'brewing', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

-- 6. Inventaris & Par-Level
CREATE TABLE inventory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id),
  item_name TEXT NOT NULL,
  unit TEXT NOT NULL, -- gram, ml, pcs
  current_stock NUMERIC(10,2) NOT NULL DEFAULT 0,
  par_level NUMERIC(10,2) NOT NULL,
  unit_cost NUMERIC(12,2) DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. Permintaan Pembelian (PO)
CREATE TABLE purchase_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id),
  requested_by UUID NOT NULL REFERENCES profiles(id),
  items_json JSONB NOT NULL,
  total_estimated_cost NUMERIC(12,2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_owner' CHECK (status IN ('auto_approved', 'pending_owner', 'approved', 'rejected', 'received')),
  approved_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. Log Susut Bahan Baku (Waste)
CREATE TABLE waste_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id),
  item_id UUID NOT NULL REFERENCES inventory_items(id),
  quantity NUMERIC(10,2) NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('salah_racik', 'basi_kadaluarsa', 'tumpah', 'kalibrasi', 'lainnya')),
  notes TEXT,
  reported_by UUID NOT NULL REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 9. Pelanggan Loyalitas & Token QR
CREATE TABLE loyalty_customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_number TEXT UNIQUE NOT NULL,
  stamps_count INT NOT NULL DEFAULT 0,
  total_redeemed INT NOT NULL DEFAULT 0,
  last_visit_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE qr_tokens (
  token UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id),
  is_used BOOLEAN DEFAULT FALSE,
  used_by UUID REFERENCES loyalty_customers(id),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 10. Umpan Balik Pelanggan (Realtime Enabled untuk Alert)
CREATE TABLE customer_feedbacks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id),
  customer_id UUID REFERENCES loyalty_customers(id),
  taste_rating INT NOT NULL CHECK (taste_rating BETWEEN 1 AND 5),
  speed_rating INT NOT NULL CHECK (speed_rating BETWEEN 1 AND 5),
  comment TEXT,
  is_resolved BOOLEAN DEFAULT FALSE,
  resolved_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

---

## 4. Kontrak API & Jalur Realtime

Sebagian besar mutasi data menggunakan **Next.js Server Actions** untuk keamanan tipe (*end-to-end TypeScript*), sementara integrasi eksternal dan QR menggunakan **Route Handlers** (`/api/*`).

| Endpoint / Action | Metode | Peran | Fungsi Utama |
| :--- | :--- | :--- | :--- |
| `createCalibrationLog()` | Server Action | Barista | Menyimpan log kalibrasi awal shift dan memperbarui status kesiapan bar. |
| `updateOrderStatus(id, status)` | Server Action | Barista | Mengubah status pesanan (`queued` $\rightarrow$ `brewing` $\rightarrow$ `completed`) serta mencatat stempel waktu untuk kalkulasi SLA. |
| `submitDailyStock(branchId, items)` | Server Action | Kepala Shift | Memperbarui stok akhir hari; otomatis membuat draf `purchase_orders` jika `current_stock <= par_level`. |
| `approvePurchaseOrder(poId)` | Server Action | Pemilik | Persetujuan 1-klik untuk PO di atas plafon cabang. |
| `POST /api/qr/generate` | REST | Barista / Kasir | Menghasilkan `token` QR sekali pakai (berlaku 15 menit) untuk struk/layar. |
| `POST /api/qr/claim` | REST | Pelanggan (Publik) | Memvalidasi token (atomik agar tidak bisa diklaim 2x), menambah stempel, dan menyimpan rating. |
| `GET /api/owner/summary` | REST | Pemilik | Mengambil agregasi KPI 3 cabang (waktu tunggu, % *waste*, kepatuhan kalibrasi, *repeat order*). |

### Langganan Realtime (*Supabase Channels*)
1. `channel('bar-orders-${branchId}')`: Mendengarkan `INSERT` dan `UPDATE` pada `bar_orders` untuk memperbarui layar tablet bar secara instan.
2. `channel('feedback-alerts-${branchId}')`: Mendengarkan `INSERT` pada `customer_feedbacks` dengan filter `taste_rating <= 3` atau `speed_rating <= 3` untuk memicu notifikasi ke layar Kepala Shift.

---

## 5. Keamanan & Strategi Kualitas

1. **Row Level Security (RLS):**
   * Barista dan Kepala Shift hanya dapat membaca/menulis baris data yang memiliki `branch_id` sesuai profil mereka.
   * Pemilik (`role = 'owner'`) memiliki akses baca ke seluruh `branch_id`.
2. **Pencegahan Kecurangan QR Loyalty:**
   * Setiap QR menggunakan UUID acak (`qr_tokens`) dengan masa berlaku singkat (15 menit) dan status `is_used` yang diperbarui dalam satu transaksi database (*atomic update*) sehingga tidak dapat dipindai berulang kali.
3. **Strategi *Offline-First* (PWA):**
   * Manifest PWA (`manifest.json`) memungkinkan tablet bar memasang TeduhOps ke *Home Screen* dalam mode layar penuh (*standalone*).
   * Data `recipes` di-cache dengan strategi *Stale-While-Revalidate* agar selalu cepat dibuka dan tetap tersedia saat internet terputus.