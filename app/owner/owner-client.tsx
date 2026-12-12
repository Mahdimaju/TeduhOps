"use client";

import { useState, useTransition } from "react";
import {
  approvePurchaseOrder,
  saveLoyaltyConfigAction,
  saveRecipeAction,
} from "@/app/actions";
import { useRealtimeRefresh } from "@/app/components/use-realtime-refresh";
import type {
  BranchKpiSummary,
  LoyaltyConfig,
  PurchaseOrder,
  Recipe,
  WeeklyTrendPoint,
} from "@/lib/types";

interface OwnerClientProps {
  datasetMode: "simulation" | "empty";
  revision: number;
  branchSummaries: BranchKpiSummary[];
  purchaseOrders: PurchaseOrder[];
  weeklyTrends: WeeklyTrendPoint[];
  recipes: Recipe[];
  loyaltyConfig: LoyaltyConfig;
}

function formatRupiah(num: number): string {
  return `Rp${Math.round(num).toLocaleString("id-ID")}`;
}

export function OwnerClient({
  datasetMode,
  revision,
  branchSummaries,
  purchaseOrders,
  weeklyTrends,
  recipes,
  loyaltyConfig,
}: OwnerClientProps) {
  const { liveStatus } = useRealtimeRefresh(revision);
  const [ownerPanel, setOwnerPanel] = useState<"none" | "recipe" | "loyalty">(
    "none"
  );

  // Master recipe editor state
  const [editingRecipeId, setEditingRecipeId] = useState<string>("");
  const [menuName, setMenuName] = useState("");
  const [category, setCategory] = useState<Recipe["category"]>("Espresso Based");
  const [brewTempC, setBrewTempC] = useState("93");
  const [iceType, setIceType] = useState("Cube Ice 120g");
  const [ingredientsText, setIngredientsText] = useState(
    "Double Espresso: 36g\nSusu Segar: 130ml\nGula Aren: 20ml"
  );
  const [stepsText, setStepsText] = useState(
    "1. Tuang gula aren dan es batu ke cup.\n2. Tambahkan susu dingin lalu tuang espresso."
  );

  // Loyalty rule state
  const [stampsRequired, setStampsRequired] = useState(
    String(loyaltyConfig.stampsRequired)
  );
  const [firstBonus, setFirstBonus] = useState(
    String(loyaltyConfig.firstScanBonusStamps)
  );
  const [rewardLabel, setRewardLabel] = useState(loyaltyConfig.rewardLabel);

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const pendingOwnerPos = purchaseOrders.filter(
    (p) => p.status === "pending_owner"
  );

  function handlePoDecision(poId: string, decision: "approved" | "rejected") {
    setErrorMsg(null);
    startTransition(async () => {
      const res = await approvePurchaseOrder(poId, decision);
      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
      setStatusMsg(
        decision === "approved"
          ? `${res.po.poCode} disetujui dan stok cabang telah diperbarui.`
          : `${res.po.poCode} ditolak.`
      );
    });
  }

  function loadRecipeForEdit(rcp: Recipe) {
    setEditingRecipeId(rcp.id);
    setMenuName(rcp.menuName);
    setCategory(rcp.category);
    setBrewTempC(String(rcp.brewTempC));
    setIceType(rcp.iceType);
    setIngredientsText(
      rcp.ingredients.map((i) => `${i.item}: ${i.qty}`).join("\n")
    );
    setStepsText(rcp.stepsText);
    setOwnerPanel("recipe");
  }

  function handleSaveRecipe(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    startTransition(async () => {
      const res = await saveRecipeAction({
        id: editingRecipeId || undefined,
        menuName,
        category,
        brewTempC: Number(brewTempC),
        iceType,
        ingredientsText,
        stepsText,
      });
      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
      setStatusMsg(
        `Master resep "${res.recipe.menuName}" (v${res.recipe.version}) tersimpan ke seluruh tablet bar.`
      );
      setEditingRecipeId("");
      setMenuName("");
      setOwnerPanel("none");
    });
  }

  function handleSaveLoyalty(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    startTransition(async () => {
      const res = await saveLoyaltyConfigAction({
        stampsRequired: Number(stampsRequired),
        firstScanBonusStamps: Number(firstBonus),
        rewardLabel,
      });
      setStatusMsg(
        `Aturan loyalitas diperbarui: ${res.config.stampsRequired} stempel = ${res.config.rewardLabel}.`
      );
      setOwnerPanel("none");
    });
  }

  // SVG chart coordinates for 8-week trend
  const chartW = 640;
  const chartH = 210;
  const padX = 48;
  const padY = 24;
  const maxVal = 15;

  const waitPoints = weeklyTrends
    .map((pt, i) => {
      const x =
        padX +
        (i / Math.max(1, weeklyTrends.length - 1)) * (chartW - padX * 2);
      const y =
        chartH - padY - (Math.min(maxVal, pt.avgWaitMin) / maxVal) * (chartH - padY * 2);
      return `${x},${y}`;
    })
    .join(" ");

  const wastePoints = weeklyTrends
    .map((pt, i) => {
      const x =
        padX +
        (i / Math.max(1, weeklyTrends.length - 1)) * (chartW - padX * 2);
      const y =
        chartH - padY - (Math.min(maxVal, pt.wastePct) / maxVal) * (chartH - padY * 2);
      return `${x},${y}`;
    })
    .join(" ");

  const targetLineY =
    chartH - padY - (5 / maxVal) * (chartH - padY * 2);

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-6 sm:px-6 sm:py-8">
      {/* Header Komando Pemilik */}
      <section className="ticket-surface flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold">
              Komando Multi-Cabang Kopi Teduh
            </h1>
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
              {liveStatus === "connected" ? "Sinkron 3 Cabang" : "Offline"}
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--ink-muted)] sm:text-sm">
            Pantau pencapaian target 60 hari di tiga lokasi dan setujui PO bahan
            baku di atas plafon cabang Rp1.000.000 dalam satu ketukan.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() =>
              setOwnerPanel((p) => (p === "recipe" ? "none" : "recipe"))
            }
            className="btn-secondary text-xs sm:text-sm"
          >
            {ownerPanel === "recipe" ? "Tutup Form Resep" : "Kelola Master Resep"}
          </button>
          <button
            type="button"
            onClick={() =>
              setOwnerPanel((p) => (p === "loyalty" ? "none" : "loyalty"))
            }
            className="btn-secondary text-xs sm:text-sm"
          >
            {ownerPanel === "loyalty"
              ? "Tutup Aturan Stempel"
              : "Aturan Stempel QR"}
          </button>
        </div>
      </section>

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

      {/* Panel Editor Master Resep / Loyalitas */}
      {ownerPanel === "recipe" && (
        <section className="ticket-elevated space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold">
              {editingRecipeId
                ? "Perbarui Master Resep SOP"
                : "Tambah Master Resep Baru (Sinkron 3 Cabang)"}
            </h2>
            {editingRecipeId && (
              <button
                type="button"
                onClick={() => {
                  setEditingRecipeId("");
                  setMenuName("");
                }}
                className="text-xs font-bold text-[var(--accent)] underline"
              >
                Batal Edit (Buat Baru)
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {recipes.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => loadRecipeForEdit(r)}
                className="btn-secondary min-h-[38px] px-3 py-1 text-xs"
              >
                Edit: {r.menuName} (v{r.version})
              </button>
            ))}
          </div>

          <form
            onSubmit={handleSaveRecipe}
            className="ticket-perforation grid grid-cols-1 gap-4 pt-4 sm:grid-cols-2"
          >
            <div>
              <label
                htmlFor="own-rcp-name"
                className="mb-1 block text-xs font-bold"
              >
                Nama Menu
              </label>
              <input
                id="own-rcp-name"
                type="text"
                required
                value={menuName}
                onChange={(e) => setMenuName(e.target.value)}
                placeholder="Contoh: Es Kopi Susu Gula Kelapa"
                className="input-field text-sm"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label
                  htmlFor="own-rcp-cat"
                  className="mb-1 block text-xs font-bold"
                >
                  Kategori
                </label>
                <select
                  id="own-rcp-cat"
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as Recipe["category"])
                  }
                  className="input-field text-sm"
                >
                  <option value="Espresso Based">Espresso Based</option>
                  <option value="Manual Brew">Manual Brew</option>
                  <option value="Non-Coffee">Non-Coffee</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="own-rcp-temp"
                  className="mb-1 block text-xs font-bold"
                >
                  Suhu (°C)
                </label>
                <input
                  id="own-rcp-temp"
                  type="number"
                  value={brewTempC}
                  onChange={(e) => setBrewTempC(e.target.value)}
                  className="input-field font-num text-sm"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="own-rcp-ing"
                className="mb-1 block text-xs font-bold"
              >
                Takaran Bahan (Format per baris: Nama Bahan: Gramasi)
              </label>
              <textarea
                id="own-rcp-ing"
                rows={4}
                required
                value={ingredientsText}
                onChange={(e) => setIngredientsText(e.target.value)}
                className="input-field font-num text-xs"
              />
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="own-rcp-ice"
                  className="mb-1 block text-xs font-bold"
                >
                  Standar Es / Penyajian
                </label>
                <input
                  id="own-rcp-ice"
                  type="text"
                  value={iceType}
                  onChange={(e) => setIceType(e.target.value)}
                  className="input-field text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="own-rcp-steps"
                  className="mb-1 block text-xs font-bold"
                >
                  Langkah Penyajian Standar
                </label>
                <textarea
                  id="own-rcp-steps"
                  rows={3}
                  required
                  value={stepsText}
                  onChange={(e) => setStepsText(e.target.value)}
                  className="input-field text-xs"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={isPending}
                className="btn-primary"
              >
                {isPending
                  ? "Menyimpan Resep..."
                  : "Terbitkan Master Resep ke 3 Cabang"}
              </button>
            </div>
          </form>
        </section>
      )}

      {ownerPanel === "loyalty" && (
        <section className="ticket-elevated space-y-4 p-5">
          <h2 className="text-lg font-extrabold">
            Pengaturan Program Stempel QR Pelanggan
          </h2>
          <form
            onSubmit={handleSaveLoyalty}
            className="grid grid-cols-1 gap-4 sm:grid-cols-3"
          >
            <div>
              <label
                htmlFor="loy-req"
                className="mb-1 block text-xs font-bold"
              >
                Jumlah Stempel Hadiah
              </label>
              <input
                id="loy-req"
                type="number"
                min={2}
                max={12}
                value={stampsRequired}
                onChange={(e) => setStampsRequired(e.target.value)}
                className="input-field font-num font-bold"
              />
            </div>
            <div>
              <label
                htmlFor="loy-bonus"
                className="mb-1 block text-xs font-bold"
              >
                Bonus Tambahan Pendaftaran Pertama
              </label>
              <input
                id="loy-bonus"
                type="number"
                min={0}
                max={3}
                value={firstBonus}
                onChange={(e) => setFirstBonus(e.target.value)}
                className="input-field font-num font-bold"
              />
            </div>
            <div>
              <label
                htmlFor="loy-reward"
                className="mb-1 block text-xs font-bold"
              >
                Nama Hadiah Penukaran
              </label>
              <input
                id="loy-reward"
                type="text"
                value={rewardLabel}
                onChange={(e) => setRewardLabel(e.target.value)}
                className="input-field text-sm"
              />
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={isPending}
                className="btn-primary"
              >
                Simpan Aturan Loyalitas
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Keputusan 1: Antrean Persetujuan PO 1-Klik (> Plafon Cabang) */}
      <section aria-labelledby="heading-po-queue" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="heading-po-queue" className="text-xl font-extrabold">
            Antrean Persetujuan Purchase Order (&gt; Rp1.000.000)
          </h2>
          <span
            className={`font-num rounded border px-2.5 py-1 text-xs font-bold ${
              pendingOwnerPos.length > 0 ? "sla-warn" : "sla-safe"
            }`}
          >
            {pendingOwnerPos.length} menunggu keputusan
          </span>
        </div>

        {pendingOwnerPos.length === 0 ? (
          <div className="ticket-surface p-5 text-sm text-[var(--ink-muted)]">
            Tidak ada draf PO di atas plafon cabang yang menunggu persetujuan.
            PO rutin &lt;= Rp1.000.000 telah didelegasikan otomatis ke kepala
            shift.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {pendingOwnerPos.map((po) => {
              const branchName =
                branchSummaries.find((b) => b.branch.id === po.branchId)?.branch
                  .name || po.branchId;
              return (
                <article
                  key={po.id}
                  className="ticket-elevated flex flex-col justify-between gap-4 p-5"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-num text-base font-extrabold">
                        {po.poCode}
                      </span>
                      <span className="font-num text-lg font-extrabold text-[var(--accent)]">
                        {formatRupiah(po.totalEstimatedCost)}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--ink-muted)]">
                      {branchName} • Diajukan oleh {po.requestedByName}
                    </p>
                    <ul className="divide-y divide-[var(--border)]/40 rounded border border-[var(--border)]/60 bg-[var(--bg)] px-3 py-1.5 text-xs">
                      {po.items.map((line) => (
                        <li
                          key={line.itemId}
                          className="flex justify-between gap-2 py-1"
                        >
                          <span>
                            {line.itemName} ({line.orderQty} {line.unit})
                          </span>
                          <span className="font-num font-bold">
                            {formatRupiah(line.subtotal)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex gap-3">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handlePoDecision(po.id, "approved")}
                      className="btn-primary flex-1 text-sm"
                    >
                      Setujui &amp; Restok (1-Klik)
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handlePoDecision(po.id, "rejected")}
                      className="btn-secondary text-sm"
                    >
                      Tolak
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Keputusan 2: Komparasi 3 Cabang Berdampingan (FR-E1) */}
      <section aria-labelledby="heading-branch-compare" className="space-y-3">
        <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-end">
          <h2 id="heading-branch-compare" className="text-xl font-extrabold">
            Perbandingan Kinerja Tiga Cabang Hari Ini
          </h2>
          <span className="text-xs text-[var(--ink-muted)]">
            Indikator dibandingkan langsung terhadap target MVP 60 hari
          </span>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {branchSummaries.map((s) => {
            const waitOk =
              s.avgWaitMinutes !== null &&
              s.avgWaitMinutes <= s.branch.targetWaitMin;
            const wasteOk = s.wastePct <= 4;
            const calOk = s.calibrationCompliancePct >= 95;

            return (
              <article
                key={s.branch.id}
                className="ticket-surface flex flex-col justify-between space-y-4 p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-extrabold">
                        {s.branch.shortName}
                      </h3>
                      <p className="text-xs text-[var(--ink-muted)]">
                        {s.branch.address}
                      </p>
                    </div>
                    <span
                      className={`font-num rounded border px-2 py-0.5 text-xs font-bold ${
                        s.unresolvedComplaintsCount === 0
                          ? "sla-safe"
                          : "sla-crit"
                      }`}
                    >
                      {s.unresolvedComplaintsCount === 0
                        ? "0 Komplain"
                        : `${s.unresolvedComplaintsCount} Komplain`}
                    </span>
                  </div>

                  <dl className="ticket-perforation mt-4 grid grid-cols-2 gap-3 pt-4 text-xs">
                    <div className="rounded-lg border border-[var(--border)]/60 bg-[var(--bg)] p-3">
                      <dt className="text-[var(--ink-muted)]">
                        Waktu Tunggu (Target &lt;={s.branch.targetWaitMin}m)
                      </dt>
                      <dd className="font-num mt-1 text-xl font-extrabold">
                        {s.avgWaitMinutes !== null
                          ? `${s.avgWaitMinutes} mnt`
                          : "Belum ada"}
                      </dd>
                      <p
                        className={`font-num mt-0.5 text-[11px] font-bold ${
                          s.avgWaitMinutes === null
                            ? "text-[var(--ink-muted)]"
                            : waitOk
                              ? "text-[var(--sla-safe-fg)]"
                              : "text-[var(--sla-warn-fg)]"
                        }`}
                      >
                        Baseline: {s.branch.baselineWaitLabel}
                      </p>
                    </div>

                    <div className="rounded-lg border border-[var(--border)]/60 bg-[var(--bg)] p-3">
                      <dt className="text-[var(--ink-muted)]">
                        Susut Waste (Target &lt;=4%)
                      </dt>
                      <dd className="font-num mt-1 text-xl font-extrabold">
                        {s.wastePct}%
                      </dd>
                      <p
                        className={`font-num mt-0.5 text-[11px] font-bold ${
                          wasteOk
                            ? "text-[var(--sla-safe-fg)]"
                            : "text-[var(--sla-crit-fg)]"
                        }`}
                      >
                        Rugi: {formatRupiah(s.wasteLossRp)}
                      </p>
                    </div>

                    <div className="rounded-lg border border-[var(--border)]/60 bg-[var(--bg)] p-3">
                      <dt className="text-[var(--ink-muted)]">
                        Kalibrasi Shift (&gt;=95%)
                      </dt>
                      <dd className="font-num mt-1 text-xl font-extrabold">
                        {s.calibratedShiftsToday > 0
                          ? `${s.calibrationCompliancePct}%`
                          : "0%"}
                      </dd>
                      <p
                        className={`font-num mt-0.5 text-[11px] font-bold ${
                          calOk
                            ? "text-[var(--sla-safe-fg)]"
                            : "text-[var(--sla-crit-fg)]"
                        }`}
                      >
                        {s.calibratedShiftsToday} log tercatat
                      </p>
                    </div>

                    <div className="rounded-lg border border-[var(--border)]/60 bg-[var(--bg)] p-3">
                      <dt className="text-[var(--ink-muted)]">
                        Retensi &amp; Rating (&gt;=4.6)
                      </dt>
                      <dd className="font-num mt-1 text-xl font-extrabold">
                        {s.avgRating !== null ? `${s.avgRating}/5` : "-"}
                      </dd>
                      <p className="font-num mt-0.5 text-[11px] font-bold text-[var(--ink-muted)]">
                        {s.dailyStampsIssued} stempel • Repeat ~
                        {s.repeatOrderPct}%
                      </p>
                    </div>
                  </dl>
                </div>

                <div className="flex items-center justify-between rounded border border-[var(--border)]/60 bg-[var(--bg-subtle)] px-3 py-2 text-xs">
                  <span>Bahan di bawah par-level</span>
                  <span
                    className={`font-num font-extrabold ${
                      s.lowStockCount > 0
                        ? "text-[var(--sla-crit-fg)]"
                        : "text-[var(--sla-safe-fg)]"
                    }`}
                  >
                    {s.lowStockCount} item
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Keputusan 3: Grafik Tren 8 Minggu dengan Pertanyaan Eksplisit (FR-E2) */}
      <section className="ticket-surface space-y-4 p-5">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-lg font-extrabold sm:text-xl">
              Apakah waktu tunggu bar dan susut bahan turun menuju target 60
              hari?
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Progres mingguan rata-rata gabungan 3 cabang dibandingkan garis
              target 5 menit &amp; 4% waste.
            </p>
          </div>
          <div className="font-num flex flex-wrap gap-4 text-xs font-bold">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-5 bg-[var(--accent)]" />
              Waktu Tunggu (menit)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-5 border-t-2 border-dashed border-[var(--ink)]" />
              Waste (%)
            </span>
          </div>
        </div>

        {weeklyTrends.length === 0 ? (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-6 text-center text-sm text-[var(--ink-muted)]">
            Belum ada seri tren mingguan pada mode data kosong. Aktifkan data
            simulasi di Portal untuk meninjau proyeksi 6 minggu menuju target.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="overflow-x-auto">
              <svg
                width={chartW}
                height={chartH}
                viewBox={`0 0 ${chartW} ${chartH}`}
                role="img"
                aria-labelledby="trend-chart-title trend-chart-desc"
                className="h-auto w-full min-w-[480px] rounded-lg border border-[var(--border)]/60 bg-[var(--bg)]"
              >
                <title id="trend-chart-title">
                  Tren penurunan waktu tunggu dan persentase waste selama 6
                  minggu
                </title>
                <desc id="trend-chart-desc">
                  Waktu tunggu turun dari 12.8 menit di minggu 1 menjadi 5.2
                  menit di minggu 6, sedangkan waste turun dari 10.3 persen
                  menjadi 3.9 persen.
                </desc>

                {/* Garis target <= 5 menit */}
                <line
                  x1={padX}
                  y1={targetLineY}
                  x2={chartW - padX}
                  y2={targetLineY}
                  stroke="var(--sla-safe-border)"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
                <text
                  x={chartW - padX}
                  y={targetLineY - 6}
                  textAnchor="end"
                  fontSize="11"
                  fontWeight="700"
                  fill="var(--sla-safe-fg)"
                >
                  Batas Target 5 mnt / 4%
                </text>

                {/* Seri Waste (%) - garis putus-putus */}
                <polyline
                  fill="none"
                  stroke="var(--ink)"
                  strokeWidth="2.5"
                  strokeDasharray="6 4"
                  points={wastePoints}
                />

                {/* Seri Waktu Tunggu (menit) - garis utuh aksen */}
                <polyline
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="3"
                  points={waitPoints}
                />

                {weeklyTrends.map((pt, i) => {
                  const x =
                    padX +
                    (i / Math.max(1, weeklyTrends.length - 1)) *
                      (chartW - padX * 2);
                  const yWait =
                    chartH -
                    padY -
                    (Math.min(maxVal, pt.avgWaitMin) / maxVal) *
                      (chartH - padY * 2);
                  const yWaste =
                    chartH -
                    padY -
                    (Math.min(maxVal, pt.wastePct) / maxVal) *
                      (chartH - padY * 2);
                  return (
                    <g key={pt.weekLabel}>
                      <circle
                        cx={x}
                        cy={yWait}
                        r="4.5"
                        fill="var(--accent)"
                        stroke="var(--surface)"
                        strokeWidth="1.5"
                      />
                      <rect
                        x={x - 3.5}
                        y={yWaste - 3.5}
                        width="7"
                        height="7"
                        fill="var(--ink)"
                      />
                      <text
                        x={x}
                        y={chartH - 6}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        fill="var(--ink)"
                      >
                        {pt.weekLabel.split(" ")[0]}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--bg-subtle)] font-bold">
                    <th scope="col" className="px-3 py-2">
                      Minggu Evaluasi
                    </th>
                    <th scope="col" className="px-3 py-2">
                      Rata-Rata Tunggu
                    </th>
                    <th scope="col" className="px-3 py-2">
                      Susut Waste
                    </th>
                    <th scope="col" className="px-3 py-2">
                      Kepatuhan Kalibrasi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]/40 font-num">
                  {weeklyTrends.map((pt) => (
                    <tr key={pt.weekLabel}>
                      <td className="px-3 py-2 font-bold">{pt.weekLabel}</td>
                      <td className="px-3 py-2">{pt.avgWaitMin} menit</td>
                      <td className="px-3 py-2">{pt.wastePct}%</td>
                      <td className="px-3 py-2">{pt.calibrationPct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
