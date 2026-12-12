import type { Metadata } from "next";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { ShiftClient } from "./shift-client";
import { readStore } from "@/lib/store";

export const metadata: Metadata = {
  title: "Ruang Kerja Kepala Shift",
};

function ShiftLoadingSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto max-w-4xl px-4 py-8 sm:px-6"
    >
      <div className="ticket-surface space-y-2 p-6">
        <p className="font-num text-sm font-bold">
          Memuat inventaris par-level, log waste, dan eskalasi komplain...
        </p>
        <p className="text-xs text-[var(--ink-muted)]">
          Menyiapkan ruang kendali kepala shift cabang.
        </p>
      </div>
    </div>
  );
}

async function ShiftDataLoader() {
  const cookieStore = await cookies();
  const store = readStore();

  const savedBranch = cookieStore.get("teduh_branch")?.value;
  const initialBranchId = store.branches.some((b) => b.id === savedBranch)
    ? savedBranch!
    : store.branches[0].id;
  const initialStaffName =
    cookieStore.get("teduh_staff")?.value || "Sinta (Simulasi)";

  return (
    <ShiftClient
      datasetMode={store.datasetMode}
      revision={store.revision}
      branches={store.branches}
      initialBranchId={initialBranchId}
      initialStaffName={initialStaffName}
      inventoryItems={store.inventoryItems}
      purchaseOrders={store.purchaseOrders}
      wasteLogs={store.wasteLogs}
      feedbacks={store.customerFeedbacks}
      schedules={store.shiftSchedules}
      loyaltyConfig={store.loyaltyConfig}
    />
  );
}

export default function ShiftPage() {
  return (
    <Suspense fallback={<ShiftLoadingSkeleton />}>
      <ShiftDataLoader />
    </Suspense>
  );
}
