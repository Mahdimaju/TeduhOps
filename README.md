# TeduhOps: Sistem Operasional & Retensi Terpadu Kopi Teduh

Aplikasi Web Progresif (PWA) berbasis **Next.js 16 (App Router) + TypeScript + Tailwind CSS v4** untuk menstandardisasi operasional harian di tiga cabang Kopi Teduh sesuai `docs/prd.md` dan `docs/design.md`.

## Rute Antarmuka Multi-Peran

- `/` : **Portal Operasional & Simulator Struk QR** (pemilihan cabang/peran, pengalih mode data simulasi vs data kosong, tabel target 60 hari PRD, dan pencetak QR transaksi sekali pakai).
- `/bar` : **Layar Tablet Barista** (antrean pesanan FIFO real-time dengan timer SLA 0-3 / >3-5 / >5 menit, tombol sentuh 56px, kartu resep SOP offline-friendly, log kalibrasi awal shift, serta kuis kesiapan barista baru).
- `/shift` : **Ruang Kerja Mobile Kepala Shift** (4 tab navigasi bawah: Ringkasan & validasi penukaran stempel, Stock Opname Par-Level + draf PO otomatis dengan plafon delegasi Rp1.000.000, log Waste 3 ketukan, serta eskalasi komplain rating <= 3 bintang).
- `/owner` : **Dasbor Komando 3 Cabang Pemilik** (komparasi KPI 3 cabang berdampingan, persetujuan PO 1-klik di atas plafon cabang, grafik tren mingguan menuju target 60 hari, serta editor master resep SOP & aturan stempel).
- `/q/[token]` : **Kartu Stempel Digital Pelanggan (Tanpa Login)** (validasi atomik QR sekali pakai masa aktif 15 menit, simpan nomor WhatsApp di perangkat, bonus pendaftaran pertama, dan survei kepuasan 10 detik).

## Menjalankan Secara Lokal

```bash
npm.cmd run dev
```

Pengujian aturan bisnis inti & build produksi:

```bash
npm.cmd test
npm.cmd run build
```

Skema PostgreSQL + Row Level Security (RLS) untuk deployment Supabase tersedia di `supabase/schema.sql`, dan alasan keputusan desain tercatat di `docs/design-decisions.md`.
