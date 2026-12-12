# Product Requirements Document (PRD): TeduhOps

**Nama Produk:** TeduhOps (Sistem Operasional & Retensi Terpadu Kopi Teduh)  
**Versi:** 1.0 (MVP 60 Hari)  
**Platform:** Progressive Web App (PWA) — Responsif untuk Tablet Bar, Mobile, dan Desktop  
**Target Waktu Implementasi:** 60 Hari  
**Batas Anggaran:** Maksimal Rp25.000.000  

---

## 1. Ringkasan Eksekutif

Pasca-ekspansi dari satu menjadi tiga cabang, Kopi Teduh mengalami penurunan kinerja operasional yang berdampak langsung pada omzet dan retensi pelanggan. Masalah utama meliputi ketiadaan standar operasional (SOP) tertulis, melonjaknya waktu tunggu jam sibuk (11–15 menit), tingginya susut bahan baku (*waste* hingga 12%), pengambilan keputusan yang menumpuk di pemilik, serta ketergantungan pada diskon besar (40%) di aplikasi pesan-antar.

**TeduhOps** adalah aplikasi web internal berbasis browser yang dirancang untuk menstandardisasi operasional di tiga cabang, mendelegasikan wewenang harian ke kepala shift, serta membangun program loyalitas pelanggan berbasis QR tanpa memerlukan instalasi aplikasi mobile terpisah.

---

## 2. Tujuan Bisnis & Target Metrik (60 Hari)

| Metrik Operasional | Kondisi Saat Ini (Baseline) | Target 60 Hari |
|---|---|---|
| **Waktu Tunggu Rata-Rata (Jam Sibuk)** | 11–15 menit | ≤ 5 menit (Cabang Utama), ≤ 6 menit (Cabang 2 & 3) |
| **Susut Bahan Baku (*Waste*)** | 7% (Utama), 12% (Baru) | ≤ 4% di seluruh cabang |
| **Kepatuhan Kalibrasi Awal Shift** | 0% (tidak tercatat) | ≥ 95% shift terkalibrasi sebelum buka |
| **Pelanggan Berulang (*Repeat Order*)** | 41% (Utama), 24% (Baru) | ≥ 50% (Utama), ≥ 35% (Baru) |
| **Rating Ulasan Pelanggan** | 4,2 (Utama), 3,9 (Baru) | ≥ 4,6 di seluruh cabang |
| **Kekosongan Stok Akhir Pekan** | Sering terjadi | 0 kejadian (*zero stockout*) untuk bahan utama |

---

## 3. Peran Pengguna & Hak Akses (*Role-Based Access Control*)

Aplikasi membagi antarmuka menjadi empat peran utama:

1. **Barista (Tablet Bar / Mobile)**
   * Melihat daftar antrean pesanan (*Bar Display System*) secara *real-time*.
   * Mengakses kartu resep standar dan SOP bergambar.
   * Mengisi formulir log kalibrasi mesin espresso & *grinder* di awal shift.
2. **Kepala Shift / Manajer Cabang (Mobile / Tablet)**
   * Mengelola jadwal shift cabang.
   * Mencatat stok akhir hari (*stock opname* ringkas) dan log *waste* beserta alasannya.
   * Membuat permintaan restok otomatis saat menyentuh batas minimum (*par-level*).
   * Menerima notifikasi komplain pelanggan (rating < 4) untuk ditindaklanjuti langsung.
3. **Pemilik / Owner (Desktop / Mobile)**
   * Melihat dasbor perbandingan kinerja 3 cabang secara *real-time*.
   * Menyetujui permintaan pembelian bahan baku (1-klik) jika melebihi plafon cabang.
   * Mengelola master resep, SOP, dan aturan promo/stempel loyalitas.
4. **Pelanggan (Mobile Web via QR — Tanpa Login Rumit)**
   * Memindai QR di struk/meja untuk mengumpulkan stempel digital (menggunakan nomor WhatsApp).
   * Mengisi survei kepuasan singkat (10 detik) terkait rasa dan kecepatan layanan.

---

## 4. Ruang Lingkup Fitur MVP (*Functional Requirements*)

