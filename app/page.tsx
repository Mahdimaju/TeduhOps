import { Suspense } from "react";
import { cookies } from "next/headers";
import { PortalClient } from "@/app/components/portal-client";
import { computeOwnerSummary, readStore } from "@/lib/store";
import type { StaffRole } from "@/lib/types";

function PortalLoadingState() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6"
    >
      <div className="ticket-surface p-6">
        <p className="font-num text-sm font-bold text-[var(--ink)]">
          Memuat ringkasan operasional tiga cabang Kopi Teduh...
        </p>
        <p className="mt-1 text-xs text-[var(--ink-muted)]">
          Menyiapkan sesi peran, antrean aktif, dan simulator struk QR.
        </p>
      </div>
    </div>
  );
}

async function PortalDataLoader() {
  const cookieStore = await cookies();
  const store = readStore();
  const summary = computeOwnerSummary(store);

  const savedBranch = cookieStore.get("teduh_branch")?.value;
  const activeBranchId = store.branches.some((b) => b.id === savedBranch)
    ? savedBranch!
    : store.branches[0].id;

  const savedRole = cookieStore.get("teduh_role")?.value as
    | StaffRole
    | undefined;
  const activeRole: StaffRole =
    savedRole === "barista" ||
    savedRole === "shift_lead" ||
    savedRole === "owner"
      ? savedRole
      : "barista";

  const activeStaffName =
    cookieStore.get("teduh_staff")?.value || "Raka (Simulasi)";

  const latestUnusedQr =
    store.qrTokens.find(
      (t) => !t.isUsed && new Date(t.expiresAt).getTime() > Date.now()
    ) ?? null;

  return (
    <PortalClient
      datasetMode={store.datasetMode}
      branches={store.branches}
      summaries={summary.branches}
      pendingPoCount={summary.pendingPoCount}
      activeBranchId={activeBranchId}
      activeRole={activeRole}
      activeStaffName={activeStaffName}
      latestUnusedQr={latestUnusedQr}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<PortalLoadingState />}>
      <PortalDataLoader />
    </Suspense>
  );
}
