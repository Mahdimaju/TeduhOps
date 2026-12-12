"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import {
  createBarOrderAction,
  createCalibrationLog,
  setActiveBranchAndRole,
  submitBaristaQuizAction,
  updateOrderStatus,
} from "@/app/actions";
import { QrMatrixSvg } from "@/app/components/qr-matrix";
import { useRealtimeRefresh } from "@/app/components/use-realtime-refresh";
import type {
  BaristaQuizAttempt,
  BarOrder,
  Branch,
  CalibrationLog,
  QrToken,
  Recipe,
  ShiftName,
} from "@/lib/types";

interface BarClientProps {
  datasetMode: "simulation" | "empty";
  revision: number;
  branches: Branch[];
  initialBranchId: string;
  initialStaffName: string;
  orders: BarOrder[];
  recipes: Recipe[];
  calibrationLogs: CalibrationLog[];
  quizAttempts: BaristaQuizAttempt[];
}

const SOP_QUIZ_QUESTIONS = [
  {
    id: "q1",
    question: "Berapa target waktu ekstraksi standar Double Ristretto Es Kopi Susu Teduh?",
    options: ["15-18 detik", "27-30 detik (yield 36g dari dose 18.5g)", "45-50 detik"],
    correctIndex: 1,
  },
  {
    id: "q2",
    question: "Kapan indikator SLA pada tiket antrean layar bar berubah menjadi Merah (Kritis)?",
    options: ["Lebih dari 5 menit sejak pesanan masuk", "Setelah 10 menit", "Saat lewat 2 menit"],
    correctIndex: 0,
  },
  {
    id: "q3",
    question: "Berapa batas suhu maksimum steam susu segar untuk Hot Caffe Latte agar tidak gosong?",
    options: ["62°C (rentang ideal 58-62°C)", "85°C hingga mendidih", "40°C suam kuku"],
    correctIndex: 0,
  },
  {
    id: "q4",
    question: "Bagaimana urutan pengerjaan tiket pesanan pada Web Bar Display System?",
    options: ["Menu termahal didahulukan", "FIFO (First-In First-Out) sesuai waktu masuk", "Pesanan takeaway selalu terakhir"],
    correctIndex: 1,
  },
  {
    id: "q5",
    question: "Apa fungsi kalibrasi awal shift sebelum bar dibuka?",
    options: [
      "Mencatat dose, yield, waktu detik, dan uji rasa agar ekstraksi konsisten >= 95% shift",
      "Menghitung gaji lembur barista",
      "Mengganti seluruh menu harian",
    ],
    correctIndex: 0,
  },
  {
    id: "q6",
    question: "Mengapa kode QR stempel loyalitas dicetak unik per transaksi dengan masa aktif 15 menit?",
    options: [
      "Agar satu struk hanya bisa diklaim satu kali dan mencegah kecurangan pemindaian ulang",
      "Agar pelanggan wajib mengunduh aplikasi Play Store",
      "Untuk menggantikan pembayaran tunai",
    ],
    correctIndex: 0,
  },
];