### Modul A: Digital SOP & Log Kalibrasi Shift
* **FR-A1 (Kartu Resep Standar):** Menampilkan takaran gramasi kopi, suhu air, volume susu/sirup, jenis es, dan langkah penyajian per menu. Dilengkapi fitur pencarian cepat.
* **FR-A2 (Checklist Kalibrasi Awal Shift):** Formulir wajib sebelum shift dimulai yang mencatat berat dosis (*dose*), hasil ekstraksi (*yield*), waktu ekstraksi (detik), dan uji rasa (*taste note*).
* **FR-A3 (Kuis Kesiapan Barista Baru):** Modul evaluasi singkat (5–10 soal) berbasis SOP bagi barista baru sebelum diberi status lulus bar.

### Modul B: Web Bar Display System (Antrean Bar Real-Time)
* **FR-B1 (Layar Antrean Pesanan):** Menampilkan kartu pesanan aktif yang diurutkan berdasarkan waktu masuk (FIFO).
* **FR-B2 (Indikator SLA Waktu Tunggu):** Timer otomatis per pesanan dengan kode warna:
  * Hijau: 0–3 menit
  * Kuning: > 3–5 menit
  * Merah: > 5 menit (peringatan keterlambatan)
* **FR-B3 (Status Pesanan):** Tombol satu sentuhan (*touch-friendly*) untuk mengubah status: `Antre` $\rightarrow$ `Diracik` $\rightarrow$ `Selesai`.

### Modul C: Manajemen Stok *Par-Level* & Log *Waste*
* **FR-C1 (Pencatatan Stok Harian):** Input sisa stok bahan kritis (biji kopi, susu segar, sirup utama, gelas/tutup) oleh kepala shift di akhir hari.
* **FR-C2 (Peringatan *Par-Level*):** Sistem otomatis menandai bahan yang berada di bawah batas aman dan menghasilkan draf *Purchase Order* (PO) ke pemasok.
* **FR-C3 (Delegasi Persetujuan):** PO di bawah plafon tertentu dapat langsung diproses kepala cabang; di atas plafon masuk ke antrean persetujuan 1-klik pemilik.
* **FR-C4 (Pencatatan *Waste*):** Formulir cepat mencatat bahan terbuang, jumlah, dan kategori penyebab (salah racik, susu basi, tumpah, kalibrasi).

### Modul D: QR Web Loyalty & Umpan Balik Cepat
* **FR-D1 (Klaim Stempel Digital):** Kasir/barista menampilkan atau mencetak kode QR unik per transaksi. Pelanggan memindai dan memasukkan nomor HP untuk menambah stempel (contoh: 5 stempel = 1 kopi gratis).
* **FR-D2 (Penukaran Hadiah):** Validasi kode penukaran stempel langsung dari layar kasir/kepala shift.
* **FR-D3 (Rating 10 Detik & Eskalasi):** Setelah klaim stempel, pelanggan diminta memberi rating 1–5 bintang untuk rasa dan kecepatan. Jika rating $\le 3$, sistem langsung memicu peringatan ke layar kepala shift cabang terkait.

### Modul E: Dasbor Pemilik (*Multi-Branch Command Center*)
* **FR-E1 (Ringkasan Perbandingan 3 Cabang):** Menampilkan KPI utama secara berdampingan: rata-rata waktu tunggu, persentase *waste*, kepatuhan kalibrasi, dan jumlah stempel/penukaran harian.
* **FR-E2 (Laporan Tren Mingguan):** Grafik sederhana untuk memantau progres perbaikan selama 8 minggu (60 hari).

---

## 5. Kebutuhan Non-Fungsional (*Non-Functional Requirements*)

* **Performa:** Waktu muat halaman awal < 2 detik pada jaringan 4G standar. Pembaruan layar antrean bar bersifat *real-time* (< 1 detik latensi).
* **Ketersediaan & Offline-Friendly:** Kartu resep SOP tetap dapat dibuka saat koneksi internet toko tidak stabil (menggunakan *service worker* / *caching* PWA).
* **Usabilitas:** Tombol pada layar tablet bar memiliki ukuran sentuh minimal `44x44px` agar mudah ditekan saat jam sibuk dengan tangan yang mungkin sedikit basah.
* **Keamanan:** Autentikasi berbasis peran (JWT/Session), isolasi data per cabang untuk kepala shift, dan validasi satu kali pakai (*single-use token*) untuk QR stempel loyalitas guna mencegah kecurangan.

---

## 6. Rekomendasi Arsitektur & Tech Stack (Hemat Biaya)

