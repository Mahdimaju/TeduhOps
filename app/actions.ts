"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import {
  addBarOrder,
  addCalibrationLog,
  addInventorySeedForEmptyBranch,
  addWasteEntry,
  createSingleUseQrToken,
  decidePurchaseOrder,
  markFeedbackResolved,
  recordBaristaQuiz,
  recordDailyStockAndAutoPo,
  redeemLoyaltyStamps,
  resetStoreMode,
  transitionOrderStatus,
  updateLoyaltyRules,
  upsertRecipe,
} from "@/lib/store";
import type {
  BarOrderItem,
  OrderStatus,
  Recipe,
  ShiftName,
  StaffRole,
  WasteReason,
} from "@/lib/types";

function revalidateAllViews() {
  revalidatePath("/");
  revalidatePath("/bar");
  revalidatePath("/shift");
  revalidatePath("/owner");
}

export async function setActiveBranchAndRole(input: {
  branchId: string;
  role: StaffRole;
  staffName?: string;
}) {
  const cookieStore = await cookies();
  cookieStore.set("teduh_branch", input.branchId, {
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  cookieStore.set("teduh_role", input.role, {
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  if (input.staffName?.trim()) {
    cookieStore.set("teduh_staff", input.staffName.trim(), {
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  }
  revalidateAllViews();
  return { ok: true };
}

export async function switchDatasetModeAction(mode: "simulation" | "empty") {
  resetStoreMode(mode);
  revalidateAllViews();
  return { ok: true, mode };
}

export async function createCalibrationLog(input: {
  branchId: string;
  baristaName: string;
  shiftName: ShiftName;
  doseG: number;
  yieldG: number;
  timeSec: number;
  tasteNotes: string;
}) {
  if (!input.baristaName.trim()) {
    return { ok: false as const, error: "Nama barista wajib diisi." };
  }
  if (input.doseG <= 0 || input.yieldG <= 0 || input.timeSec <= 0) {
    return {
      ok: false as const,
      error: "Dose, yield, dan waktu ekstraksi harus lebih besar dari 0.",
    };
  }
  const log = addCalibrationLog(input);
  revalidateAllViews();
  return { ok: true as const, log };
}

export async function createBarOrderAction(input: {
  branchId: string;
  customerName: string;
  items: BarOrderItem[];
}) {
  const validItems = input.items.filter((i) => i.menuName && i.qty > 0);
  if (validItems.length === 0) {
    return { ok: false as const, error: "Pilih minimal 1 menu pesanan." };
  }
  const result = addBarOrder({
    branchId: input.branchId,
    customerName: input.customerName,
    items: validItems,
  });
  revalidateAllViews();
  return { ok: true as const, ...result };
}

export async function updateOrderStatus(id: string, status: OrderStatus) {
  const updated = transitionOrderStatus(id, status);
  if (!updated) {
    return { ok: false as const, error: "Pesanan tidak ditemukan." };
  }
  revalidateAllViews();
  return { ok: true as const, order: updated };
}

export async function submitDailyStock(
  branchId: string,
  items: { itemId: string; currentStock: number }[],
  requestedByName = "Kepala Shift"
) {
  try {
    const result = recordDailyStockAndAutoPo({
      branchId,
      requestedByName,
      updates: items,
    });
    revalidateAllViews();
    return { ok: true as const, ...result };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Gagal menyimpan stok.",
    };
  }
}

export async function initializeEmptyInventoryAction(branchId: string) {
  const items = addInventorySeedForEmptyBranch(branchId);
  revalidateAllViews();
  return { ok: true as const, count: items.length };
}

export async function approvePurchaseOrder(
  poId: string,
  decision: "approved" | "rejected" = "approved"
) {
  const po = decidePurchaseOrder(poId, decision);
  if (!po) {
    return { ok: false as const, error: "Dokumen PO tidak ditemukan." };
  }
  revalidateAllViews();
  return { ok: true as const, po };
}

export async function createWasteLogAction(input: {
  branchId: string;
  itemId: string;
  quantity: number;
  reason: WasteReason;
  notes: string;
  reportedByName: string;
}) {
  if (!input.itemId || input.quantity <= 0) {
    return {
      ok: false as const,
      error: "Pilih bahan baku dan masukkan jumlah susut > 0.",
    };
  }
  try {
    const entry = addWasteEntry(input);
    revalidateAllViews();
    return { ok: true as const, entry };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Gagal mencatat waste.",
    };
  }
}

export async function resolveFeedbackAction(
  feedbackId: string,
  resolvedByName = "Kepala Shift"
) {
  const updated = markFeedbackResolved(feedbackId, resolvedByName);
  if (!updated) {
    return { ok: false as const, error: "Komplain tidak ditemukan." };
  }
  revalidateAllViews();
  return { ok: true as const, feedback: updated };
}

export async function redeemRewardAction(phoneOrCode: string) {
  const res = redeemLoyaltyStamps(phoneOrCode);
  if (res.ok) revalidateAllViews();
  return res;
}

export async function generateQrAction(branchId: string, orderCode?: string) {
  try {
    const qr = createSingleUseQrToken(branchId, orderCode);
    revalidateAllViews();
    return { ok: true as const, qr };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Gagal membuat QR.",
    };
  }
}

export async function saveRecipeAction(input: {
  id?: string;
  menuName: string;
  category: Recipe["category"];
  brewTempC: number;
  iceType: string;
  ingredientsText: string;
  stepsText: string;
}) {
  if (!input.menuName.trim() || !input.stepsText.trim()) {
    return {
      ok: false as const,
      error: "Nama menu dan langkah penyajian wajib diisi.",
    };
  }
  const recipe = upsertRecipe(input);
  revalidateAllViews();
  return { ok: true as const, recipe };
}

export async function saveLoyaltyConfigAction(input: {
  stampsRequired: number;
  firstScanBonusStamps: number;
  rewardLabel: string;
}) {
  const config = updateLoyaltyRules(input);
  revalidateAllViews();
  return { ok: true as const, config };
}

export async function submitBaristaQuizAction(input: {
  branchId: string;
  baristaName: string;
  score: number;
  totalQuestions: number;
}) {
  if (!input.baristaName.trim()) {
    return { ok: false as const, error: "Masukkan nama barista peserta kuis." };
  }
  const attempt = recordBaristaQuiz(input);
  revalidateAllViews();
  return { ok: true as const, attempt };
}
