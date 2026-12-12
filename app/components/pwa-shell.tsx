"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";

const NAV_ITEMS = [
  { href: "/", label: "Portal", roleHint: "Semua" },
  { href: "/bar", label: "Layar Bar", roleHint: "Barista" },
  { href: "/shift", label: "Kepala Shift", roleHint: "Manajer" },
  { href: "/owner", label: "Komando 3 Cabang", roleHint: "Pemilik" },
];

function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

function subscribeTheme(cb: () => void) {
  window.addEventListener("teduh-theme-change", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("teduh-theme-change", cb);
    window.removeEventListener("storage", cb);
  };
}

function getThemeSnapshot(): "light" | "dark" {
  const saved = window.localStorage.getItem("teduhops-theme");
  if (saved === "dark" || saved === "light") return saved;
  return document.documentElement.getAttribute("data-theme") === "dark"
    ? "dark"
    : "light";
}

export function PwaAndThemeHeader() {
  const pathname = usePathname();
  const online = useSyncExternalStore(
    subscribeOnline,
    () => window.navigator.onLine,
    () => true
  );
  const theme = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    () => "light"
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileMenuOpen]);

  function toggleTheme() {
    const next = theme === "light" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    window.localStorage.setItem("teduhops-theme", next);
    window.dispatchEvent(new Event("teduh-theme-change"));
  }

  const isCustomerQr = pathname?.startsWith("/q/");

  return (
    <header className="sticky top-0 z-40 border-b-[1.5px] border-[var(--border)] bg-[var(--bg)]/95">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-2.5 rounded-md px-1.5 py-1 font-extrabold tracking-tight text-[var(--ink)] hover:bg-[var(--bg-subtle)]"
          >
            <span className="font-num inline-flex h-8 w-8 items-center justify-center rounded border-[1.5px] border-[var(--border-strong)] bg-[var(--accent)] text-xs font-bold text-[var(--accent-fg)]">
              TO
            </span>
            <span className="flex flex-col leading-none">
              <span className="text-base font-extrabold">TeduhOps</span>
              <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                Kopi Teduh • 3 Cabang
              </span>
            </span>
          </Link>

          <span
            role="status"
            aria-live="polite"
            className={`font-num hidden items-center gap-1.5 rounded border px-2 py-1 text-xs font-semibold sm:inline-flex ${
              online ? "sla-safe" : "sla-warn"
            }`}
          >
            <span
              aria-hidden="true"
              className="inline-block h-2 w-2 rounded-full bg-current"
            />
            {online ? "Jaringan Aktif" : "Mode Cache SOP Offline"}
          </span>
        </div>

        {!isCustomerQr && (
          <nav
            aria-label="Navigasi peran utama"
            className="hidden items-center gap-1.5 md:flex"
          >
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border-[1.5px] px-3.5 py-1.5 text-sm transition-colors ${
                    active
                      ? "border-[var(--border-strong)] bg-[var(--accent)] font-bold text-[var(--accent-fg)] shadow-[2px_2px_0_0_var(--border-strong)]"
                      : "border-transparent font-semibold text-[var(--ink)] hover:border-[var(--border)] hover:bg-[var(--surface)]"
                  }`}
                >
                  <span>{item.label}</span>
                  <span
                    className={`font-num rounded px-1.5 py-0.5 text-[11px] ${
                      active
                        ? "bg-[var(--accent-fg)]/20 text-[var(--accent-fg)]"
                        : "bg-[var(--bg-subtle)] text-[var(--ink-muted)]"
                    }`}
                  >
                    {item.roleHint}
                  </span>
                </Link>
              );
            })}
          </nav>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-pressed={theme === "dark"}
            aria-label={
              theme === "light"
                ? "Aktifkan mode gelap untuk shift malam"
                : "Aktifkan mode terang untuk shift siang"
            }
            className="btn-secondary px-3 text-xs sm:text-sm"
          >
            <svg
              aria-hidden="true"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {theme === "light" ? (
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              ) : (
                <>
                  <circle cx="12" cy="12" r="5" />
                  <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
                </>
              )}
            </svg>
            <span>{theme === "light" ? "Shift Malam" : "Shift Pagi"}</span>
          </button>

          {!isCustomerQr && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-role-drawer"
              className="btn-secondary px-3 text-xs md:hidden"
            >
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              >
                {mobileMenuOpen ? (
                  <path d="M18 6L6 18M6 6l12 12" />
                ) : (
                  <path d="M4 7h16M4 12h16M4 17h16" />
                )}
              </svg>
              <span>Menu Peran</span>
            </button>
          )}
        </div>
      </div>

      {!isCustomerQr && mobileMenuOpen && (
        <nav
          id="mobile-role-drawer"
          aria-label="Menu peran seluler"
          className="border-t-[1.5px] border-[var(--border)] bg-[var(--surface)] px-4 py-3 md:hidden"
        >
          <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[var(--ink-muted)]">
            <span>Pindah layar operasional</span>
            <span
              className={`font-num rounded border px-2 py-0.5 ${
                online ? "sla-safe" : "sla-warn"
              }`}
            >
              {online ? "Online" : "Offline SOP"}
            </span>
          </div>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname?.startsWith(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-[46px] items-center justify-between rounded-lg border-[1.5px] px-3.5 py-2 text-sm ${
                      active
                        ? "border-[var(--border-strong)] bg-[var(--accent)] font-bold text-[var(--accent-fg)]"
                        : "border-[var(--border)] bg-[var(--bg)] font-semibold text-[var(--ink)]"
                    }`}
                  >
                    <span>{item.label}</span>
                    <span className="font-num text-xs opacity-90">
                      {item.roleHint}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </header>
  );
}
