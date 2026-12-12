import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { OwnerClient } from "./owner-client";
import { computeOwnerSummary, readStore } from "@/lib/store";

export const metadata: Metadata = {
  title: "Dasbor Pemilik 3 Cabang",
};

function OwnerLoadingSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto max-w-7xl px-4 py-8 sm:px-6"
    >
      <div className="ticket-surface space-y-2 p-6">
        <p className="font-num text-sm font-bold">
          Memuat perbandingan KPI tiga cabang dan antrean persetujuan PO...
        </p>
        <p className="text-xs text-[var(--ink-muted)]">
          Menghitung waktu tunggu SLA, persentase waste, dan kepatuhan kalibrasi.
        </p>
      </div>
    </div>
  );
}

async function OwnerDataLoader() {
  await connection();
  const store = readStore();
  const summary = computeOwnerSummary(store);

  return (
    <OwnerClient
      datasetMode={store.datasetMode}
      revision={store.revision}
      branchSummaries={summary.branches}
      purchaseOrders={store.purchaseOrders}
      weeklyTrends={summary.weeklyTrends}
      recipes={store.recipes}
      loyaltyConfig={store.loyaltyConfig}
    />
  );
}

export default function OwnerPage() {
  return (
    <Suspense fallback={<OwnerLoadingSkeleton />}>
      <OwnerDataLoader />
    </Suspense>
  );
}
