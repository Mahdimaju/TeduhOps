import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import { Suspense } from "react";
import { PwaAndThemeHeader } from "./components/pwa-shell";
import "./globals.css";

const plusJakarta = localFont({
  src: "./fonts/PlusJakartaSans-Variable.woff2",
  variable: "--font-jakarta",
  weight: "400 800",
  display: "swap",
});

const ibmPlexMono = localFont({
  src: [
    { path: "./fonts/IBMPlexMono-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/IBMPlexMono-500.woff2", weight: "500", style: "normal" },
    { path: "./fonts/IBMPlexMono-600.woff2", weight: "600", style: "normal" },
    { path: "./fonts/IBMPlexMono-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "TeduhOps: Sistem Operasional & Retensi Kopi Teduh",
    template: "%s | TeduhOps",
  },
  description:
    "Aplikasi web operasional tiga cabang Kopi Teduh: SOP & kalibrasi bar, layar antrean SLA real-time, stok par-level, dan kartu stempel QR.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#7C3F1C",
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('teduhops-theme');if(t==='dark'||t==='light'){document.documentElement.setAttribute('data-theme',t);}}catch(e){}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${ibmPlexMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-dvh flex-col bg-[var(--bg)] text-[var(--ink)]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:border-2 focus:border-[var(--border-strong)] focus:bg-[var(--accent)] focus:px-4 focus:py-2.5 focus:font-bold focus:text-[var(--accent-fg)]"
        >
          Lewati ke konten utama
        </a>
        <Suspense
          fallback={
            <header className="border-b-[1.5px] border-[var(--border)] bg-[var(--bg)] px-4 py-3 sm:px-6">
              <div className="mx-auto flex max-w-7xl items-center justify-between">
                <span className="text-base font-extrabold">TeduhOps</span>
                <span className="font-num text-xs text-[var(--ink-muted)]">
                  Kopi Teduh
                </span>
              </div>
            </header>
          }
        >
          <PwaAndThemeHeader />
        </Suspense>
        <main id="main-content" className="flex-1">
          {children}
        </main>
        <footer className="border-t-[1.5px] border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-4 text-xs text-[var(--ink-muted)] sm:px-6">
          <div className="mx-auto flex max-w-7xl flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <p>
              <strong className="text-[var(--ink)]">TeduhOps MVP v1.0</strong>{" "}
              • Sistem Operasional &amp; Retensi Terpadu Kopi Teduh (Cabang
              Utama, Cabang 2, Cabang 3).
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <Link href="/bar" className="underline hover:text-[var(--ink)]">
                Tablet Bar
              </Link>
              <Link href="/shift" className="underline hover:text-[var(--ink)]">
                Kepala Shift
              </Link>
              <Link href="/owner" className="underline hover:text-[var(--ink)]">
                Dasbor Pemilik
              </Link>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
