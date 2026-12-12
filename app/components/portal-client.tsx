"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  setActiveBranchAndRole,
  switchDatasetModeAction,
} from "@/app/actions";
import { QrMatrixSvg } from "@/app/components/qr-matrix";
import type {
  Branch,
  BranchKpiSummary,
  QrToken,
  StaffRole,
} from "@/lib/types";

interface PortalClientProps {
  datasetMode: "simulation" | "empty";
  branches: Branch[];
  summaries: BranchKpiSummary[];
  pendingPoCount: number;
  activeBranchId: string;
  activeRole: StaffRole;
  activeStaffName: string;
  latestUnusedQr: QrToken | null;
}

const PRD_TARGETS = [
  {
    metric: "Waktu tunggu rata-rata (jam sibuk)",
    baseline: "11-15 menit",
    target: "<= 5 menit (Utama), <= 6 menit (Cabang 2 & 3)",
  },
  {
    metric: "Susut bahan baku (waste)",
    baseline: "7% (Utama), 12% (Cabang baru)",
    target: "<= 4% di seluruh cabang",
  },
  {
    metric: "Kepatuhan kalibrasi awal shift",
    baseline: "0% (tidak tercatat)",
    target: ">= 95% shift terkalibrasi sebelum buka",
  },
  {
    metric: "Pelanggan berulang (repeat order)",
    baseline: "41% (Utama), 24% (Cabang baru)",
    target: ">= 50% (Utama), >= 35% (Cabang baru)",
  },
  {
    metric: "Rating ulasan pelanggan",
    baseline: "4,2 (Utama), 3,9 (Cabang baru)",
    target: ">= 4,6 di seluruh cabang",
  },
  {
    metric: "Kekosongan stok akhir pekan",
    baseline: "Sering terjadi",
    target: "0 kejadian (zero stockout bahan utama)",
  },
];

