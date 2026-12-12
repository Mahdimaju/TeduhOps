import type { Metadata } from "next";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { BarClient } from "./bar-client";
import { readStore } from "@/lib/store";

export const metadata: Metadata = {
  title: "Layar Antrean Bar & SOP",
};

function BarLoadingSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto max-w-7xl px-4 py-8 sm:px-6"
    >
      <div className="ticket-surface space-y-2 p-6">
        <p className="font-num text-sm font-bold">
          Memuat antrean pesanan bar FIFO dan kartu resep SOP...
        </p>
        <p className="text-xs text-[var(--ink-muted)]">
          Menyinkronkan status kalibrasi mesin dan timer SLA cabang.
        </p>
      </div>
    </div>
  );
}

async function BarDataLoader() {
  const cookieStore = await cookies();
  const store = readStore();

  const savedBranch = cookieStore.get("teduh_branch")?.value;
  const initialBranchId = store.branches.some((b) => b.id === savedBranch)
    ? savedBranch!
    : store.branches[0].id;
  const initialStaffName =
    cookieStore.get("teduh_staff")?.value || "Raka (Simulasi)";

  return (
    <BarClient
      datasetMode={store.datasetMode}
      revision={store.revision}
      branches={store.branches}
      initialBranchId={initialBranchId}
      initialStaffName={initialStaffName}
      orders={store.barOrders}
      recipes={store.recipes}
      calibrationLogs={store.calibrationLogs}
      quizAttempts={store.quizAttempts}
    />
  );
}

export default function BarPage() {
  return (
    <Suspense fallback={<BarLoadingSkeleton />}>
      <BarDataLoader />
    </Suspense>
  );
}
