import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const testSubdir = `test-${Date.now()}`;
process.env.TEDUHOPS_DB_SUBDIR = testSubdir;
const tempDir = path.join(process.cwd(), ".data", testSubdir);

const storeMod = await import("../lib/store.ts");

try {
  // 1. Reset to simulation dataset and verify 3 branches exist
  const initial = storeMod.resetStoreMode("simulation");
  assert.equal(initial.branches.length, 3, "Harus memiliki 3 cabang Kopi Teduh");

  // 2. Calibration pass & fail threshold evaluation (FR-A2)
  const passCal = storeMod.addCalibrationLog({
    branchId: "cabang-utama",
    baristaName: "Raka Uji",
    shiftName: "pagi",
    doseG: 18.5,
    yieldG: 37,
    timeSec: 28,
    tasteNotes: "Seimbang",
  });
  assert.equal(passCal.isPassed, true, "Kalibrasi 18.5g/37g/28s harus lulus");

  const failCal = storeMod.addCalibrationLog({
    branchId: "cabang-utama",
    baristaName: "Raka Uji",
    shiftName: "siang",
    doseG: 18.5,
    yieldG: 52,
    timeSec: 16,
    tasteNotes: "Under-extracted",
  });
  assert.equal(failCal.isPassed, false, "Ekstraksi 16 detik harus ditandai tidak lulus");

  // 3. FIFO order lifecycle (queued -> brewing -> completed)
  const { order, qrToken } = storeMod.addBarOrder({
    branchId: "cabang-utama",
    customerName: "Meja Uji 09",
    items: [{ menuName: "Es Kopi Susu Teduh", qty: 2 }],
  });
  assert.equal(order.status, "queued");
  const brewing = storeMod.transitionOrderStatus(order.id, "brewing");
  assert.equal(brewing?.status, "brewing");
  assert.ok(brewing?.startedAt);
  const completed = storeMod.transitionOrderStatus(order.id, "completed");
  assert.equal(completed?.status, "completed");
  assert.ok(completed?.completedAt);

  // 4. Atomic single-use QR claim + first-visit bonus + low-rating escalation
  const firstClaim = storeMod.claimQrTokenAtomic({
    token: qrToken.token,
    phoneNumber: "0813-9999-8888",
    tasteRating: 5,
    speedRating: 2,
    comment: "Kopi enak tapi antrean siang padat",
  });
  assert.equal(firstClaim.ok, true);
  if (firstClaim.ok) {
    assert.equal(firstClaim.isFirstVisitBonus, true);
    assert.equal(firstClaim.stampsAdded, 2, "Pendaftaran pertama harus mendapat 2 stempel");
    assert.equal(firstClaim.escalatedToShiftLead, true, "Rating kecepatan 2 harus memicu eskalasi");
  }

  const replayClaim = storeMod.claimQrTokenAtomic({
    token: qrToken.token,
    phoneNumber: "0813-9999-8888",
    tasteRating: 5,
    speedRating: 5,
  });
  assert.equal(replayClaim.ok, false, "Klaim kedua pada token QR yang sama wajib ditolak");
  if (!replayClaim.ok) {
    assert.equal(replayClaim.code, "ALREADY_USED");
  }

  // 5. Stock opname par-level PO delegation: <= Rp1.000.000 auto_approved vs > Rp1.000.000 pending_owner
  const smallPoRes = storeMod.recordDailyStockAndAutoPo({
    branchId: "cabang-utama",
    requestedByName: "Sinta Uji",
    updates: [
      { itemId: "inv-u-1", currentStock: 6000 },
      { itemId: "inv-u-2", currentStock: 9000 }, // par 12000 -> restock 20000 * Rp22 = Rp440.000 (<= 1jt)
      { itemId: "inv-u-3", currentStock: 4000 },
      { itemId: "inv-u-4", currentStock: 300 },
    ],
  });
  assert.equal(
    smallPoRes.createdPo?.status,
    "auto_approved",
    "PO <= Rp1.000.000 harus disetujui otomatis di level kepala shift"
  );

  const largePoRes = storeMod.recordDailyStockAndAutoPo({
    branchId: "cabang-utama",
    requestedByName: "Sinta Uji",
    updates: [
      { itemId: "inv-u-1", currentStock: 1000 }, // par 4000 -> 7000 * Rp240 = Rp1.680.000 (> 1jt)
      { itemId: "inv-u-2", currentStock: 15000 },
    ],
  });
  assert.equal(
    largePoRes.createdPo?.status,
    "pending_owner",
    "PO > Rp1.000.000 harus masuk antrean persetujuan pemilik"
  );

  const approvedPo = storeMod.decidePurchaseOrder(
    largePoRes.createdPo!.id,
    "approved"
  );
  assert.equal(approvedPo?.status, "approved");

  // 6. Loyalty reward redemption (5 stamps -> 1 free coffee)
  const redeemRes = storeMod.redeemLoyaltyStamps("081200002222");
  assert.equal(redeemRes.ok, true);
  if (redeemRes.ok) {
    assert.equal(redeemRes.customer.stampsCount, 0);
    assert.equal(redeemRes.customer.totalRedeemed, 1);
  }

  console.log("PASS: seluruh 6 skenario bisnis inti TeduhOps terverifikasi.");
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