export function PortalClient({
  datasetMode,
  branches,
  summaries,
  pendingPoCount,
  activeBranchId,
  activeRole,
  activeStaffName,
  latestUnusedQr,
}: PortalClientProps) {
  const router = useRouter();
  const [branchId, setBranchId] = useState(activeBranchId);
  const [role, setRole] = useState<StaffRole>(activeRole);
  const [staffName, setStaffName] = useState(activeStaffName);
  const [qrOrderCode, setQrOrderCode] = useState("TD-STRUK-01");
  const [printedQr, setPrintedQr] = useState<{
    token: string;
    claimPath: string;
    orderCode: string;
    expiresAt: string;
  } | null>(
    latestUnusedQr
      ? {
          token: latestUnusedQr.token,
          claimPath: `/q/${latestUnusedQr.token}`,
          orderCode: latestUnusedQr.orderCode,
          expiresAt: latestUnusedQr.expiresAt,
        }
      : null
  );
  const [qrLoading, setQrLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const currentSummary =
    summaries.find((s) => s.branch.id === branchId) ?? summaries[0];

  function handleSaveSession(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    if (!staffName.trim()) {
      setErrorMsg("Masukkan nama petugas shift sebelum membuka layar kerja.");
      return;
    }
    startTransition(async () => {
      await setActiveBranchAndRole({ branchId, role, staffName });
      const targetRoute =
        role === "barista" ? "/bar" : role === "shift_lead" ? "/shift" : "/owner";
      router.push(targetRoute);
    });
  }

  async function handleGenerateQr(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setQrLoading(true);
    try {
      const res = await fetch("/api/qr/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId,
          orderCode: qrOrderCode.trim() || "STRUK-KASIR",
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        token?: string;
        claimPath?: string;
        orderCode?: string;
        expiresAt?: string;
        message?: string;
      };
      if (!res.ok || !data.ok || !data.token || !data.claimPath) {
        setErrorMsg(data.message || "Gagal mencetak token QR struk.");
        return;
      }
      setPrintedQr({
        token: data.token,
        claimPath: data.claimPath,
        orderCode: data.orderCode || qrOrderCode,
        expiresAt: data.expiresAt || new Date().toISOString(),
      });
      setFeedbackMsg(
        `QR sekali pakai ${data.orderCode} berhasil dicetak (aktif 15 menit).`
      );
    } catch {
      setErrorMsg("Tidak dapat menghubungi server pencetak QR.");
    } finally {
      setQrLoading(false);
    }
  }

  function handleSwitchMode(nextMode: "simulation" | "empty") {
    setErrorMsg(null);
    startTransition(async () => {
      await switchDatasetModeAction(nextMode);
      setPrintedQr(null);
      setFeedbackMsg(
        nextMode === "empty"
          ? "Basis data dikosongkan untuk menguji tampilan Empty State di semua layar."
          : "Data simulasi operasional MVP 3 cabang berhasil dimuat ulang."
      );
      router.refresh();
    });
  }

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-6 sm:px-6 sm:py-10">
      <div className="flex flex-col justify-between gap-3 rounded-lg border-[1.5px] border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-3 sm:flex-row sm:items-center">
        <div className="text-xs sm:text-sm">
          <span className="font-num mr-2 inline-block rounded border border-[var(--border-strong)] bg-[var(--surface)] px-2 py-0.5 font-bold">
            {datasetMode === "simulation"
              ? "[DATA SIMULASI MVP]"
              : "[MODE DATA KOSONG]"}
          </span>
          <span className="text-[var(--ink-muted)]">
            {datasetMode === "simulation"
              ? "Angka antrean, stok, dan ulasan di bawah adalah data contoh uji operasional tiga cabang."
              : "Seluruh log transaksi kosong agar Anda dapat menguji input dari nol dan memeriksa Empty State."}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={isPending || datasetMode === "simulation"}
            onClick={() => handleSwitchMode("simulation")}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            Muat Data Simulasi
          </button>
          <button
            type="button"
            disabled={isPending || datasetMode === "empty"}
            onClick={() => handleSwitchMode("empty")}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            Kosongkan Data (Empty State)
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="sla-crit rounded-lg border-[1.5px] px-4 py-3 text-sm font-semibold"
        >
          Gagal memproses: {errorMsg}
        </div>
      )}

      {feedbackMsg && (
        <div
          role="status"
          aria-live="polite"
          className="sla-safe rounded-lg border-[1.5px] px-4 py-3 text-sm font-semibold"
        >
          {feedbackMsg}
        </div>
      )}

      {/* Bagian 1: Masuk Shift & Mesin Tiket QR Kasir (Asymmetric 7:5 split) */}
      <section className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="ticket-elevated space-y-6 p-5 sm:p-7 lg:col-span-7">
          <div className="space-y-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-[var(--ink)] sm:text-4xl">
              Pusat kendali harian tiga cabang Kopi Teduh
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-[var(--ink-muted)] sm:text-base">
              Standarkan gramasi resep SOP, pantau batas waktu tunggu bar 5
              menit, delegasikan restok bahan baku par-level ke kepala shift,
              dan kumpulkan stempel pelanggan lewat struk QR sekali pakai.
            </p>
          </div>

          <form
            onSubmit={handleSaveSession}
            className="ticket-perforation grid grid-cols-1 gap-4 pt-5 sm:grid-cols-2"
          >
            <div>
              <label
                htmlFor="portal-branch"
                className="mb-1.5 block text-xs font-bold text-[var(--ink)]"
              >
                Cabang Bertugas
              </label>
              <select
                id="portal-branch"
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="input-field font-semibold"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="portal-role"
                className="mb-1.5 block text-xs font-bold text-[var(--ink)]"
              >
                Peran Antarmuka
              </label>
              <select
                id="portal-role"
                value={role}
                onChange={(e) => setRole(e.target.value as StaffRole)}
                className="input-field font-semibold"
              >
                <option value="barista">Barista (Tablet Bar &amp; SOP)</option>
                <option value="shift_lead">
                  Kepala Shift (Stok, Waste, Komplain)
                </option>
                <option value="owner">
                  Pemilik (Komparasi 3 Cabang &amp; PO)
                </option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="portal-staff-name"
                className="mb-1.5 block text-xs font-bold text-[var(--ink)]"
              >
                Nama Petugas Shift
              </label>
              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  id="portal-staff-name"
                  type="text"
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  placeholder="Contoh: Raka Pratama"
                  className="input-field flex-1"
                />
                <button
                  type="submit"
                  disabled={isPending}
                  className="btn-primary whitespace-nowrap px-6"
                >
                  {isPending
                    ? "Membuka layar..."
                    : role === "barista"
                      ? "Buka Layar Antrean Bar"
                      : role === "shift_lead"
                        ? "Masuk Ruang Kepala Shift"
                        : "Buka Dasbor 3 Cabang"}
                </button>
              </div>
            </div>
          </form>
        </div>

        {/* Mesin Cetak Tiket QR Struk Sekali Pakai */}
        <div className="ticket-surface space-y-4 p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold text-[var(--ink)]">
                Simulator Struk QR Loyalitas
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Cetak token UUID sekali pakai (kedaluwarsa 15 menit) untuk
                dipindai pelanggan tanpa login aplikasi.
              </p>
            </div>
            <span className="font-num rounded border border-[var(--border)] bg-[var(--bg-subtle)] px-2 py-1 text-xs font-bold">
              5 Stempel = Gratis 1
            </span>
          </div>

          <form onSubmit={handleGenerateQr} className="flex gap-2">
            <div className="flex-1">
              <label htmlFor="qr-order-code" className="sr-only">
                Nomor pesanan struk
              </label>
              <input
                id="qr-order-code"
                type="text"
                value={qrOrderCode}
                onChange={(e) => setQrOrderCode(e.target.value)}
                placeholder="Nomor struk, mis. TD-108"
                className="input-field font-num text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={qrLoading}
              className="btn-secondary whitespace-nowrap text-sm"
            >
              {qrLoading ? "Mencetak..." : "Cetak QR Struk"}
            </button>
          </form>

          {printedQr ? (
            <div className="ticket-perforation pt-4">
              <div className="flex flex-col items-center gap-4 rounded-lg border-[1.5px] border-dashed border-[var(--border-strong)] bg-[var(--bg)] p-4 sm:flex-row">
                <QrMatrixSvg value={printedQr.token} size={104} />
                <div className="min-w-0 flex-1 space-y-1.5 text-center sm:text-left">
                  <p className="font-num text-xs font-bold text-[var(--ink-muted)]">
                    STRUK #{printedQr.orderCode} • TOKEN AKTIF
                  </p>
                  <p className="font-num truncate text-xs text-[var(--ink)]">
                    {printedQr.token}
                  </p>
                  <p className="text-xs text-[var(--ink-muted)]">
                    Pendaftaran pertama otomatis mendapat 2 stempel awal.
                  </p>
                  <div className="pt-1">
                    <Link
                      href={printedQr.claimPath}
                      className="btn-primary w-full text-xs sm:w-auto"
                    >
                      Buka Halaman Klaim Pelanggan
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="ticket-perforation pt-4 text-xs text-[var(--ink-muted)]">
              Belum ada tiket QR aktif. Tekan &ldquo;Cetak QR Struk&rdquo; untuk
              membuat tautan klaim stempel pelanggan baru.
            </div>
          )}
        </div>
      </section>

      {/* Bagian 2: Pintasan Peran Berhirarki (Utama vs Pendukung - R-14) */}
      <section aria-labelledby="heading-akses-cepat" className="space-y-4">
        <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-end">
          <h2
            id="heading-akses-cepat"
            className="text-xl font-extrabold text-[var(--ink)]"
          >
            Status Operasional Langsung ({currentSummary?.branch.shortName})
          </h2>
          <p className="text-xs text-[var(--ink-muted)]">
            Pilih layar sesuai perangkat: tablet landscape di meja bar, ponsel
            kepala shift, atau desktop pemilik.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Kartu Utama Lebar: Bar Display System */}
          <article className="ticket-elevated flex flex-col justify-between gap-5 p-6 lg:col-span-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-num rounded border border-[var(--border-strong)] bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-bold text-[var(--accent-soft-fg)]">
                  TABLET BAR • /bar
                </span>
                <span
                  className={`font-num rounded border px-2.5 py-1 text-xs font-bold ${
                    (currentSummary?.calibratedShiftsToday ?? 0) > 0
                      ? "sla-safe"
                      : "sla-crit"
                  }`}
                >
                  {(currentSummary?.calibratedShiftsToday ?? 0) > 0
                    ? "Mesin Terkalibrasi Hari Ini"
                    : "Belum Kalibrasi Shift"}
                </span>
              </div>
              <h3 className="text-xl font-extrabold text-[var(--ink)]">
                Web Bar Display System &amp; Kartu Resep Offline
              </h3>
              <p className="text-sm text-[var(--ink-muted)]">
                Urutan pesanan masuk FIFO dengan indikator SLA hijau/kuning/merah,
                tombol sentuh 56px untuk tangan basah, panel geser gramasi
                resep, dan kuis kesiapan barista baru.
              </p>
            </div>

            <div className="ticket-perforation flex flex-wrap items-center justify-between gap-4 pt-4">
              <div className="flex gap-6">
                <div>
                  <p className="text-xs text-[var(--ink-muted)]">Antrean Aktif</p>
                  <p className="font-num text-2xl font-extrabold">
                    {currentSummary?.activeQueueCount ?? 0} tiket
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[var(--ink-muted)]">Lewat 5 Menit</p>
                  <p className="font-num text-2xl font-extrabold text-[var(--sla-crit-fg)]">
                    {currentSummary?.lateOrdersCount ?? 0}
                  </p>
                </div>
              </div>
              <Link href="/bar" className="btn-primary">
                Buka Tablet Bar
              </Link>
            </div>
          </article>

          {/* Dua Kartu Pendukung: Kepala Shift & Pemilik */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-6">
            <article className="ticket-surface flex flex-col justify-between gap-4 p-5">
              <div className="space-y-2">
                <span className="font-num inline-block rounded border border-[var(--border)] bg-[var(--bg-subtle)] px-2 py-0.5 text-xs font-bold">
                  MOBILE • /shift
                </span>
                <h3 className="text-lg font-extrabold">Ruang Kepala Shift</h3>
                <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                  Opname stok akhir hari, draf PO otomatis saat menyentuh
                  par-level, log waste 3 ketukan, dan tindak lanjut rating &lt;=
                  3 bintang.
                </p>
              </div>
              <div className="ticket-perforation space-y-3 pt-3">
                <dl className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <dt className="text-[var(--ink-muted)]">Stok Kritis</dt>
                    <dd className="font-num text-base font-bold">
                      {currentSummary?.lowStockCount ?? 0} item
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--ink-muted)]">Komplain Aktif</dt>
                    <dd className="font-num text-base font-bold text-[var(--sla-crit-fg)]">
                      {currentSummary?.unresolvedComplaintsCount ?? 0} ulasan
                    </dd>
                  </div>
                </dl>
                <Link href="/shift" className="btn-secondary w-full text-sm">
                  Buka Panel Kepala Shift
                </Link>
              </div>
            </article>

            <article className="ticket-surface flex flex-col justify-between gap-4 p-5">
              <div className="space-y-2">
                <span className="font-num inline-block rounded border border-[var(--border)] bg-[var(--bg-subtle)] px-2 py-0.5 text-xs font-bold">
                  KOMANDO • /owner
                </span>
                <h3 className="text-lg font-extrabold">Dasbor Pemilik</h3>
                <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                  Perbandingan kinerja 3 cabang berdampingan, persetujuan PO 1
                  klik di atas plafon Rp1.000.000, master resep SOP, dan tren 8
                  minggu.
                </p>
              </div>
              <div className="ticket-perforation space-y-3 pt-3">
                <dl className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <dt className="text-[var(--ink-muted)]">PO Menunggu</dt>
                    <dd className="font-num text-base font-bold">
                      {pendingPoCount} draf
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--ink-muted)]">Cabang Aktif</dt>
                    <dd className="font-num text-base font-bold">
                      {branches.length} lokasi
                    </dd>
                  </div>
                </dl>
                <Link href="/owner" className="btn-secondary w-full text-sm">
                  Buka Komando Pemilik
                </Link>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* Bagian 3: Tabel Baseline vs Target 60 Hari Asli dari docs/prd.md */}
      <section aria-labelledby="heading-target-prd" className="space-y-3">
        <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-end">
          <h2 id="heading-target-prd" className="text-xl font-extrabold">
            Tolok Ukur Perbaikan Operasional 60 Hari
          </h2>
          <span className="font-num text-xs text-[var(--ink-muted)]">
            Sumber data: PRD Kopi Teduh v1.0 (Batas anggaran Rp25.000.000)
          </span>
        </div>

        <div className="ticket-surface overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b-[1.5px] border-[var(--border)] bg-[var(--bg-subtle)] text-xs font-bold">
                <th scope="col" className="px-4 py-3">
                  Metrik Operasional
                </th>
                <th scope="col" className="px-4 py-3">
                  Kondisi Awal (Baseline)
                </th>
                <th scope="col" className="px-4 py-3">
                  Target 60 Hari
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]/40">
              {PRD_TARGETS.map((row) => (
                <tr key={row.metric}>
                  <td className="px-4 py-3 font-semibold text-[var(--ink)]">
                    {row.metric}
                  </td>
                  <td className="font-num px-4 py-3 text-xs text-[var(--ink-muted)]">
                    {row.baseline}
                  </td>
                  <td className="font-num px-4 py-3 text-xs font-bold text-[var(--sla-safe-fg)]">
                    {row.target}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
