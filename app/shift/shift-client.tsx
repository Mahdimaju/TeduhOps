"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import {
  createWasteLogAction,
  initializeEmptyInventoryAction,
  redeemRewardAction,
  resolveFeedbackAction,
  setActiveBranchAndRole,
  submitDailyStock,
} from "@/app/actions";
import { useRealtimeRefresh } from "@/app/components/use-realtime-refresh";
import type {
  Branch,
  CustomerFeedback,
  InventoryItem,
  LoyaltyConfig,
  PurchaseOrder,
  ShiftScheduleEntry,
  WasteLog,
  WasteReason,
} from "@/lib/types";

type ShiftTab = "summary" | "stock" | "waste" | "complaints";

interface ShiftClientProps {
  datasetMode: "simulation" | "empty";
  revision: number;
  branches: Branch[];
  initialBranchId: string;
  initialStaffName: string;
  inventoryItems: InventoryItem[];
  purchaseOrders: PurchaseOrder[];
  wasteLogs: WasteLog[];
  feedbacks: CustomerFeedback[];
  schedules: ShiftScheduleEntry[];
  loyaltyConfig: LoyaltyConfig;
}

const WASTE_REASONS: { value: WasteReason; label: string }[] = [
  { value: "salah_racik", label: "Salah Racik" },
  { value: "basi_kadaluarsa", label: "Basi / Lewat Jam" },
  { value: "tumpah", label: "Tumpah" },
  { value: "kalibrasi", label: "Kalibrasi Mesin" },
  { value: "lainnya", label: "Lainnya" },
];

function formatRupiah(num: number): string {
  return `Rp${Math.round(num).toLocaleString("id-ID")}`;
}

