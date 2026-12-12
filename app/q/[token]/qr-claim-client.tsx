"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import type { LoyaltyConfig } from "@/lib/types";

function subscribeSavedWa(cb: () => void) {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
}

function getSavedWaSnapshot() {
  try {
    return window.localStorage.getItem("teduhops-customer-wa") || "";
  } catch {
    return "";
  }
}

interface QrClaimClientProps {
  token: string;
  branchName: string;
  orderCode: string;
  tokenState: "valid" | "used" | "expired" | "not_found";
  loyaltyConfig: LoyaltyConfig;
}

interface ClaimResult {
  stampsAdded: number;
  isFirstVisitBonus: boolean;
  stampsCount: number;
  redeemCode?: string;
  escalatedToShiftLead: boolean;
}

export function QrClaimClient({
  token,
  branchName,
  orderCode,
  tokenState,
  loyaltyConfig,
}: QrClaimClientProps) {
  const savedWa = useSyncExternalStore(
    subscribeSavedWa,
    getSavedWaSnapshot,
    () => ""
  );
  const [phoneOverride, setPhoneOverride] = useState<string | null>(null);
  const phone = phoneOverride ?? savedWa;
  const [tasteRating, setTasteRating] = useState(5);
  const [speedRating, setSpeedRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [claimed, setClaimed] = useState<ClaimResult | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/qr/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          phoneNumber: phone,
          tasteRating,
          speedRating,
          comment,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        message?: string;
        stampsAdded?: number;
        isFirstVisitBonus?: boolean;
        escalatedToShiftLead?: boolean;
        customer?: { stampsCount: number; redeemCode?: string };
      };

      if (!res.ok || !data.ok || !data.customer) {
        setErrorMsg(data.message || "Gagal mengklaim stempel.");
        return;
      }

      try {
        window.localStorage.setItem("teduhops-customer-wa", phone.trim());
      } catch {
        // Ignore storage write error
      }

      setClaimed({
        stampsAdded: data.stampsAdded ?? 1,
        isFirstVisitBonus: Boolean(data.isFirstVisitBonus),
        stampsCount: data.customer.stampsCount,
        redeemCode: data.customer.redeemCode,
        escalatedToShiftLead: Boolean(data.escalatedToShiftLead),
      });
    } catch {
      setErrorMsg("Koneksi terputus saat mengklaim stempel. Coba sekali lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  const totalCircles = loyaltyConfig.stampsRequired;
  const filledCircles = claimed
    ? Math.min(totalCircles, claimed.stampsCount)
    : 0;

  return (
    <div className="mx-auto max-w-md px-4 py-6 sm:py-10">
      <article className="ticket-elevated space-y-5 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-num text-xs font-bold text-[var(--accent)]">
              KOPI TEDUH • KARTU STEMPEL DIGITAL
            </p>
            <h1 className="mt-1 text-xl font-extrabold">
              {branchName}
            </h1>
            <p className="font-num text-xs text-[var(--ink-muted)]">
              Struk #{orderCode}
            </p>
          </div>
          <span className="font-num rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-extrabold">
            {totalCircles} Cap = Gratis
          </span>
        </div>

        {/* Kartu 5 Lingkaran Stempel */}
        <div
          aria-label={`Kartu stempel: ${filledCircles} dari ${totalCircles} terisi`}
          className="rounded-xl border-[1.5px] border-[var(--border)] bg-[var(--bg)] p-4"
        >
          <div className="flex items-center justify-between gap-2">
            {Array.from({ length: totalCircles }).map((_, idx) => {
              const isFilled = idx < filledCircles;
              return (
                <div
                  key={idx}
                  className={`font-num flex h-12 w-12 items-center justify-center rounded-full border-2 text-sm font-extrabold ${
                    isFilled
                      ? "border-[var(--border-strong)] bg-[var(--accent)] text-[var(--accent-fg)]"
                      : "border-dashed border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)]"
                  }`}
                >
                  {isFilled ? "KT" : idx + 1}
                </div>
              );
            })}
          </div>
          <p className="mt-2.5 text-center text-xs text-[var(--ink-muted)]">
            Hadiah: <strong className="text-[var(--ink)]">{loyaltyConfig.rewardLabel}</strong>{" "}
            (kunjungan pertama langsung dapat{" "}
            {1 + loyaltyConfig.firstScanBonusStamps} stempel).
          </p>
        </div>

        {tokenState !== "valid" && !claimed ? (
          <div
            role="alert"
            className="sla-crit space-y-3 rounded-lg border-[1.5px] p-4 text-sm"
          >
            <p className="font-extrabold">
              {tokenState === "used"
                ? "Struk QR ini sudah pernah diklaim"
                : tokenState === "expired"
                  ? "Masa berlaku QR struk (15 menit) sudah berakhir"
                  : "Token QR struk tidak terdaftar"}
            </p>
            <p className="text-xs">
              {tokenState === "used"
                ? "Demi keamanan program loyalitas, satu kode QR transaksi hanya berlaku untuk satu kali klaim."
                : "Silakan minta kasir Kopi Teduh mencetak kode QR transaksi baru."}
            </p>
            <Link href="/" className="btn-secondary w-full text-xs">
              Kembali ke Simulator Struk Portal
            </Link>
          </div>
        ) : claimed ? (
          <div
            role="status"
            aria-live="polite"
            className="space-y-4 rounded-xl border-2 border-[var(--sla-safe-border)] bg-[var(--sla-safe-bg)] p-4 text-[var(--sla-safe-fg)]"
          >
            <div>
              <p className="text-base font-extrabold">
                +{claimed.stampsAdded} stempel berhasil ditambahkan!
              </p>
              <p className="mt-1 text-xs font-semibold">
                Total stempel Anda saat ini:{" "}
                <strong className="font-num">
                  {claimed.stampsCount} / {totalCircles}
                </strong>
                {claimed.isFirstVisitBonus
                  ? " (termasuk bonus pendaftaran pertama)"
                  : ""}
                .
              </p>
            </div>

            {claimed.redeemCode && (
              <div className="rounded-lg border-[1.5px] border-[var(--border-strong)] bg-[var(--surface)] p-3 text-[var(--ink)]">
                <p className="text-xs font-bold text-[var(--ink-muted)]">
                  VOUCHER SIAP TUKAR DI KASIR:
                </p>
                <p className="font-num mt-1 text-lg font-extrabold text-[var(--accent)]">
                  {claimed.redeemCode}
                </p>
                <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                  Tunjukkan kode ini ke kasir atau kepala shift untuk menukar{" "}
                  {loyaltyConfig.rewardLabel}.
                </p>
              </div>
            )}

            {claimed.escalatedToShiftLead && (
              <p className="rounded border border-current/40 px-3 py-2 text-xs font-semibold">
                Terima kasih atas masukan jujur Anda. Catatan Anda langsung
                diteruskan ke Kepala Shift {branchName} untuk evaluasi hari ini.
              </p>
            )}

            <Link href="/" className="btn-secondary w-full text-xs">
              Kembali ke Portal Operasional
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="ticket-perforation space-y-4 pt-4">
            {errorMsg && (
              <div
                role="alert"
                className="sla-crit rounded-lg border px-3 py-2.5 text-xs font-bold"
              >
                {errorMsg}
              </div>
            )}

            <div>
              <label
                htmlFor="wa-phone"
                className="mb-1 block text-xs font-bold text-[var(--ink)]"
              >
                Nomor WhatsApp (Tanpa Password)
              </label>
              <input
                id="wa-phone"
                type="tel"
                inputMode="numeric"
                required
                value={phone}
                onChange={(e) => setPhoneOverride(e.target.value)}
                placeholder="Contoh: 081234567890"
                className="input-field font-num text-base font-bold"
              />
            </div>

            <fieldset className="space-y-1.5">
              <legend className="text-xs font-bold">
                Bagaimana rasa minuman Anda hari ini? (1-5)
              </legend>
              <div className="grid grid-cols-5 gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`Nilai rasa ${n} dari 5 bintang`}
                    aria-pressed={tasteRating === n}
                    onClick={() => setTasteRating(n)}
                    className={`font-num min-h-[46px] rounded-lg border-[1.5px] text-sm font-extrabold ${
                      tasteRating >= n
                        ? "border-[var(--border-strong)] bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "border-[var(--border)] bg-[var(--bg)] text-[var(--ink)]"
                    }`}
                  >
                    {n}★
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="space-y-1.5">
              <legend className="text-xs font-bold">
                Bagaimana kecepatan penyajian bar kami? (1-5)
              </legend>
              <div className="grid grid-cols-5 gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`Nilai kecepatan ${n} dari 5 bintang`}
                    aria-pressed={speedRating === n}
                    onClick={() => setSpeedRating(n)}
                    className={`font-num min-h-[46px] rounded-lg border-[1.5px] text-sm font-extrabold ${
                      speedRating >= n
                        ? "border-[var(--border-strong)] bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "border-[var(--border)] bg-[var(--bg)] text-[var(--ink)]"
                    }`}
                  >
                    {n}★
                  </button>
                ))}
              </div>
            </fieldset>

            <div>
              <label
                htmlFor="qr-comment"
                className="mb-1 block text-xs font-bold"
              >
                Catatan Singkat untuk Barista (Opsional)
              </label>
              <input
                id="qr-comment"
                type="text"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Tulis masukan rasa atau layanan..."
                className="input-field text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary min-h-[52px] w-full text-base"
            >
              {submitting ? "Memvalidasi QR..." : "Klaim Stempel Sekarang"}
            </button>
          </form>
        )}
      </article>
    </div>
  );
}