Untuk menjaga biaya tetap di bawah Rp25 juta dan mempercepat pengembangan:

* **Frontend & Backend (Full-Stack):** Next.js (App Router) + TypeScript + Tailwind CSS.
* **Database & Realtime:** Supabase (PostgreSQL + Supabase Auth + Supabase Realtime untuk layar antrean bar).
* **Hosting:** Vercel (Frontend/API) + Supabase Cloud (Database). Biaya operasional bulanan sangat rendah (gratis hingga kisaran Rp300rb–Rp500rb/bulan untuk skala 3 cabang).

### Ringkasan Entitas Database Utama
* `branches` (`id`, `name`, `address`, `is_active`)
* `users` (`id`, `branch_id`, `name`, `role`, `pin_code`)
* `recipes` (`id`, `menu_name`, `category`, `ingredients_json`, `steps_text`, `updated_at`)
* `calibration_logs` (`id`, `branch_id`, `barista_id`, `shift`, `dose_g`, `yield_g`, `time_sec`, `notes`, `created_at`)
* `bar_orders` (`id`, `branch_id`, `order_code`, `items_json`, `status`, `created_at`, `completed_at`)
* `inventory_items` (`id`, `branch_id`, `item_name`, `unit`, `current_stock`, `par_level`, `updated_at`)
* `waste_logs` (`id`, `branch_id`, `item_id`, `quantity`, `reason`, `reported_by`, `created_at`)
* `loyalty_customers` (`id`, `phone_number`, `stamps_count`, `total_redeemed`)
* `customer_feedbacks` (`id`, `branch_id`, `customer_id`, `rating`, `comment`, `is_resolved`, `created_at`)

---

## 7. Rencana Eksekusi 60 Hari & Alokasi Anggaran

### Roadmap Bertahap
* **Fase 1 (Hari 1–20) — Stabilisasi Mutu & Stok:** Pengembangan & rilis Modul A (SOP & Kalibrasi), Modul C (Stok *Par-Level* & *Waste*), serta kerangka Dasbor Pemilik.
* **Fase 2 (Hari 21–40) — Kecepatan Layanan & Retensi:** Pengembangan & rilis Modul B (Antrean Bar *Real-Time*) dan Modul D (QR Web Loyalty & Rating).
* **Fase 3 (Hari 41–60) — Evaluasi & Optimasi:** Pendampingan operasional di 3 cabang, penyempurnaan alur berdasarkan umpan balik barista, dan evaluasi KPI mingguan.

### Estimasi Alokasi Anggaran (Batas: Rp25.000.000)
| Pos Pengeluaran | Estimasi Biaya | Keterangan |
|---|---|---|
| Pengembangan Web MVP (Freelance Full-Stack / Tim Kecil) | Rp15.000.000 | Pembuatan aplikasi PWA sesuai ruang lingkup MVP |
| Pengadaan Perangkat Pendukung (3 Tablet Bar Entry-Level + Stand) | Rp5.500.000 | 1 tablet per cabang untuk layar antrean & SOP |
| Domain, Hosting & Database (1 Tahun) | Rp1.500.000 | Domain `.id`/`.com` + kuota cloud tahun pertama |
| Materi Cetak QR Meja/Struk & Pelatihan Staf | Rp1.500.000 | Akrilik QR meja di 3 cabang + sesi pelatihan SOP |
| Dana Cadangan (*Contingency*) | Rp1.500.000 | Penyesuaian fitur minor saat uji coba lapangan |
| **Total Estimasi** | **Rp25.000.000** | **Sesuai batas anggaran maksimal** |

---

## 8. Risiko & Mitigasi

1. **Resistensi Barista terhadap Pencatatan Tambahan:**  
   *Mitigasi:* Desain formulir kalibrasi dan *waste* dibuat seminimal mungkin (cukup 3–4 ketukan, selesai dalam < 30 detik).
2. **Koneksi Wi-Fi Cabang Tidak Stabil:**  
   *Mitigasi:* Gunakan fitur *offline caching* PWA untuk kartu resep SOP dan sediakan paket data cadangan (*tethering*) di tablet bar.
3. **Pelanggan Malas Memindai QR:**  
   *Mitigasi:* Berikan insentif langsung pada pemindaian pertama (misalnya 2 stempel gratis untuk pendaftaran pertama) tanpa perlu mengunduh aplikasi atau membuat kata sandi.