export function ShiftClient({
  datasetMode,
  revision,
  branches,
  initialBranchId,
  initialStaffName,
  inventoryItems,
  purchaseOrders,
  wasteLogs,
  feedbacks,
  schedules,
  loyaltyConfig,
}: ShiftClientProps) {
  const { liveStatus } = useRealtimeRefresh(revision);
  const [branchId, setBranchId] = useState(initialBranchId);
  const [tab, setTab] = useState<ShiftTab>("summary");
  const [staffName] = useState(initialStaffName);

  const branchInventory = useMemo(
    () => inventoryItems.filter((i) => i.branchId === branchId),
    [inventoryItems, branchId]
  );

  // Local editable stock counts for daily opname
  const [draftStock, setDraftStock] = useState<Record<string, number>>({});
  useEffect(() => {
    const map: Record<string, number> = {};
    for (const item of branchInventory) {
      map[item.id] = item.currentStock;
    }
    setDraftStock(map);
  }, [branchInventory]);

  // Fast 3-tap waste state
  const [wasteItemId, setWasteItemId] = useState<string>("");
  const [wasteReason, setWasteReason] = useState<WasteReason>("salah_racik");
  const [wasteQty, setWasteQty] = useState<string>("150");
  const [wasteNotes, setWasteNotes] = useState<string>("");

  useEffect(() => {
    if (
      branchInventory.length > 0 &&
      !branchInventory.some((i) => i.id === wasteItemId)
    ) {
      setWasteItemId(branchInventory[0].id);
    }
  }, [branchInventory, wasteItemId]);

  // Loyalty reward redemption validator (FR-D2)
  const [redeemQuery, setRedeemQuery] = useState("");

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const currentBranch =
    branches.find((b) => b.id === branchId) ?? branches[0];

  const branchFeedbacks = useMemo(
    () => feedbacks.filter((f) => f.branchId === branchId),
    [feedbacks, branchId]
  );

  const unresolvedAlerts = useMemo(
    () => branchFeedbacks.filter((f) => !f.isResolved),
    [branchFeedbacks]
  );

  const branchPos = useMemo(
    () => purchaseOrders.filter((p) => p.branchId === branchId),
    [purchaseOrders, branchId]
  );

  const branchWastes = useMemo(
    () => wasteLogs.filter((w) => w.branchId === branchId),
    [wasteLogs, branchId]
  );

  const branchSchedules = useMemo(
    () => schedules.filter((s) => s.branchId === branchId),
    [schedules, branchId]
  );

  const lowStockPreviewCount = useMemo(
    () =>
      branchInventory.filter(
        (item) => (draftStock[item.id] ?? item.currentStock) <= item.parLevel
      ).length,
    [branchInventory, draftStock]
  );

  function handleBranchChange(nextId: string) {
    setBranchId(nextId);
    setErrorMsg(null);
    startTransition(async () => {
      await setActiveBranchAndRole({
        branchId: nextId,
        role: "shift_lead",
        staffName,
      });
    });
  }

  function adjustDraftStock(item: InventoryItem, deltaFactor: number) {
    const step =
      item.unit === "gram" ? 250 : item.unit === "ml" ? 500 : 25;
    setDraftStock((prev) => ({
      ...prev,
      [item.id]: Math.max(
        0,
        (prev[item.id] ?? item.currentStock) + step * deltaFactor
      ),
    }));
  }

  function handleSaveOpname(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const updates = branchInventory.map((item) => ({
      itemId: item.id,
      currentStock: Number(draftStock[item.id] ?? item.currentStock),
    }));
    startTransition(async () => {
      const res = await submitDailyStock(branchId, updates, staffName);
      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
      if (res.createdPo) {
        const autoLabel =
          res.createdPo.status === "auto_approved"
            ? `Disetujui otomatis di cabang (<= ${formatRupiah(currentBranch.poApprovalLimit)})`
            : `Diteruskan ke antrean persetujuan 1-klik Pemilik (> ${formatRupiah(currentBranch.poApprovalLimit)})`;
        setStatusMsg(
          `Opname tersimpan. Draf ${res.createdPo.poCode} senilai ${formatRupiah(res.createdPo.totalEstimatedCost)} dibuat: ${autoLabel}.`
        );
      } else {
        setStatusMsg(
          "Opname harian tersimpan. Seluruh bahan berada di atas batas aman par-level."
        );
      }
    });
  }

  function handleInitEmptyStock() {
    setErrorMsg(null);
    startTransition(async () => {
      await initializeEmptyInventoryAction(branchId);
      setStatusMsg(
        "Daftar bahan kritis cabang berhasil disiapkan untuk pencatatan stok."
      );
    });
  }

  function handleWasteSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    startTransition(async () => {
      const res = await createWasteLogAction({
        branchId,
        itemId: wasteItemId,
        quantity: Number(wasteQty),
        reason: wasteReason,
        notes: wasteNotes,
        reportedByName: staffName,
      });
      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
      setWasteNotes("");
      setStatusMsg(
        `Susut bahan ${res.entry.itemName} (${res.entry.quantity} ${res.entry.unit}) tercatat.`
      );
    });
  }

  function handleResolveAlert(feedbackId: string) {
    setErrorMsg(null);
    startTransition(async () => {
      const res = await resolveFeedbackAction(feedbackId, staffName);
      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
      setStatusMsg("Komplain pelanggan telah ditandai selesai ditindaklanjuti.");
    });
  }

  function handleRedeemSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    if (!redeemQuery.trim()) {
      setErrorMsg("Masukkan nomor WhatsApp atau kode voucher penukaran.");
      return;
    }
    startTransition(async () => {
      const res = await redeemRewardAction(redeemQuery);
      if (!res.ok) {
        setErrorMsg(res.message);
        return;
      }
      setRedeemQuery("");
      setStatusMsg(
        `Validasi berhasil: ${res.rewardLabel} untuk ${res.customer.phoneNumber}. Sisa stempel: ${res.customer.stampsCount}.`
      );
    });
  }

  const TABS: { id: ShiftTab; label: string; badge?: number }[] = [
    { id: "summary", label: "Ringkasan" },
    {
      id: "stock",
      label: "Stok & PO",
      badge: lowStockPreviewCount > 0 ? lowStockPreviewCount : undefined,
    },
    { id: "waste", label: "Waste" },
    {
      id: "complaints",
      label: "Komplain",
      badge: unresolvedAlerts.length > 0 ? unresolvedAlerts.length : undefined,
    },
  ];

  const selectedWasteItem = branchInventory.find((i) => i.id === wasteItemId);
  const presetQuantities =
    selectedWasteItem?.unit === "gram"
      ? [36, 100, 250]
      : selectedWasteItem?.unit === "ml"
        ? [150, 500, 1000]
        : [1, 5, 10];

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 pt-5 pb-28 sm:px-6 md:pb-12">
      {/* Header Kepala Shift */}
      <section className="ticket-surface flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-extrabold">Ruang Kepala Shift</h1>
            {datasetMode === "simulation" && (
              <span className="font-num rounded border border-[var(--border)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-bold">
                [DATA SIMULASI MVP]
              </span>
            )}
            <span
              className={`font-num rounded border px-2 py-0.5 text-xs font-bold ${
                liveStatus === "connected" ? "sla-safe" : "sla-warn"
              }`}
            >
              {liveStatus === "connected" ? "Alert Realtime" : "Mode Offline"}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
            Plafon persetujuan PO mandiri cabang:{" "}
            <strong className="font-num text-[var(--ink)]">
              {formatRupiah(currentBranch.poApprovalLimit)}
            </strong>
          </p>
        </div>

        <div>
          <label htmlFor="shift-branch-select" className="sr-only">
            Pilih cabang kepala shift
          </label>
          <select
            id="shift-branch-select"
            value={branchId}
            onChange={(e) => handleBranchChange(e.target.value)}
            className="input-field py-2 text-sm font-bold"
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Peringatan Ulasan <= 3 Bintang Paling Atas (docs/design.md 2.2.B) */}
      {unresolvedAlerts.length > 0 && (
        <section
          aria-label="Peringatan komplain pelanggan mendesak"
          className="sla-crit space-y-3 rounded-xl border-2 p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold sm:text-base">
              Peringatan Eskalasi Rating &lt;= 3 Bintang ({unresolvedAlerts.length})
            </h2>
            <span className="font-num rounded border border-current px-2 py-0.5 text-xs font-bold">
              Wajib Tindak Lanjut
            </span>
          </div>
          <ul className="space-y-2.5">
            {unresolvedAlerts.map((alert) => (
              <li
                key={alert.id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-current/40 bg-[var(--surface)] p-3 text-[var(--ink)] sm:flex-row sm:items-center"
              >
                <div className="space-y-1 text-xs">
                  <p className="font-num font-bold">
                    {alert.phoneMasked} • Rasa {alert.tasteRating}/5 • Kecepatan{" "}
                    {alert.speedRating}/5
                  </p>
                  <p className="text-sm font-medium">
                    {alert.comment || "Pelanggan memberi nilai rendah tanpa catatan."}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleResolveAlert(alert.id)}
                  className="btn-primary whitespace-nowrap text-xs"
                >
                  Tandai Ditangani
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="sla-crit rounded-lg border-[1.5px] px-4 py-3 text-sm font-semibold"
        >
          {errorMsg}
        </div>
      )}

      {statusMsg && (
        <div
          role="status"
          aria-live="polite"
          className="sla-safe flex items-center justify-between gap-2 rounded-lg border-[1.5px] px-4 py-3 text-sm font-semibold"
        >
          <span>{statusMsg}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Navigasi Tab Desktop (di mobile pindah ke Bottom Bar tetap) */}
      <div
        role="tablist"
        aria-label="Modul kerja kepala shift"
        className="hidden grid-cols-4 gap-2 rounded-xl border-[1.5px] border-[var(--border)] bg-[var(--surface)] p-1.5 md:grid"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-bold ${
              tab === t.id
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--ink)] hover:bg-[var(--bg-subtle)]"
            }`}
          >
            <span>{t.label}</span>
            {t.badge !== undefined && (
              <span className="font-num rounded-full border border-current px-2 py-0.5 text-xs">
                {t.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Konten Tab 1: Ringkasan, Validasi Penukaran Stempel, Jadwal Shift */}
      {tab === "summary" && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="ticket-surface p-3.5">
              <p className="text-xs text-[var(--ink-muted)]">Di Bawah Par</p>
              <p className="font-num mt-1 text-2xl font-extrabold">
                {lowStockPreviewCount} bahan
              </p>
            </div>
            <div className="ticket-surface p-3.5">
              <p className="text-xs text-[var(--ink-muted)]">Dokumen PO</p>
              <p className="font-num mt-1 text-2xl font-extrabold">
                {branchPos.length}
              </p>
            </div>
            <div className="ticket-surface p-3.5">
              <p className="text-xs text-[var(--ink-muted)]">Kerugian Waste</p>
              <p className="font-num mt-1 text-xl font-extrabold">
                {formatRupiah(
                  branchWastes.reduce((a, w) => a + w.estimatedLossRp, 0)
                )}
              </p>
            </div>
            <div className="ticket-surface p-3.5">
              <p className="text-xs text-[var(--ink-muted)]">Komplain Aktif</p>
              <p className="font-num mt-1 text-2xl font-extrabold text-[var(--sla-crit-fg)]">
                {unresolvedAlerts.length}
              </p>
            </div>
          </div>

          {/* Validasi Penukaran Hadiah Stempel (FR-D2) */}
          <section className="ticket-elevated space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold">
                  Validasi Penukaran Hadiah Stempel (FR-D2)
                </h2>
                <p className="text-xs text-[var(--ink-muted)]">
                  Tukarkan {loyaltyConfig.stampsRequired} stempel pelanggan
                  dengan <strong>{loyaltyConfig.rewardLabel}</strong>.
                </p>
              </div>
              {datasetMode === "simulation" && (
                <span className="font-num text-xs text-[var(--ink-muted)]">
                  Contoh uji: 081200002222 / TEDUH-FREE-2222
                </span>
              )}
            </div>
            <form
              onSubmit={handleRedeemSubmit}
              className="flex flex-col gap-2.5 sm:flex-row"
            >
              <label htmlFor="redeem-input" className="sr-only">
                Nomor WhatsApp atau kode voucher
              </label>
              <input
                id="redeem-input"
                type="text"
                value={redeemQuery}
                onChange={(e) => setRedeemQuery(e.target.value)}
                placeholder="Ketik No. WhatsApp atau Kode Voucher (mis. TEDUH-FREE-...)"
                className="input-field font-num flex-1 text-sm"
              />
              <button
                type="submit"
                disabled={isPending}
                className="btn-primary whitespace-nowrap text-sm"
              >
                Validasi &amp; Potong {loyaltyConfig.stampsRequired} Stempel
              </button>
            </form>
          </section>

          {/* Jadwal Shift Cabang */}
          <section className="ticket-surface space-y-3 p-5">
            <h2 className="text-base font-extrabold">Jadwal Petugas Cabang</h2>
            {branchSchedules.length === 0 ? (
              <p className="text-sm text-[var(--ink-muted)]">
                Belum ada jadwal shift tercatat pada mode data kosong.
              </p>
            ) : (
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {branchSchedules.map((sch) => (
                  <li
                    key={sch.id}
                    className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span>Shift {sch.shiftName.toUpperCase()}</span>
                      <span className="font-num">{sch.hoursLabel}</span>
                    </div>
                    <p className="mt-1.5 text-[var(--ink-muted)]">
                      Kepala Shift:{" "}
                      <strong className="text-[var(--ink)]">
                        {sch.leadName}
                      </strong>
                    </p>
                    <p className="mt-0.5 text-[var(--ink-muted)]">
                      Barista: {sch.baristas.join(", ")}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* Konten Tab 2: Stok Opname Par-Level & Draf PO Otomatis */}
      {tab === "stock" && (
        <div className="space-y-5">
          {branchInventory.length === 0 ? (
            <section className="ticket-surface space-y-3 p-6 text-center">
              <h2 className="text-base font-extrabold">
                Master bahan baku cabang ini masih kosong
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Siapkan 3 bahan utama (biji kopi, susu segar, cup 14oz) untuk
                menguji opname harian dan pemicu draf PO par-level.
              </p>
              <button
                type="button"
                disabled={isPending}
                onClick={handleInitEmptyStock}
                className="btn-primary text-sm"
              >
                Siapkan Daftar Bahan Kritis
              </button>
            </section>
          ) : (
            <form onSubmit={handleSaveOpname} className="space-y-4">
              <div className="ticket-surface space-y-4 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-extrabold">
                      Stock Opname Akhir Hari
                    </h2>
                    <p className="text-xs text-[var(--ink-muted)]">
                      Bahan yang menyentuh atau di bawah Par-Level otomatis
                      masuk draf Purchase Order (PO).
                    </p>
                  </div>
                  <span
                    className={`font-num rounded border px-2.5 py-1 text-xs font-bold ${
                      lowStockPreviewCount > 0 ? "sla-crit" : "sla-safe"
                    }`}
                  >
                    {lowStockPreviewCount > 0
                      ? `${lowStockPreviewCount} Bahan <= Par-Level`
                      : "Stok Aman"}
                  </span>
                </div>

                <ul className="space-y-3">
                  {branchInventory.map((item) => {
                    const val = draftStock[item.id] ?? item.currentStock;
                    const isLow = val <= item.parLevel;
                    return (
                      <li
                        key={item.id}
                        className={`rounded-lg border-[1.5px] p-3.5 ${
                          isLow
                            ? "border-[var(--sla-crit-border)] bg-[var(--sla-crit-bg)]/40"
                            : "border-[var(--border)] bg-[var(--bg)]"
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <label
                              htmlFor={`stk-${item.id}`}
                              className="text-sm font-extrabold text-[var(--ink)]"
                            >
                              {item.itemName}
                            </label>
                            <p className="font-num text-xs text-[var(--ink-muted)]">
                              Par-level: {item.parLevel} {item.unit} •{" "}
                              {item.supplierName}
                            </p>
                          </div>
                          <span
                            className={`font-num rounded border px-2 py-0.5 text-xs font-bold ${
                              isLow ? "sla-crit" : "sla-safe"
                            }`}
                          >
                            {isLow ? "Di Bawah Par -> Buat PO" : "Aman"}
                          </span>
                        </div>

                        <div className="mt-3 flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => adjustDraftStock(item, -1)}
                            aria-label={`Kurangi stok ${item.itemName}`}
                            className="btn-secondary min-w-[48px] px-3 font-num text-base font-extrabold"
                          >
                            -
                          </button>
                          <div className="relative flex-1">
                            <input
                              id={`stk-${item.id}`}
                              type="number"
                              min={0}
                              value={val}
                              onChange={(e) =>
                                setDraftStock((prev) => ({
                                  ...prev,
                                  [item.id]: Math.max(
                                    0,
                                    Number(e.target.value)
                                  ),
                                }))
                              }
                              className="input-field font-num pr-14 text-center text-base font-extrabold"
                            />
                            <span className="font-num pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs font-bold text-[var(--ink-muted)]">
                              {item.unit}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => adjustDraftStock(item, 1)}
                            aria-label={`Tambah stok ${item.itemName}`}
                            className="btn-secondary min-w-[48px] px-3 font-num text-base font-extrabold"
                          >
                            +
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <button
                  type="submit"
                  disabled={isPending}
                  className="btn-primary min-h-[52px] w-full"
                >
                  {isPending
                    ? "Menyimpan Opname..."
                    : "Simpan Opname & Buat Draf PO Otomatis"}
                </button>
              </div>
            </form>
          )}

          {/* Daftar Riwayat PO Cabang */}
          <section className="ticket-surface space-y-3 p-4 sm:p-5">
            <h2 className="text-base font-extrabold">
              Status Purchase Order Cabang ({branchPos.length})
            </h2>
            {branchPos.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)]">
                Belum ada permintaan pembelian bahan baku untuk cabang ini.
              </p>
            ) : (
              <ul className="space-y-3">
                {branchPos.map((po) => (
                  <li
                    key={po.id}
                    className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-num text-sm font-extrabold">
                        {po.poCode}
                      </span>
                      <span
                        className={`font-num rounded border px-2 py-0.5 font-bold ${
                          po.status === "auto_approved" ||
                          po.status === "approved"
                            ? "sla-safe"
                            : po.status === "pending_owner"
                              ? "sla-warn"
                              : "sla-crit"
                        }`}
                      >
                        {po.status === "auto_approved"
                          ? "Disetujui Cabang (<= Plafon)"
                          : po.status === "pending_owner"
                            ? "Menunggu Persetujuan Pemilik"
                            : po.status === "approved"
                              ? "Disetujui Pemilik & Direstok"
                              : "Ditolak"}
                      </span>
                    </div>
                    <ul className="mt-2 space-y-1 text-[var(--ink-muted)]">
                      {po.items.map((line) => (
                        <li
                          key={line.itemId}
                          className="flex justify-between gap-2"
                        >
                          <span>
                            {line.itemName} ({line.orderQty} {line.unit})
                          </span>
                          <span className="font-num font-semibold text-[var(--ink)]">
                            {formatRupiah(line.subtotal)}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <div className="ticket-perforation mt-2.5 flex justify-between pt-2 font-bold">
                      <span>Total Estimasi</span>
                      <span className="font-num text-sm">
                        {formatRupiah(po.totalEstimatedCost)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* Konten Tab 3: Pencatatan Waste 3 Ketukan */}
      {tab === "waste" && (
        <div className="space-y-5">
          {branchInventory.length === 0 ? (
            <section className="ticket-surface space-y-3 p-6 text-center">
              <h2 className="text-base font-extrabold">
                Belum ada bahan inventaris untuk dicatat sebagai waste
              </h2>
              <button
                type="button"
                onClick={handleInitEmptyStock}
                className="btn-primary text-sm"
              >
                Siapkan Daftar Bahan Kritis
              </button>
            </section>
          ) : (
            <form
              onSubmit={handleWasteSubmit}
              className="ticket-elevated space-y-4 p-4 sm:p-5"
            >
              <div>
                <h2 className="text-base font-extrabold">
                  Log Susut Bahan Baku Cepat (&lt; 30 Detik)
                </h2>
                <p className="text-xs text-[var(--ink-muted)]">
                  Target 60 hari: menekan waste dari 7-12% menjadi &lt;= 4% di
                  seluruh cabang.
                </p>
              </div>

              <fieldset className="space-y-1.5">
                <legend className="text-xs font-bold">
                  1. Pilih Bahan Terbuang
                </legend>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {branchInventory.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={wasteItemId === item.id}
                      onClick={() => setWasteItemId(item.id)}
                      className={`min-h-[46px] rounded-lg border-[1.5px] px-3 py-2 text-left text-xs font-bold ${
                        wasteItemId === item.id
                          ? "border-[var(--border-strong)] bg-[var(--accent)] text-[var(--accent-fg)]"
                          : "border-[var(--border)] bg-[var(--bg)] text-[var(--ink)]"
                      }`}
                    >
                      <div>{item.itemName}</div>
                      <div className="font-num text-[11px] opacity-85">
                        Sisa: {item.currentStock} {item.unit}
                      </div>
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset className="space-y-1.5">
                <legend className="text-xs font-bold">
                  2. Kategori Penyebab
                </legend>
                <div className="flex flex-wrap gap-2">
                  {WASTE_REASONS.map((r) => (
                    <button
                      key={r.value}
                      type="button"
                      aria-pressed={wasteReason === r.value}
                      onClick={() => setWasteReason(r.value)}
                      className={`min-h-[44px] rounded-lg border-[1.5px] px-3 py-1.5 text-xs font-bold ${
                        wasteReason === r.value
                          ? "border-[var(--border-strong)] bg-[var(--accent)] text-[var(--accent-fg)]"
                          : "border-[var(--border)] bg-[var(--bg)] text-[var(--ink)]"
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </fieldset>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="waste-qty"
                    className="mb-1 block text-xs font-bold"
                  >
                    3. Jumlah Terbuang ({selectedWasteItem?.unit || "unit"})
                  </label>
                  <input
                    id="waste-qty"
                    type="number"
                    min={1}
                    required
                    value={wasteQty}
                    onChange={(e) => setWasteQty(e.target.value)}
                    className="input-field font-num text-base font-extrabold"
                  />
                  <div className="mt-2 flex gap-2">
                    {presetQuantities.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setWasteQty(String(preset))}
                        className="btn-secondary min-h-[38px] flex-1 px-2 py-1 font-num text-xs"
                      >
                        {preset} {selectedWasteItem?.unit}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="waste-notes"
                    className="mb-1 block text-xs font-bold"
                  >
                    Keterangan Singkat (Opsional)
                  </label>
                  <input
                    id="waste-notes"
                    type="text"
                    value={wasteNotes}
                    onChange={(e) => setWasteNotes(e.target.value)}
                    placeholder="Contoh: Salah baca susu oat meja 04"
                    className="input-field text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isPending}
                className="btn-primary min-h-[52px] w-full"
              >
                {isPending ? "Menyimpan..." : "Catat Susut Bahan Sekarang"}
              </button>
            </form>
          )}

          <section className="ticket-surface space-y-3 p-4 sm:p-5">
            <h2 className="text-base font-extrabold">
              Riwayat Log Waste Cabang ({branchWastes.length})
            </h2>
            {branchWastes.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)]">
                Belum ada catatan bahan terbuang di cabang ini.
              </p>
            ) : (
              <ul className="space-y-2.5 text-xs">
                {branchWastes.map((w) => (
                  <li
                    key={w.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3"
                  >
                    <div>
                      <p className="font-bold text-[var(--ink)]">
                        {w.itemName} •{" "}
                        <span className="font-num">
                          {w.quantity} {w.unit}
                        </span>
                      </p>
                      <p className="text-[var(--ink-muted)]">
                        Alasan: {w.reason.replace("_", " ")} •{" "}
                        {w.reportedByName}
                        {w.notes ? ` (${w.notes})` : ""}
                      </p>
                    </div>
                    <span className="font-num font-extrabold text-[var(--sla-crit-fg)]">
                      -{formatRupiah(w.estimatedLossRp)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* Konten Tab 4: Semua Umpan Balik & Komplain Pelanggan */}
      {tab === "complaints" && (
        <section className="ticket-surface space-y-4 p-4 sm:p-5">
          <div>
            <h2 className="text-base font-extrabold">
              Umpan Balik &amp; Eskalasi Pelanggan ({branchFeedbacks.length})
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Setiap klaim QR dengan rating rasa atau kecepatan &lt;= 3 bintang
              otomatis memicu tiket tindak lanjut di sini.
            </p>
          </div>

          {branchFeedbacks.length === 0 ? (
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-6 text-center text-sm text-[var(--ink-muted)]">
              Belum ada survei 10 detik masuk pada cabang ini. Cetak dan klaim
              tiket QR struk dengan rating &lt;= 3 untuk menguji eskalasi.
            </div>
          ) : (
            <ul className="space-y-3">
              {branchFeedbacks.map((fb) => (
                <li
                  key={fb.id}
                  className="rounded-lg border-[1.5px] border-[var(--border)] bg-[var(--bg)] p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-num font-extrabold">
                      {fb.phoneMasked}
                    </span>
                    <span
                      className={`font-num rounded border px-2 py-0.5 font-bold ${
                        fb.isResolved ? "sla-safe" : "sla-crit"
                      }`}
                    >
                      {fb.isResolved
                        ? `Selesai (${fb.resolvedByName || "Ditangani"})`
                        : "Belum Ditangani"}
                    </span>
                  </div>
                  <div className="font-num mt-2 flex gap-4 font-bold">
                    <span>Rasa: {fb.tasteRating}/5</span>
                    <span>Kecepatan: {fb.speedRating}/5</span>
                  </div>
                  {fb.comment && (
                    <p className="mt-2 text-sm text-[var(--ink)]">
                      &ldquo;{fb.comment}&rdquo;
                    </p>
                  )}
                  {!fb.isResolved && (
                    <div className="mt-3">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleResolveAlert(fb.id)}
                        className="btn-primary text-xs"
                      >
                        Tandai Sudah Ditindaklanjuti
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Fixed Bottom Navigation untuk Mobile (4 Tab sesuai docs/design.md 2.2.B) */}
      <nav
        aria-label="Navigasi bawah kepala shift"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        className="fixed right-0 bottom-0 left-0 z-40 border-t-2 border-[var(--border-strong)] bg-[var(--surface)] px-2 py-1.5 md:hidden"
      >
        <div role="tablist" className="mx-auto grid max-w-lg grid-cols-4 gap-1.5">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`relative flex min-h-[48px] flex-col items-center justify-center rounded-lg px-1.5 py-1 text-xs font-extrabold ${
                tab === t.id
                  ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                  : "text-[var(--ink)]"
              }`}
            >
              <span>{t.label}</span>
              {t.badge !== undefined && (
                <span className="font-num mt-0.5 rounded-full border border-current px-1.5 text-[10px]">
                  {t.badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
