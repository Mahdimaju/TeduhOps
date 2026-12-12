export type StaffRole = "barista" | "shift_lead" | "owner";
export type ShiftName = "pagi" | "siang" | "malam";
export type OrderStatus = "queued" | "brewing" | "completed" | "cancelled";
export type WasteReason =
  | "salah_racik"
  | "basi_kadaluarsa"
  | "tumpah"
  | "kalibrasi"
  | "lainnya";
export type PurchaseOrderStatus =
  | "auto_approved"
  | "pending_owner"
  | "approved"
  | "rejected"
  | "received";

export interface Branch {
  id: string;
  name: string;
  shortName: string;
  address: string;
  poApprovalLimit: number;
  targetWaitMin: number;
  baselineWaitLabel: string;
  baselineWastePct: number;
  baselineRepeatPct: number;
  targetRepeatPct: number;
  isActive: boolean;
}

export interface RecipeIngredient {
  item: string;
  qty: string;
}

export interface Recipe {
  id: string;
  menuName: string;
  category: "Espresso Based" | "Manual Brew" | "Non-Coffee";
  brewTempC: number;
  iceType: string;
  ingredients: RecipeIngredient[];
  stepsText: string;
  version: number;
  updatedAt: string;
}

export interface CalibrationLog {
  id: string;
  branchId: string;
  baristaName: string;
  shiftName: ShiftName;
  doseG: number;
  yieldG: number;
  timeSec: number;
  tasteNotes: string;
  isPassed: boolean;
  createdAt: string;
}

export interface BarOrderItem {
  menuName: string;
  qty: number;
  notes?: string;
}

export interface BarOrder {
  id: string;
  branchId: string;
  orderCode: string;
  customerName: string;
  items: BarOrderItem[];
  status: OrderStatus;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
}

export interface InventoryItem {
  id: string;
  branchId: string;
  itemName: string;
  unit: string;
  currentStock: number;
  parLevel: number;
  restockQty: number;
  unitCost: number;
  supplierName: string;
  updatedAt: string;
}

export interface PurchaseOrderLine {
  itemId: string;
  itemName: string;
  unit: string;
  orderQty: number;
  unitCost: number;
  subtotal: number;
}

export interface PurchaseOrder {
  id: string;
  poCode: string;
  branchId: string;
  requestedByName: string;
  items: PurchaseOrderLine[];
  totalEstimatedCost: number;
  status: PurchaseOrderStatus;
  approvedByName?: string;
  createdAt: string;
}

export interface WasteLog {
  id: string;
  branchId: string;
  itemId: string;
  itemName: string;
  unit: string;
  quantity: number;
  estimatedLossRp: number;
  reason: WasteReason;
  notes: string;
  reportedByName: string;
  createdAt: string;
}

export interface LoyaltyCustomer {
  id: string;
  phoneNumber: string;
  stampsCount: number;
  totalVisits: number;
  totalRedeemed: number;
  redeemCode?: string;
  lastVisitAt: string;
}

export interface QrToken {
  token: string;
  branchId: string;
  orderCode: string;
  isUsed: boolean;
  usedByCustomerId?: string;
  expiresAt: string;
  createdAt: string;
}

export interface CustomerFeedback {
  id: string;
  branchId: string;
  customerId?: string;
  phoneMasked: string;
  tasteRating: number;
  speedRating: number;
  comment: string;
  isResolved: boolean;
  resolvedByName?: string;
  createdAt: string;
}

export interface ShiftScheduleEntry {
  id: string;
  branchId: string;
  shiftName: ShiftName;
  leadName: string;
  baristas: string[];
  hoursLabel: string;
}

export interface BaristaQuizAttempt {
  id: string;
  branchId: string;
  baristaName: string;
  score: number;
  totalQuestions: number;
  passed: boolean;
  createdAt: string;
}

export interface LoyaltyConfig {
  stampsRequired: number;
  firstScanBonusStamps: number;
  rewardLabel: string;
  qrExpiryMinutes: number;
}

export interface WeeklyTrendPoint {
  weekLabel: string;
  avgWaitMin: number;
  wastePct: number;
  calibrationPct: number;
  isTargetMet: boolean;
}

export interface BranchKpiSummary {
  branch: Branch;
  avgWaitMinutes: number | null;
  activeQueueCount: number;
  lateOrdersCount: number;
  wastePct: number;
  wasteLossRp: number;
  calibrationCompliancePct: number;
  calibratedShiftsToday: number;
  lowStockCount: number;
  unresolvedComplaintsCount: number;
  avgRating: number | null;
  dailyStampsIssued: number;
  totalRewardsRedeemed: number;
  repeatOrderPct: number;
}

export interface TeduhStoreData {
  datasetMode: "simulation" | "empty";
  revision: number;
  loyaltyConfig: LoyaltyConfig;
  branches: Branch[];
  recipes: Recipe[];
  calibrationLogs: CalibrationLog[];
  barOrders: BarOrder[];
  inventoryItems: InventoryItem[];
  purchaseOrders: PurchaseOrder[];
  wasteLogs: WasteLog[];
  loyaltyCustomers: LoyaltyCustomer[];
  qrTokens: QrToken[];
  customerFeedbacks: CustomerFeedback[];
  shiftSchedules: ShiftScheduleEntry[];
  quizAttempts: BaristaQuizAttempt[];
  weeklyTrends: WeeklyTrendPoint[];
}
