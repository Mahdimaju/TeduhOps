import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { QrClaimClient } from "./qr-claim-client";
import { getQrTokenStatus, readStore } from "@/lib/store";

export const metadata: Metadata = {
  title: "Klaim Stempel QR Kopi Teduh",
};

function QrLoadingState() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto max-w-md px-4 py-10"
    >
      <div className="ticket-surface space-y-2 p-6 text-center">
        <p className="font-num text-sm font-bold">
          Memeriksa keaslian token QR struk transaksi...
        </p>
        <p className="text-xs text-[var(--ink-muted)]">
          Menyiapkan kartu stempel digital Kopi Teduh.
        </p>
      </div>
    </div>
  );
}

async function QrClaimLoader({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  await connection();
  const store = readStore();

  const { qr, tokenState } = getQrTokenStatus(store, token);
  const branch =
    store.branches.find((b) => b.id === qr?.branchId) ?? store.branches[0];

  return (
    <QrClaimClient
      token={token}
      branchName={branch.name}
      orderCode={qr?.orderCode || "TANPA-KODE"}
      tokenState={tokenState}
      loyaltyConfig={store.loyaltyConfig}
    />
  );
}

export default function QrClaimPage(props: PageProps<"/q/[token]">) {
  return (
    <Suspense fallback={<QrLoadingState />}>
      <QrClaimLoader params={props.params} />
    </Suspense>
  );
}