function formatDuration(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getSlaTier(elapsedSec: number) {
  const mins = elapsedSec / 60;
  if (mins <= 3) {
    return {
      className: "sla-safe",
      label: "0-3 mnt • Aman",
    };
  }
  if (mins <= 5) {
    return {
      className: "sla-warn",
      label: ">3-5 mnt • Waspada",
    };
  }
  return {
    className: "sla-crit",
    label: ">5 mnt • Lewat SLA",
  };
}

export function BarClient({
  datasetMode,
  revision,
  branches,
  initialBranchId,
  initialStaffName,
  orders,
  recipes: serverRecipes,
  calibrationLogs,
  quizAttempts,
}: BarClientProps) {
  const { liveStatus } = useRealtimeRefresh(revision);
  const [branchId, setBranchId] = useState(initialBranchId);
  const [queueFilter, setQueueFilter] = useState<"active" | "completed">(
    "active"
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [timerPaused, setTimerPaused] = useState(false);

  // Offline SOP Recipe cache fallback (FR-A1 & NFR Offline-Friendly)
  const [recipes, setRecipes] = useState<Recipe[]>(serverRecipes);
  const [recipeSource, setRecipeSource] = useState<"server" | "offline-cache">(
    "server"
  );

  // Slide-over drawers
  const [activeDrawer, setActiveDrawer] = useState<
    null | "sop" | "calibration" | "new-order"
  >(null);
  const [sopTab, setSopTab] = useState<"recipes" | "quiz">("recipes");
  const [recipeQuery, setRecipeQuery] = useState("");
  const [recipeCategory, setRecipeCategory] = useState<string>("ALL");

  // Calibration form state (FR-A2)
  const [calBarista, setCalBarista] = useState(initialStaffName);
  const [calShift, setCalShift] = useState<ShiftName>("pagi");
  const [calDose, setCalDose] = useState("18.5");
  const [calYield, setCalYield] = useState("37");
  const [calTime, setCalTime] = useState("28");
  const [calNotes, setCalNotes] = useState("Manis seimbang, crema utuh");

  // New Order + QR Ticket state
  const [customerName, setCustomerName] = useState("");
  const [selectedMenu, setSelectedMenu] = useState(
    serverRecipes[0]?.menuName || "Es Kopi Susu Teduh"
  );
  const [selectedQty, setSelectedQty] = useState(1);
  const [selectedNotes, setSelectedNotes] = useState("");
  const [lastCreatedQr, setLastCreatedQr] = useState<QrToken | null>(null);

  // Quiz state (FR-A3)
  const [quizName, setQuizName] = useState(initialStaffName);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});

  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (serverRecipes.length > 0) {
      setRecipes(serverRecipes);
      setRecipeSource("server");
      try {
        window.localStorage.setItem(
          "teduhops-offline-recipes",
          JSON.stringify(serverRecipes)
        );
      } catch {
        // Storage quota full
      }
    } else {
      try {
        const cached = window.localStorage.getItem("teduhops-offline-recipes");
        if (cached) {
          setRecipes(JSON.parse(cached) as Recipe[]);
          setRecipeSource("offline-cache");
        }
      } catch {
        // Ignore corrupted cache
      }
    }
  }, [serverRecipes]);

  useEffect(() => {
    if (timerPaused) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerPaused]);

  useEffect(() => {
    if (!activeDrawer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveDrawer(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeDrawer]);

  const branchOrders = useMemo(() => {
    const filtered = orders.filter((o) => o.branchId === branchId);
    if (queueFilter === "active") {
      return filtered
        .filter((o) => o.status === "queued" || o.status === "brewing")
        .sort(
          (a, b) =>
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );
    }
    return filtered
      .filter((o) => o.status === "completed")
      .sort(
        (a, b) =>
          new Date(b.completedAt || b.createdAt).getTime() -
          new Date(a.completedAt || a.createdAt).getTime()
      );
  }, [orders, branchId, queueFilter]);

  const branchCalibrations = useMemo(
    () => calibrationLogs.filter((c) => c.branchId === branchId),
    [calibrationLogs, branchId]
  );

  const latestCal = branchCalibrations[0] ?? null;

  const filteredRecipes = useMemo(() => {
    const q = recipeQuery.trim().toLowerCase();
    return recipes.filter((r) => {
      const catOk = recipeCategory === "ALL" || r.category === recipeCategory;
      if (!catOk) return false;
      if (!q) return true;
      return (
        r.menuName.toLowerCase().includes(q) ||
        r.ingredients.some((i) => i.item.toLowerCase().includes(q))
      );
    });
  }, [recipes, recipeQuery, recipeCategory]);

  const branchQuizzes = useMemo(
    () => quizAttempts.filter((q) => q.branchId === branchId),
    [quizAttempts, branchId]
  );

  function handleBranchChange(nextId: string) {
    setBranchId(nextId);
    startTransition(async () => {
      await setActiveBranchAndRole({
        branchId: nextId,
        role: "barista",
        staffName: calBarista,
      });
    });
  }

  function handleAdvanceOrder(order: BarOrder) {
    setErrorBanner(null);
    const nextStatus = order.status === "queued" ? "brewing" : "completed";
    startTransition(async () => {
      const res = await updateOrderStatus(order.id, nextStatus);
      if (!res.ok) {
        setErrorBanner(res.error);
        return;
      }
      setStatusBanner(
        nextStatus === "brewing"
          ? `Tiket ${order.orderCode} mulai diracik.`
          : `Tiket ${order.orderCode} selesai disajikan.`
      );
    });
  }

  function handleOpenRecipeForMenu(menuName: string) {
    setRecipeQuery(menuName);
    setRecipeCategory("ALL");
    setSopTab("recipes");
    setActiveDrawer("sop");
  }

  function handleCalibrationSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorBanner(null);
    startTransition(async () => {
      const res = await createCalibrationLog({
        branchId,
        baristaName: calBarista,
        shiftName: calShift,
        doseG: Number(calDose),
        yieldG: Number(calYield),
        timeSec: Number(calTime),
        tasteNotes: calNotes,
      });
      if (!res.ok) {
        setErrorBanner(res.error);
        return;
      }
      setStatusBanner(
        res.log.isPassed
          ? `Kalibrasi shift ${res.log.shiftName} tercatat LULUS (${res.log.doseG}g -> ${res.log.yieldG}g dalam ${res.log.timeSec} dtk).`
          : `Kalibrasi tercatat PERLU PENYESUAIAN GRINDER (${res.log.doseG}g -> ${res.log.yieldG}g, ${res.log.timeSec} dtk).`
      );
      setActiveDrawer(null);
    });
  }

  function handleNewOrderSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorBanner(null);
    startTransition(async () => {
      const res = await createBarOrderAction({
        branchId,
        customerName: customerName.trim() || "Pelanggan Bar",
        items: [
          {
            menuName: selectedMenu,
            qty: Number(selectedQty),
            notes: selectedNotes.trim() || undefined,
          },
        ],
      });
      if (!res.ok) {
        setErrorBanner(res.error);
        return;
      }
      setLastCreatedQr(res.qrToken);
      setCustomerName("");
      setSelectedNotes("");
      setQueueFilter("active");
      setStatusBanner(
        `Pesanan ${res.order.orderCode} masuk antrean FIFO & struk QR siap dipindai.`
      );
    });
  }

  function handleQuizSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorBanner(null);
    if (Object.keys(quizAnswers).length < SOP_QUIZ_QUESTIONS.length) {
      setErrorBanner("Jawab seluruh 6 soal SOP sebelum mengirim evaluasi.");
      return;
    }
    let score = 0;
    for (const q of SOP_QUIZ_QUESTIONS) {
      if (quizAnswers[q.id] === q.correctIndex) score += 1;
    }
    startTransition(async () => {
      const res = await submitBaristaQuizAction({
        branchId,
        baristaName: quizName,
        score,
        totalQuestions: SOP_QUIZ_QUESTIONS.length,
      });
      if (!res.ok) {
        setErrorBanner(res.error);
        return;
      }
      setStatusBanner(
        res.attempt.passed
          ? `Kuis SOP ${res.attempt.baristaName}: ${score}/${SOP_QUIZ_QUESTIONS.length} (LULUS SIAP BAR).`
          : `Kuis SOP ${res.attempt.baristaName}: ${score}/${SOP_QUIZ_QUESTIONS.length} (Belum lulus, wajib ulangi materi resep).`
      );
      setQuizAnswers({});
    });
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-5 sm:px-6">
      {/* Top Bar Barista */}
      <section className="ticket-surface flex flex-col justify-between gap-4 p-4 lg:flex-row lg:items-center">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-extrabold sm:text-2xl">
              Layar Antrean Bar (FIFO)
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
              {liveStatus === "connected"
                ? "Realtime Aktif"
                : liveStatus === "offline"
                  ? "Offline • Resep Tersimpan"
                  : "Menyambung Ulang..."}
            </span>
          </div>
          <p className="text-xs text-[var(--ink-muted)]">
            Target SLA jam sibuk: hijau 0-3 menit, kuning &gt;3-5 menit, merah
            &gt;5 menit. Ketuk nama menu pada tiket untuk membuka gramasi SOP.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div>
            <label htmlFor="bar-branch-select" className="sr-only">
              Pilih cabang layar bar
            </label>
            <select
              id="bar-branch-select"
              value={branchId}
              onChange={(e) => handleBranchChange(e.target.value)}
              className="input-field py-2 text-sm font-bold"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.shortName}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setActiveDrawer("calibration")}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border-[1.5px] px-3.5 py-2 text-xs font-bold sm:text-sm ${
              latestCal?.isPassed ? "sla-safe" : "sla-crit"
            }`}
          >
            <span>
              {latestCal
                ? `Kalibrasi ${latestCal.shiftName.toUpperCase()}: ${latestCal.doseG}g/${latestCal.yieldG}g (${latestCal.timeSec}s)`
                : "Wajib Kalibrasi Shift"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSopTab("recipes");
              setActiveDrawer("sop");
            }}
            className="btn-secondary text-xs sm:text-sm"
          >
            Kartu Resep &amp; Kuis SOP
          </button>

          <button
            type="button"
            onClick={() => setActiveDrawer("new-order")}
            className="btn-primary text-xs sm:text-sm"
          >
            + Pesanan &amp; QR Struk
          </button>
        </div>
      </section>

      {errorBanner && (
        <div
          role="alert"
          className="sla-crit rounded-lg border-[1.5px] px-4 py-3 text-sm font-semibold"
        >
          {errorBanner}
        </div>
      )}

      {statusBanner && (
        <div
          role="status"
          aria-live="polite"
          className="sla-safe flex flex-wrap items-center justify-between gap-2 rounded-lg border-[1.5px] px-4 py-3 text-sm font-semibold"
        >
          <span>{statusBanner}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Bar Filter Tabs & Timer Pause Control (R-39) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filter status tiket pesanan"
          className="inline-flex rounded-lg border-[1.5px] border-[var(--border)] bg-[var(--surface)] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={queueFilter === "active"}
            onClick={() => setQueueFilter("active")}
            className={`min-h-[44px] rounded-md px-4 py-1.5 text-sm font-bold ${
              queueFilter === "active"
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--ink)] hover:bg-[var(--bg-subtle)]"
            }`}
          >
            Antrean Aktif (
            {
              orders.filter(
                (o) =>
                  o.branchId === branchId &&
                  (o.status === "queued" || o.status === "brewing")
              ).length
            }
            )
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={queueFilter === "completed"}
            onClick={() => setQueueFilter("completed")}
            className={`min-h-[44px] rounded-md px-4 py-1.5 text-sm font-bold ${
              queueFilter === "completed"
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--ink)] hover:bg-[var(--bg-subtle)]"
            }`}
          >
            Selesai Disajikan (
            {
              orders.filter(
                (o) => o.branchId === branchId && o.status === "completed"
              ).length
            }
            )
          </button>
        </div>

        <button
          type="button"
          onClick={() => setTimerPaused((p) => !p)}
          aria-pressed={timerPaused}
          className="btn-secondary px-3 text-xs"
        >
          {timerPaused ? "Lanjutkan Detik Timer" : "Jeda Detik Timer"}
        </button>
      </div>

      {/* Grid Kartu Pesanan FIFO */}
      {branchOrders.length === 0 ? (
        <section className="ticket-surface space-y-3 p-8 text-center">
          <h2 className="text-lg font-extrabold">
            {queueFilter === "active"
              ? "Tidak ada antrean pesanan aktif di meja bar"
              : "Belum ada pesanan selesai pada shift ini"}
          </h2>
          <p className="mx-auto max-w-md text-sm text-[var(--ink-muted)]">
            {queueFilter === "active"
              ? "Saat kasir menginput transaksi baru, tiket otomatis muncul berurutan dari kiri ke kanan (FIFO)."
              : "Selesaikan tiket pada tab Antrean Aktif untuk mencatat durasi waktu tunggu nyata."}
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setActiveDrawer("new-order")}
              className="btn-primary"
            >
              Buat Pesanan Baru Sekarang
            </button>
          </div>
        </section>
      ) : (
        <section
          aria-label="Daftar tiket pesanan bar"
          className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3"
        >
          {branchOrders.map((order, idx) => {
            const endRef =
              order.status === "completed" && order.completedAt
                ? new Date(order.completedAt).getTime()
                : nowMs;
            const elapsedSec = Math.max(
              0,
              (endRef - new Date(order.createdAt).getTime()) / 1000
            );
            const sla = getSlaTier(elapsedSec);

            return (
              <article
                key={order.id}
                className="ticket-elevated flex flex-col justify-between overflow-hidden"
              >
                {/* Header Tiket dengan Bingkai Status SLA */}
                <div
                  className={`flex items-center justify-between gap-2 border-b-[1.5px] px-4 py-3 ${sla.className}`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      {queueFilter === "active" && (
                        <span className="font-num rounded border border-current px-1.5 py-0.5 text-xs font-extrabold">
                          #{idx + 1}
                        </span>
                      )}
                      <span className="font-num text-lg font-extrabold">
                        {order.orderCode}
                      </span>
                    </div>
                    <p className="text-xs font-bold">{order.customerName}</p>
                  </div>

                  <div className="text-right">
                    <p className="font-num text-2xl font-extrabold leading-none">
                      {formatDuration(elapsedSec)}
                    </p>
                    <p className="font-num mt-1 text-[11px] font-bold">
                      {sla.label}
                    </p>
                  </div>
                </div>

                {/* Daftar Menu Pesanan */}
                <div className="flex-1 space-y-3 p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-[var(--ink-muted)]">
                    <span>
                      Status:{" "}
                      <strong className="text-[var(--ink)]">
                        {order.status === "queued"
                          ? "Menunggu Diracik"
                          : order.status === "brewing"
                            ? "Sedang Diracik"
                            : "Selesai"}
                      </strong>
                    </span>
                    <span className="font-num">
                      {order.items.reduce((acc, i) => acc + i.qty, 0)} minuman
                    </span>
                  </div>

                  <ul className="space-y-2">
                    {order.items.map((item, i) => (
                      <li
                        key={`${order.id}-${i}`}
                        className="rounded-md border border-[var(--border)]/60 bg-[var(--bg)] px-3 py-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-bold text-[var(--ink)]">
                            <span className="font-num mr-1.5 font-extrabold text-[var(--accent)]">
                              {item.qty}x
                            </span>
                            {item.menuName}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenRecipeForMenu(item.menuName)
                            }
                            className="min-h-[36px] rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs font-bold text-[var(--ink)] hover:border-[var(--border-strong)]"
                          >
                            Resep
                          </button>
                        </div>
                        {item.notes && (
                          <p className="mt-1 text-xs font-semibold text-[var(--accent)]">
                            Catatan: {item.notes}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Tombol Aksi Sentuh Besar 56px (Standar docs/design.md 2.1) */}
                {order.status !== "completed" && (
                  <div className="ticket-perforation p-3.5">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleAdvanceOrder(order)}
                      className={`w-full min-h-[56px] rounded-lg border-[1.5px] border-[var(--border-strong)] px-4 text-base font-extrabold transition-transform active:translate-y-0.5 ${
                        order.status === "queued"
                          ? "bg-[var(--surface)] text-[var(--ink)] shadow-[2px_2px_0_0_var(--border-strong)] hover:bg-[var(--bg-subtle)]"
                          : "bg-[var(--accent)] text-[var(--accent-fg)] shadow-[2px_2px_0_0_var(--border-strong)]"
                      }`}
                    >
                      {order.status === "queued"
                        ? `Mulai Racik (${order.orderCode})`
                        : `Selesai Sajikan (${order.orderCode})`}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}

      {/* Slide-Over Drawer Modal */}
      {activeDrawer && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveDrawer(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="bar-drawer-title"
            className="flex h-full w-full max-w-xl flex-col overflow-y-auto border-l-2 border-[var(--border-strong)] bg-[var(--bg)] p-5 sm:p-6"
          >
            <div className="flex items-center justify-between gap-3 border-b-[1.5px] border-[var(--border)] pb-4">
              <h2 id="bar-drawer-title" className="text-lg font-extrabold">
                {activeDrawer === "sop"
                  ? "Standar Resep SOP & Kuis Barista"
                  : activeDrawer === "calibration"
                    ? "Checklist Kalibrasi Awal Shift"
                    : "Input Pesanan Baru & Cetak QR Struk"}
              </h2>
              <button
                type="button"
                onClick={() => setActiveDrawer(null)}
                className="btn-secondary px-3 py-1.5 text-xs"
              >
                Tutup (Esc)
              </button>
            </div>

            {activeDrawer === "sop" && (
              <div className="mt-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div
                    role="tablist"
                    aria-label="Tab modul SOP"
                    className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={sopTab === "recipes"}
                      onClick={() => setSopTab("recipes")}
                      className={`min-h-[44px] rounded px-3 py-1 text-xs font-bold ${
                        sopTab === "recipes"
                          ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                          : "text-[var(--ink)]"
                      }`}
                    >
                      Kartu Resep ({recipes.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={sopTab === "quiz"}
                      onClick={() => setSopTab("quiz")}
                      className={`min-h-[44px] rounded px-3 py-1 text-xs font-bold ${
                        sopTab === "quiz"
                          ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                          : "text-[var(--ink)]"
                      }`}
                    >
                      Kuis Barista Baru (FR-A3)
                    </button>
                  </div>
                  <span className="font-num text-[11px] font-semibold text-[var(--ink-muted)]">
                    Sumber:{" "}
                    {recipeSource === "server" ? "Sinkron Aktif" : "Cache Offline"}
                  </span>
                </div>

                {sopTab === "recipes" ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <label
                          htmlFor="sop-search"
                          className="mb-1 block text-xs font-bold"
                        >
                          Cari Menu atau Bahan
                        </label>
                        <input
                          id="sop-search"
                          type="search"
                          value={recipeQuery}
                          onChange={(e) => setRecipeQuery(e.target.value)}
                          placeholder="Ketik Kopi Susu, V60, Matcha..."
                          className="input-field text-sm"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="sop-cat"
                          className="mb-1 block text-xs font-bold"
                        >
                          Kategori
                        </label>
                        <select
                          id="sop-cat"
                          value={recipeCategory}
                          onChange={(e) => setRecipeCategory(e.target.value)}
                          className="input-field text-sm"
                        >
                          <option value="ALL">Semua</option>
                          <option value="Espresso Based">Espresso Based</option>
                          <option value="Manual Brew">Manual Brew</option>
                          <option value="Non-Coffee">Non-Coffee</option>
                        </select>
                      </div>
                    </div>

                    {filteredRecipes.length === 0 ? (
                      <div className="ticket-surface p-5 text-center text-sm text-[var(--ink-muted)]">
                        Tidak ditemukan resep dengan kata kunci &ldquo;
                        {recipeQuery}&rdquo;.{" "}
                        <button
                          type="button"
                          onClick={() => {
                            setRecipeQuery("");
                            setRecipeCategory("ALL");
                          }}
                          className="font-bold text-[var(--accent)] underline"
                        >
                          Tampilkan semua resep
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {filteredRecipes.map((rcp) => (
                          <article
                            key={rcp.id}
                            className="ticket-surface space-y-3 p-4"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <h3 className="text-base font-extrabold">
                                  {rcp.menuName}
                                </h3>
                                <p className="text-xs text-[var(--ink-muted)]">
                                  {rcp.category} • Versi SOP v{rcp.version}
                                </p>
                              </div>
                              <div className="font-num flex gap-2 text-xs font-bold">
                                <span className="rounded border border-[var(--border)] bg-[var(--bg-subtle)] px-2 py-1">
                                  {rcp.brewTempC}°C
                                </span>
                                <span className="rounded border border-[var(--border)] bg-[var(--bg-subtle)] px-2 py-1">
                                  {rcp.iceType}
                                </span>
                              </div>
                            </div>

                            <ul className="divide-y divide-[var(--border)]/40 rounded border border-[var(--border)]/60 bg-[var(--bg)] px-3 py-1 text-xs">
                              {rcp.ingredients.map((ing, idx) => (
                                <li
                                  key={idx}
                                  className="flex justify-between gap-2 py-1.5"
                                >
                                  <span className="font-medium">
                                    {ing.item}
                                  </span>
                                  <span className="font-num font-bold">
                                    {ing.qty}
                                  </span>
                                </li>
                              ))}
                            </ul>

                            <div className="whitespace-pre-line text-xs leading-relaxed text-[var(--ink)]">
                              {rcp.stepsText}
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleQuizSubmit} className="space-y-4">
                    <div className="ticket-surface space-y-2 p-4">
                      <p className="text-xs text-[var(--ink-muted)]">
                        Barista baru wajib menjawab minimal 5 dari 6 soal dengan
                        benar (&gt;= 80%) sebelum diberi status lulus meja bar.
                      </p>
                      <div>
                        <label
                          htmlFor="quiz-barista-name"
                          className="mb-1 block text-xs font-bold"
                        >
                          Nama Barista Peserta
                        </label>
                        <input
                          id="quiz-barista-name"
                          type="text"
                          value={quizName}
                          onChange={(e) => setQuizName(e.target.value)}
                          placeholder="Nama lengkap barista"
                          className="input-field text-sm"
                        />
                      </div>
                    </div>

                    {SOP_QUIZ_QUESTIONS.map((q, qIdx) => (
                      <fieldset
                        key={q.id}
                        className="ticket-surface space-y-2 p-4"
                      >
                        <legend className="text-xs font-extrabold sm:text-sm">
                          {qIdx + 1}. {q.question}
                        </legend>
                        <div className="space-y-1.5">
                          {q.options.map((opt, optIdx) => (
                            <label
                              key={optIdx}
                              className="flex min-h-[44px] items-center gap-2.5 rounded border border-[var(--border)]/60 bg-[var(--bg)] px-3 py-2 text-xs font-medium hover:border-[var(--border-strong)]"
                            >
                              <input
                                type="radio"
                                name={q.id}
                                checked={quizAnswers[q.id] === optIdx}
                                onChange={() =>
                                  setQuizAnswers((prev) => ({
                                    ...prev,
                                    [q.id]: optIdx,
                                  }))
                                }
                              />
                              <span>{opt}</span>
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    ))}

                    <button
                      type="submit"
                      disabled={isPending}
                      className="btn-primary w-full"
                    >
                      {isPending
                        ? "Menilai Kuis..."
                        : "Kirim Evaluasi Kesiapan Bar"}
                    </button>

                    {branchQuizzes.length > 0 && (
                      <div className="ticket-surface space-y-2 p-4">
                        <h3 className="text-xs font-extrabold">
                          Riwayat Evaluasi Cabang Ini
                        </h3>
                        <ul className="space-y-1.5 text-xs">
                          {branchQuizzes.slice(0, 5).map((att) => (
                            <li
                              key={att.id}
                              className="flex items-center justify-between rounded border border-[var(--border)]/50 px-2.5 py-1.5"
                            >
                              <span className="font-semibold">
                                {att.baristaName}
                              </span>
                              <span
                                className={`font-num rounded border px-2 py-0.5 font-bold ${
                                  att.passed ? "sla-safe" : "sla-crit"
                                }`}
                              >
                                {att.score}/{att.totalQuestions} •{" "}
                                {att.passed ? "LULUS BAR" : "ULANGI"}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </form>
                )}
              </div>
            )}

            {activeDrawer === "calibration" && (
              <form
                onSubmit={handleCalibrationSubmit}
                className="mt-4 space-y-4"
              >
                <p className="text-xs text-[var(--ink-muted)]">
                  Rentang lulus ekstraksi espresso Kopi Teduh: Dose 17-20.5g,
                  Yield 30-44g, Waktu 23-34 detik.
                </p>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="cal-barista"
                      className="mb-1 block text-xs font-bold"
                    >
                      Nama Barista
                    </label>
                    <input
                      id="cal-barista"
                      type="text"
                      required
                      value={calBarista}
                      onChange={(e) => setCalBarista(e.target.value)}
                      className="input-field text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cal-shift"
                      className="mb-1 block text-xs font-bold"
                    >
                      Shift
                    </label>
                    <select
                      id="cal-shift"
                      value={calShift}
                      onChange={(e) => setCalShift(e.target.value as ShiftName)}
                      className="input-field text-sm font-semibold"
                    >
                      <option value="pagi">Pagi (Buka Toko)</option>
                      <option value="siang">Siang (Pergantian)</option>
                      <option value="malam">Malam</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="cal-dose"
                      className="mb-1 block text-xs font-bold"
                    >
                      Dose (gram)
                    </label>
                    <input
                      id="cal-dose"
                      type="number"
                      step="0.1"
                      required
                      value={calDose}
                      onChange={(e) => setCalDose(e.target.value)}
                      className="input-field font-num text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cal-yield"
                      className="mb-1 block text-xs font-bold"
                    >
                      Yield (gram)
                    </label>
                    <input
                      id="cal-yield"
                      type="number"
                      step="0.1"
                      required
                      value={calYield}
                      onChange={(e) => setCalYield(e.target.value)}
                      className="input-field font-num text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cal-time"
                      className="mb-1 block text-xs font-bold"
                    >
                      Waktu (detik)
                    </label>
                    <input
                      id="cal-time"
                      type="number"
                      required
                      value={calTime}
                      onChange={(e) => setCalTime(e.target.value)}
                      className="input-field font-num text-sm font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="cal-notes"
                    className="mb-1 block text-xs font-bold"
                  >
                    Catatan Uji Rasa (Taste Note)
                  </label>
                  <input
                    id="cal-notes"
                    type="text"
                    value={calNotes}
                    onChange={(e) => setCalNotes(e.target.value)}
                    placeholder="Contoh: Manis gula aren, tidak asam berlebih"
                    className="input-field text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isPending}
                  className="btn-primary min-h-[52px] w-full"
                >
                  {isPending
                    ? "Menyimpan..."
                    : "Simpan Log Kalibrasi Awal Shift"}
                </button>

                <div className="ticket-perforation space-y-2 pt-4">
                  <h3 className="text-xs font-extrabold">
                    Log Kalibrasi Terakhir ({branchCalibrations.length})
                  </h3>
                  {branchCalibrations.length === 0 ? (
                    <p className="text-xs text-[var(--ink-muted)]">
                      Belum ada catatan kalibrasi untuk cabang ini hari ini.
                    </p>
                  ) : (
                    <ul className="space-y-2 text-xs">
                      {branchCalibrations.slice(0, 5).map((c) => (
                        <li
                          key={c.id}
                          className="ticket-surface flex items-center justify-between gap-2 p-3"
                        >
                          <div>
                            <p className="font-bold">
                              Shift {c.shiftName.toUpperCase()} • {c.baristaName}
                            </p>
                            <p className="text-[var(--ink-muted)]">
                              {c.tasteNotes}
                            </p>
                          </div>
                          <span
                            className={`font-num rounded border px-2 py-1 font-bold ${
                              c.isPassed ? "sla-safe" : "sla-crit"
                            }`}
                          >
                            {c.doseG}g → {c.yieldG}g ({c.timeSec}s)
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </form>
            )}

            {activeDrawer === "new-order" && (
              <div className="mt-4 space-y-5">
                <form onSubmit={handleNewOrderSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="ord-customer"
                      className="mb-1 block text-xs font-bold"
                    >
                      Meja / Nama Pelanggan
                    </label>
                    <input
                      id="ord-customer"
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Contoh: Meja 04 atau Bawa Pulang"
                      className="input-field text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="ord-menu"
                        className="mb-1 block text-xs font-bold"
                      >
                        Menu Standar
                      </label>
                      <select
                        id="ord-menu"
                        value={selectedMenu}
                        onChange={(e) => setSelectedMenu(e.target.value)}
                        className="input-field text-sm font-semibold"
                      >
                        {recipes.map((r) => (
                          <option key={r.id} value={r.menuName}>
                            {r.menuName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="ord-qty"
                        className="mb-1 block text-xs font-bold"
                      >
                        Jumlah Cup
                      </label>
                      <input
                        id="ord-qty"
                        type="number"
                        min={1}
                        max={20}
                        value={selectedQty}
                        onChange={(e) => setSelectedQty(Number(e.target.value))}
                        className="input-field font-num text-sm font-bold"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="ord-notes"
                      className="mb-1 block text-xs font-bold"
                    >
                      Modifikasi Takaran (Opsional)
                    </label>
                    <input
                      id="ord-notes"
                      type="text"
                      value={selectedNotes}
                      onChange={(e) => setSelectedNotes(e.target.value)}
                      placeholder="Contoh: Less sugar, ganti oat milk, extra shot"
                      className="input-field text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isPending}
                    className="btn-primary min-h-[52px] w-full"
                  >
                    {isPending
                      ? "Memasukkan ke Antrean..."
                      : "Masukkan ke Antrean FIFO & Cetak QR"}
                  </button>
                </form>

                {lastCreatedQr && (
                  <div className="ticket-elevated space-y-3 p-4">
                    <p className="font-num text-xs font-extrabold text-[var(--accent)]">
                      TIKET QR STRUK #{lastCreatedQr.orderCode} SIAP DIPINDAI
                    </p>
                    <div className="flex items-center gap-4">
                      <QrMatrixSvg value={lastCreatedQr.token} size={96} />
                      <div className="min-w-0 flex-1 space-y-2">
                        <p className="text-xs text-[var(--ink-muted)]">
                          Berlaku 15 menit (1x klaim stempel + survei 10 detik).
                        </p>
                        <Link
                          href={`/q/${lastCreatedQr.token}`}
                          className="btn-secondary w-full text-xs"
                        >
                          Buka Layar QR Pelanggan
                        </Link>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
