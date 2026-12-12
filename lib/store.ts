import { EventEmitter } from "node:events";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type {
  BarOrder,
  BarOrderItem,
  Branch,
  BranchKpiSummary,
  CalibrationLog,
  CustomerFeedback,
  LoyaltyCustomer,
  OrderStatus,
  PurchaseOrder,
  PurchaseOrderLine,
  QrToken,
  Recipe,
  ShiftName,
  TeduhStoreData,
  WasteReason,
} from "./types";

// shortcut: single-node JSON store + SSE event bus for zero-config MVP run; switch data calls to Supabase Postgres + Realtime (supabase/schema.sql) before multi-instance deploy.

function getDbPaths() {
  const subdir = process.env.TEDUHOPS_DB_SUBDIR || "live";
  const dir = path.join(process.cwd(), ".data", subdir);
  return { dir, file: path.join(dir, "teduhops-db.json") };
}

const globalBus = globalThis as unknown as {
  __teduhBus?: EventEmitter;
};
if (!globalBus.__teduhBus) {
  globalBus.__teduhBus = new EventEmitter();
  globalBus.__teduhBus.setMaxListeners(100);
}
export const storeEvents = globalBus.__teduhBus;

const BRANCHES_SEED: Branch[] = [
  {
    id: "cabang-utama",
    name: "Cabang Utama • Diponegoro",
    shortName: "Cabang Utama",
    address: "Jl. Diponegoro No. 18 (Flagship)",
    poApprovalLimit: 1_000_000,
    targetWaitMin: 5,
    baselineWaitLabel: "11-15 mnt",
    baselineWastePct: 7,
    baselineRepeatPct: 41,
    targetRepeatPct: 50,
    isActive: true,
  },
  {
    id: "cabang-2",
    name: "Cabang 2 • Sudirman",
    shortName: "Cabang 2",
    address: "Jl. Jend. Sudirman Kav. 9",
    poApprovalLimit: 1_000_000,
    targetWaitMin: 6,
    baselineWaitLabel: "11-15 mnt",
    baselineWastePct: 12,
    baselineRepeatPct: 24,
    targetRepeatPct: 35,
    isActive: true,
  },
  {
    id: "cabang-3",
    name: "Cabang 3 • Lingkar Kampus",
    shortName: "Cabang 3",
    address: "Jl. Pendidikan Raya No. 4",
    poApprovalLimit: 1_000_000,
    targetWaitMin: 6,
    baselineWaitLabel: "11-15 mnt",
    baselineWastePct: 12,
    baselineRepeatPct: 24,
    targetRepeatPct: 35,
    isActive: true,
  },
];

const RECIPES_SEED: Recipe[] = [
  {
    id: "rcp-kopi-susu-teduh",
    menuName: "Es Kopi Susu Teduh",
    category: "Espresso Based",
    brewTempC: 93,
    iceType: "Cube Ice 120g",
    ingredients: [
      { item: "Double Ristretto Blend Teduh", qty: "36g (dose 18.5g, 27-30 dtk)" },
      { item: "Susu Segar Pasteurisasi Dingin", qty: "130ml" },
      { item: "Gula Aren Cair Standar", qty: "22ml" },
      { item: "Es Batu Kristal", qty: "120g" },
    ],
    stepsText:
      "1. Tuang 22ml gula aren ke dasar cup 14oz.\n2. Masukkan 120g es batu kristal.\n3. Tuang 130ml susu segar dingin (4-6°C).\n4. Ekstrak 36g espresso (93°C) langsung di atas lapisan susu.",
    version: 3,
    updatedAt: "2026-12-10T08:00:00.000Z",
  },
  {
    id: "rcp-americano-dingin",
    menuName: "Iced Americano Arabika",
    category: "Espresso Based",
    brewTempC: 93,
    iceType: "Cube Ice 140g",
    ingredients: [
      { item: "Double Espresso House Blend", qty: "38g (dose 18.5g, 28 dtk)" },
      { item: "Air Mineral Dingin", qty: "140ml" },
      { item: "Es Batu Kristal", qty: "140g" },
    ],
    stepsText:
      "1. Isi cup 14oz dengan 140g es batu dan 140ml air mineral.\n2. Tuang 38g double espresso segar di atas air dingin agar crema utuh.",
    version: 2,
    updatedAt: "2026-12-10T08:00:00.000Z",
  },
  {
    id: "rcp-caffe-latte-panas",
    menuName: "Hot Caffe Latte 8oz",
    category: "Espresso Based",
    brewTempC: 93,
    iceType: "Tanpa Es (Hot)",
    ingredients: [
      { item: "Single/Double Espresso", qty: "34g (dose 18g, 27 dtk)" },
      { item: "Susu Segar Steamed", qty: "170ml (suhu akhir 58-62°C)" },
    ],
    stepsText:
      "1. Ekstrak espresso ke cangkir keramik 8oz yang sudah dihangatkan.\n2. Steam 170ml susu segar hingga microfoam halus (maks 62°C agar tidak gosong).\n3. Tuang stabil dari ketinggian 5cm lalu rapatkan spout untuk penutup.",
    version: 1,
    updatedAt: "2026-12-10T08:00:00.000Z",
  },
  {
    id: "rcp-v60-bajawa",
    menuName: "V60 Flores Bajawa",
    category: "Manual Brew",
    brewTempC: 91,
    iceType: "Opsional Japanese Iced 100g",
    ingredients: [
      { item: "Biji Arabika Flores Bajawa (Giling Medium)", qty: "15g" },
      { item: "Air Seduh TDS 90-110 ppm", qty: "225ml (rasio 1:15)" },
    ],
    stepsText:
      "1. Bilas kertas filter V60 dengan air panas dan buang air bilasan.\n2. Blooming 45ml selama 35 detik.\n3. Tuang bertahap hingga 135ml (1:15) dan 225ml (selesai total 2m 15d).",
    version: 2,
    updatedAt: "2026-12-10T08:00:00.000Z",
  },
  {
    id: "rcp-matcha-oat",
    menuName: "Uji Matcha Oat Dingin",
    category: "Non-Coffee",
    brewTempC: 78,
    iceType: "Cube Ice 120g",
    ingredients: [
      { item: "Bubuk Matcha Uji Grade Barista", qty: "4g (ayak halus)" },
      { item: "Air Hangat 78°C (Whisk)", qty: "35ml" },
      { item: "Oat Milk Dingin", qty: "135ml" },
      { item: "Simple Syrup", qty: "12ml" },
    ],
    stepsText:
      "1. Ayak 4g matcha ke chawan, whisk zig-zag dengan 35ml air 78°C hingga tanpa gumpalan.\n2. Siapkan cup berisi 120g es, 12ml simple syrup, dan 135ml oat milk.\n3. Tuang hasil kocokan matcha perlahan di atas permukaan oat milk.",
    version: 1,
    updatedAt: "2026-12-10T08:00:00.000Z",
  },
];

function minutesAgo(mins: number): string {
  return new Date(Date.now() - mins * 60_000).toISOString();
}

function hoursFromNow(hours: number): string {
  return new Date(Date.now() + hours * 3_600_000).toISOString();
}

export function buildSeedStore(
  mode: "simulation" | "empty" = "simulation"
): TeduhStoreData {
  if (mode === "empty") {
    return {
      datasetMode: "empty",
      revision: 1,
      loyaltyConfig: {
        stampsRequired: 5,
        firstScanBonusStamps: 1,
        rewardLabel: "1 Es Kopi Susu Teduh Gratis",
        qrExpiryMinutes: 15,
      },
      branches: BRANCHES_SEED,
      recipes: RECIPES_SEED,
      calibrationLogs: [],
      barOrders: [],
      inventoryItems: [],
      purchaseOrders: [],
      wasteLogs: [],
      loyaltyCustomers: [],
      qrTokens: [],
      customerFeedbacks: [],
      shiftSchedules: [],
      quizAttempts: [],
      weeklyTrends: [],
    };
  }

  return {
    datasetMode: "simulation",
    revision: 1,
    loyaltyConfig: {
      stampsRequired: 5,
      firstScanBonusStamps: 1,
      rewardLabel: "1 Es Kopi Susu Teduh Gratis",
      qrExpiryMinutes: 15,
    },
    branches: BRANCHES_SEED,
    recipes: RECIPES_SEED,
    calibrationLogs: [
      {
        id: "cal-1",
        branchId: "cabang-utama",
        baristaName: "Raka (Simulasi)",
        shiftName: "pagi",
        doseG: 18.5,
        yieldG: 37,
        timeSec: 28,
        tasteNotes: "Manis gula aren seimbang, body tebal, tidak sepat",
        isPassed: true,
        createdAt: minutesAgo(180),
      },
      {
        id: "cal-2",
        branchId: "cabang-2",
        baristaName: "Nadia (Simulasi)",
        shiftName: "pagi",
        doseG: 18.4,
        yieldG: 36.8,
        timeSec: 27,
        tasteNotes: "Karamel bersih, keasaman rendah",
        isPassed: true,
        createdAt: minutesAgo(170),
      },
    ],
    barOrders: [
      {
        id: "ord-101",
        branchId: "cabang-utama",
        orderCode: "TD-104",
        customerName: "Meja 03 (Simulasi)",
        items: [
          { menuName: "Es Kopi Susu Teduh", qty: 2, notes: "1 less sugar" },
          { menuName: "Uji Matcha Oat Dingin", qty: 1 },
        ],
        status: "brewing",
        createdAt: minutesAgo(4.2),
        startedAt: minutesAgo(2.5),
      },
      {
        id: "ord-102",
        branchId: "cabang-utama",
        orderCode: "TD-105",
        customerName: "Bawa Pulang #12 (Simulasi)",
        items: [{ menuName: "Iced Americano Arabika", qty: 1 }],
        status: "queued",
        createdAt: minutesAgo(1.6),
      },
      {
        id: "ord-103",
        branchId: "cabang-utama",
        orderCode: "TD-103",
        customerName: "Meja 01 (Simulasi)",
        items: [{ menuName: "V60 Flores Bajawa", qty: 1, notes: "Panas" }],
        status: "brewing",
        createdAt: minutesAgo(5.6),
        startedAt: minutesAgo(4.8),
      },
      {
        id: "ord-104",
        branchId: "cabang-utama",
        orderCode: "TD-102",
        customerName: "Meja 06 (Simulasi)",
        items: [{ menuName: "Es Kopi Susu Teduh", qty: 1 }],
        status: "completed",
        createdAt: minutesAgo(26),
        startedAt: minutesAgo(25),
        completedAt: minutesAgo(21.5),
      },
      {
        id: "ord-201",
        branchId: "cabang-2",
        orderCode: "SD-088",
        customerName: "Meja 02 (Simulasi)",
        items: [{ menuName: "Es Kopi Susu Teduh", qty: 2 }],
        status: "queued",
        createdAt: minutesAgo(2.2),
      },
      {
        id: "ord-202",
        branchId: "cabang-2",
        orderCode: "SD-087",
        customerName: "Takeaway #07 (Simulasi)",
        items: [{ menuName: "Hot Caffe Latte 8oz", qty: 1 }],
        status: "completed",
        createdAt: minutesAgo(35),
        startedAt: minutesAgo(34),
        completedAt: minutesAgo(28.6),
      },
      {
        id: "ord-301",
        branchId: "cabang-3",
        orderCode: "KP-051",
        customerName: "Meja 05 (Simulasi)",
        items: [
          { menuName: "Es Kopi Susu Teduh", qty: 3, notes: "2 normal, 1 oat" },
        ],
        status: "brewing",
        createdAt: minutesAgo(6.1),
        startedAt: minutesAgo(5.2),
      },
      {
        id: "ord-302",
        branchId: "cabang-3",
        orderCode: "KP-050",
        customerName: "Meja 08 (Simulasi)",
        items: [{ menuName: "Iced Americano Arabika", qty: 2 }],
        status: "completed",
        createdAt: minutesAgo(42),
        startedAt: minutesAgo(40),
        completedAt: minutesAgo(33.4),
      },
    ],
    inventoryItems: [
      {
        id: "inv-u-1",
        branchId: "cabang-utama",
        itemName: "Biji Kopi House Blend Teduh",
        unit: "gram",
        currentStock: 6500,
        parLevel: 4000,
        restockQty: 6000,
        unitCost: 240,
        supplierName: "Roastery Teduh Sentral",
        updatedAt: minutesAgo(120),
      },
      {
        id: "inv-u-2",
        branchId: "cabang-utama",
        itemName: "Susu Segar Pasteurisasi",
        unit: "ml",
        currentStock: 11000,
        parLevel: 12000,
        restockQty: 20000,
        unitCost: 22,
        supplierName: "Dairy Segar Jawa",
        updatedAt: minutesAgo(120),
      },
      {
        id: "inv-u-3",
        branchId: "cabang-utama",
        itemName: "Sirup Gula Aren Organik",
        unit: "ml",
        currentStock: 4200,
        parLevel: 3000,
        restockQty: 5000,
        unitCost: 48,
        supplierName: "Aren Nusantara",
        updatedAt: minutesAgo(120),
      },
      {
        id: "inv-u-4",
        branchId: "cabang-utama",
        itemName: "Cup 14oz + Lid Rapat",
        unit: "pcs",
        currentStock: 340,
        parLevel: 250,
        restockQty: 500,
        unitCost: 950,
        supplierName: "Kemasan Bar Jaya",
        updatedAt: minutesAgo(120),
      },
      {
        id: "inv-2-1",
        branchId: "cabang-2",
        itemName: "Biji Kopi House Blend Teduh",
        unit: "gram",
        currentStock: 2800,
        parLevel: 3500,
        restockQty: 6000,
        unitCost: 240,
        supplierName: "Roastery Teduh Sentral",
        updatedAt: minutesAgo(95),
      },
      {
        id: "inv-2-2",
        branchId: "cabang-2",
        itemName: "Susu Segar Pasteurisasi",
        unit: "ml",
        currentStock: 14500,
        parLevel: 10000,
        restockQty: 18000,
        unitCost: 22,
        supplierName: "Dairy Segar Jawa",
        updatedAt: minutesAgo(95),
      },
      {
        id: "inv-2-3",
        branchId: "cabang-2",
        itemName: "Cup 14oz + Lid Rapat",
        unit: "pcs",
        currentStock: 190,
        parLevel: 250,
        restockQty: 500,
        unitCost: 950,
        supplierName: "Kemasan Bar Jaya",
        updatedAt: minutesAgo(95),
      },
      {
        id: "inv-3-1",
        branchId: "cabang-3",
        itemName: "Biji Kopi House Blend Teduh",
        unit: "gram",
        currentStock: 2400,
        parLevel: 3500,
        restockQty: 6000,
        unitCost: 240,
        supplierName: "Roastery Teduh Sentral",
        updatedAt: minutesAgo(80),
      },
      {
        id: "inv-3-2",
        branchId: "cabang-3",
        itemName: "Susu Segar Pasteurisasi",
        unit: "ml",
        currentStock: 7500,
        parLevel: 10000,
        restockQty: 20000,
        unitCost: 22,
        supplierName: "Dairy Segar Jawa",
        updatedAt: minutesAgo(80),
      },
      {
        id: "inv-3-3",
        branchId: "cabang-3",
        itemName: "Oat Milk Barista Edition",
        unit: "ml",
        currentStock: 3000,
        parLevel: 4000,
        restockQty: 8000,
        unitCost: 42,
        supplierName: "Oat Distribusi",
        updatedAt: minutesAgo(80),
      },
    ],
    purchaseOrders: [
      {
        id: "po-sim-1",
        poCode: "PO-C2-019",
        branchId: "cabang-2",
        requestedByName: "Kepala Shift Cabang 2 (Simulasi)",
        items: [
          {
            itemId: "inv-2-1",
            itemName: "Biji Kopi House Blend Teduh",
            unit: "gram",
            orderQty: 6000,
            unitCost: 240,
            subtotal: 1_440_000,
          },
          {
            itemId: "inv-2-3",
            itemName: "Cup 14oz + Lid Rapat",
            unit: "pcs",
            orderQty: 500,
            unitCost: 950,
            subtotal: 475_000,
          },
        ],
        totalEstimatedCost: 1_915_000,
        status: "pending_owner",
        createdAt: minutesAgo(65),
      },
      {
        id: "po-sim-2",
        poCode: "PO-CU-018",
        branchId: "cabang-utama",
        requestedByName: "Kepala Shift Utama (Simulasi)",
        items: [
          {
            itemId: "inv-u-2",
            itemName: "Susu Segar Pasteurisasi",
            unit: "ml",
            orderQty: 20000,
            unitCost: 22,
            subtotal: 440_000,
          },
        ],
        totalEstimatedCost: 440_000,
        status: "auto_approved",
        createdAt: minutesAgo(110),
      },
    ],
    wasteLogs: [
      {
        id: "wst-1",
        branchId: "cabang-utama",
        itemId: "inv-u-1",
        itemName: "Biji Kopi House Blend Teduh",
        unit: "gram",
        quantity: 95,
        estimatedLossRp: 22_800,
        reason: "kalibrasi",
        notes: "Dial-in pagi 5 shot penyesuaian grind size",
        reportedByName: "Raka (Simulasi)",
        createdAt: minutesAgo(175),
      },
      {
        id: "wst-2",
        branchId: "cabang-2",
        itemId: "inv-2-2",
        itemName: "Susu Segar Pasteurisasi",
        unit: "ml",
        quantity: 650,
        estimatedLossRp: 14_300,
        reason: "salah_racik",
        notes: "Salah baca catatan oat milk vs susu segar",
        reportedByName: "Nadia (Simulasi)",
        createdAt: minutesAgo(90),
      },
      {
        id: "wst-3",
        branchId: "cabang-3",
        itemId: "inv-3-2",
        itemName: "Susu Segar Pasteurisasi",
        unit: "ml",
        quantity: 1200,
        estimatedLossRp: 26_400,
        reason: "basi_kadaluarsa",
        notes: "1 karton terbuka melewati batas jam simpan chiller",
        reportedByName: "Damar (Simulasi)",
        createdAt: minutesAgo(50),
      },
    ],
    loyaltyCustomers: [
      {
        id: "cust-sim-1",
        phoneNumber: "081200001111",
        stampsCount: 4,
        totalVisits: 9,
        totalRedeemed: 1,
        lastVisitAt: minutesAgo(30),
      },
      {
        id: "cust-sim-2",
        phoneNumber: "081200002222",
        stampsCount: 5,
        totalVisits: 5,
        totalRedeemed: 0,
        redeemCode: "TEDUH-FREE-2222",
        lastVisitAt: minutesAgo(15),
      },
    ],
    qrTokens: [
      {
        token: "demo-struk-utama-01",
        branchId: "cabang-utama",
        orderCode: "TD-104",
        isUsed: false,
        expiresAt: hoursFromNow(12),
        createdAt: minutesAgo(5),
      },
      {
        token: "demo-struk-cabang3-02",
        branchId: "cabang-3",
        orderCode: "KP-050",
        isUsed: false,
        expiresAt: hoursFromNow(12),
        createdAt: minutesAgo(4),
      },
    ],
    customerFeedbacks: [
      {
        id: "fb-1",
        branchId: "cabang-3",
        phoneMasked: "0812••••3301 (Simulasi)",
        tasteRating: 3,
        speedRating: 2,
        comment: "Antrean jam makan siang agak lama, es kopi susu kurang dingin.",
        isResolved: false,
        createdAt: minutesAgo(22),
      },
      {
        id: "fb-2",
        branchId: "cabang-utama",
        phoneMasked: "0812••••1111 (Simulasi)",
        tasteRating: 5,
        speedRating: 5,
        comment: "Rasa konsisten, 3 menit langsung siap.",
        isResolved: true,
        resolvedByName: "Otomatis (Rating Baik)",
        createdAt: minutesAgo(28),
      },
      {
        id: "fb-3",
        branchId: "cabang-2",
        phoneMasked: "0812••••4410 (Simulasi)",
        tasteRating: 2,
        speedRating: 4,
        comment: "Espresso terasa agak pahit gosong pagi ini.",
        isResolved: false,
        createdAt: minutesAgo(38),
      },
    ],
    shiftSchedules: [
      {
        id: "sch-u-pagi",
        branchId: "cabang-utama",
        shiftName: "pagi",
        leadName: "Sinta (Simulasi)",
        baristas: ["Raka", "Bima"],
        hoursLabel: "07:00 - 15:00",
      },
      {
        id: "sch-u-sore",
        branchId: "cabang-utama",
        shiftName: "siang",
        leadName: "Ardi (Simulasi)",
        baristas: ["Tari", "Gilang"],
        hoursLabel: "14:30 - 22:30",
      },
      {
        id: "sch-2-pagi",
        branchId: "cabang-2",
        shiftName: "pagi",
        leadName: "Fajar (Simulasi)",
        baristas: ["Nadia", "Reno"],
        hoursLabel: "07:00 - 15:00",
      },
      {
        id: "sch-3-pagi",
        branchId: "cabang-3",
        shiftName: "pagi",
        leadName: "Damar (Simulasi)",
        baristas: ["Vina", "Bagas"],
        hoursLabel: "07:30 - 15:30",
      },
    ],
    quizAttempts: [
      {
        id: "qz-1",
        branchId: "cabang-utama",
        baristaName: "Bima (Simulasi)",
        score: 6,
        totalQuestions: 6,
        passed: true,
        createdAt: minutesAgo(240),
      },
    ],
    weeklyTrends: [
      {
        weekLabel: "M1 (Baseline)",
        avgWaitMin: 12.8,
        wastePct: 10.3,
        calibrationPct: 12,
        isTargetMet: false,
      },
      {
        weekLabel: "M2",
        avgWaitMin: 10.4,
        wastePct: 8.7,
        calibrationPct: 48,
        isTargetMet: false,
      },
      {
        weekLabel: "M3",
        avgWaitMin: 8.2,
        wastePct: 6.9,
        calibrationPct: 71,
        isTargetMet: false,
      },
      {
        weekLabel: "M4",
        avgWaitMin: 6.9,
        wastePct: 5.5,
        calibrationPct: 84,
        isTargetMet: false,
      },
      {
        weekLabel: "M5",
        avgWaitMin: 5.9,
        wastePct: 4.6,
        calibrationPct: 91,
        isTargetMet: false,
      },
      {
        weekLabel: "M6 (Simulasi Berjalan)",
        avgWaitMin: 5.2,
        wastePct: 3.9,
        calibrationPct: 95,
        isTargetMet: true,
      },
    ],
  };
}

function ensureDbFile(): TeduhStoreData {
  const { dir, file } = getDbPaths();
  if (!fs.existsSync(/* turbopackIgnore: true */ dir)) {
    fs.mkdirSync(/* turbopackIgnore: true */ dir, { recursive: true });
  }
  if (!fs.existsSync(/* turbopackIgnore: true */ file)) {
    const initial = buildSeedStore("simulation");
    fs.writeFileSync(
      /* turbopackIgnore: true */ file,
      JSON.stringify(initial, null, 2),
      "utf8"
    );
    return initial;
  }
  try {
    const raw = fs.readFileSync(/* turbopackIgnore: true */ file, "utf8");
    return JSON.parse(raw) as TeduhStoreData;
  } catch {
    const fallback = buildSeedStore("simulation");
    fs.writeFileSync(
      /* turbopackIgnore: true */ file,
      JSON.stringify(fallback, null, 2),
      "utf8"
    );
    return fallback;
  }
}

function saveStore(data: TeduhStoreData, eventType: string): TeduhStoreData {
  const { dir, file } = getDbPaths();
  data.revision = (data.revision || 0) + 1;
  if (!fs.existsSync(/* turbopackIgnore: true */ dir)) {
    fs.mkdirSync(/* turbopackIgnore: true */ dir, { recursive: true });
  }
  const tmpFile = `${file}.tmp`;
  fs.writeFileSync(
    /* turbopackIgnore: true */ tmpFile,
    JSON.stringify(data, null, 2),
    "utf8"
  );
  fs.renameSync(
    /* turbopackIgnore: true */ tmpFile,
    /* turbopackIgnore: true */ file
  );
  storeEvents.emit("change", {
    type: eventType,
    revision: data.revision,
    at: new Date().toISOString(),
  });
  return data;
}

export function readStore(): TeduhStoreData {
  return ensureDbFile();
}

export function getLatestValidQr(store: TeduhStoreData): QrToken | null {
  const now = Date.now();
  return (
    store.qrTokens.find(
      (t) => !t.isUsed && new Date(t.expiresAt).getTime() > now
    ) ?? null
  );
}

export function getQrTokenStatus(
  store: TeduhStoreData,
  token: string
): {
  qr: QrToken | undefined;
  tokenState: "valid" | "used" | "expired" | "not_found";
} {
  const qr = store.qrTokens.find((t) => t.token === token);
  if (!qr) return { qr: undefined, tokenState: "not_found" };
  if (qr.isUsed) return { qr, tokenState: "used" };
  if (new Date(qr.expiresAt).getTime() < Date.now()) {
    return { qr, tokenState: "expired" };
  }
  return { qr, tokenState: "valid" };
}

export function resetStoreMode(mode: "simulation" | "empty"): TeduhStoreData {
  const next = buildSeedStore(mode);
  return saveStore(next, `dataset:${mode}`);
}

export function normalizePhone(input: string): string {
  const digits = input.replace(/\D/g, "");
  if (digits.startsWith("62")) return `0${digits.slice(2)}`;
  if (digits.startsWith("8")) return `0${digits}`;
  return digits;
}

export function maskPhone(phone: string): string {
  if (phone.length < 8) return phone;
  return `${phone.slice(0, 4)}••••${phone.slice(-4)}`;
}

export function addCalibrationLog(input: {
  branchId: string;
  baristaName: string;
  shiftName: ShiftName;
  doseG: number;
  yieldG: number;
  timeSec: number;
  tasteNotes: string;
}): CalibrationLog {
  const store = ensureDbFile();
  const isPassed =
    input.doseG >= 17 &&
    input.doseG <= 20.5 &&
    input.yieldG >= 30 &&
    input.yieldG <= 44 &&
    input.timeSec >= 23 &&
    input.timeSec <= 34;

  const entry: CalibrationLog = {
    id: `cal-${crypto.randomUUID().slice(0, 8)}`,
    branchId: input.branchId,
    baristaName: input.baristaName.trim(),
    shiftName: input.shiftName,
    doseG: Number(input.doseG),
    yieldG: Number(input.yieldG),
    timeSec: Math.round(Number(input.timeSec)),
    tasteNotes: input.tasteNotes.trim() || "Sesuai standar ekstraksi",
    isPassed,
    createdAt: new Date().toISOString(),
  };
  store.calibrationLogs.unshift(entry);
  saveStore(store, "calibration:created");
  return entry;
}

export function addBarOrder(input: {
  branchId: string;
  customerName: string;
  items: BarOrderItem[];
}): { order: BarOrder; qrToken: QrToken } {
  const store = ensureDbFile();
  const prefix =
    input.branchId === "cabang-utama"
      ? "TD"
      : input.branchId === "cabang-2"
        ? "SD"
        : "KP";
  const seq = 106 + store.barOrders.length;
  const orderCode = `${prefix}-${seq}`;
  const now = new Date().toISOString();

  const order: BarOrder = {
    id: `ord-${crypto.randomUUID().slice(0, 8)}`,
    branchId: input.branchId,
    orderCode,
    customerName: input.customerName.trim() || "Pelanggan Walk-in",
    items: input.items.filter((i) => i.qty > 0),
    status: "queued",
    createdAt: now,
  };
  store.barOrders.push(order);

  const qrToken: QrToken = {
    token: crypto.randomUUID(),
    branchId: input.branchId,
    orderCode,
    isUsed: false,
    expiresAt: new Date(
      Date.now() + store.loyaltyConfig.qrExpiryMinutes * 60_000
    ).toISOString(),
    createdAt: now,
  };
  store.qrTokens.unshift(qrToken);
  saveStore(store, "bar_order:created");
  return { order, qrToken };
}

export function transitionOrderStatus(
  orderId: string,
  nextStatus: OrderStatus
): BarOrder | null {
  const store = ensureDbFile();
  const target = store.barOrders.find((o) => o.id === orderId);
  if (!target) return null;

  const now = new Date().toISOString();
  target.status = nextStatus;
  if (nextStatus === "brewing" && !target.startedAt) {
    target.startedAt = now;
  }
  if (nextStatus === "completed") {
    if (!target.startedAt) target.startedAt = now;
    target.completedAt = now;
  }
  saveStore(store, "bar_order:updated");
  return target;
}

export function recordDailyStockAndAutoPo(input: {
  branchId: string;
  requestedByName: string;
  updates: { itemId: string; currentStock: number }[];
}): { updatedCount: number; createdPo: PurchaseOrder | null } {
  const store = ensureDbFile();
  const branch = store.branches.find((b) => b.id === input.branchId);
  if (!branch) {
    throw new Error("Cabang tidak ditemukan.");
  }

  const now = new Date().toISOString();
  const lowLines: PurchaseOrderLine[] = [];
  let updatedCount = 0;

  for (const upd of input.updates) {
    const item = store.inventoryItems.find(
      (inv) => inv.id === upd.itemId && inv.branchId === input.branchId
    );
    if (!item) continue;
    item.currentStock = Math.max(0, Number(upd.currentStock));
    item.updatedAt = now;
    updatedCount += 1;

    if (item.currentStock <= item.parLevel) {
      const needed = Math.max(
        item.restockQty,
        item.parLevel * 2 - item.currentStock
      );
      lowLines.push({
        itemId: item.id,
        itemName: item.itemName,
        unit: item.unit,
        orderQty: needed,
        unitCost: item.unitCost,
        subtotal: Math.round(needed * item.unitCost),
      });
    }
  }

  let createdPo: PurchaseOrder | null = null;
  if (lowLines.length > 0) {
    const totalEstimatedCost = lowLines.reduce((acc, l) => acc + l.subtotal, 0);
    // FR-C3: PO within branch ceiling is auto-approved for shift lead; above ceiling enters Owner 1-click queue.
    const status =
      totalEstimatedCost <= branch.poApprovalLimit
        ? "auto_approved"
        : "pending_owner";

    createdPo = {
      id: `po-${crypto.randomUUID().slice(0, 8)}`,
      poCode: `PO-${branch.shortName.replace(/\s+/g, "").slice(0, 4).toUpperCase()}-${100 + store.purchaseOrders.length}`,
      branchId: input.branchId,
      requestedByName: input.requestedByName.trim() || "Kepala Shift",
      items: lowLines,
      totalEstimatedCost,
      status,
      createdAt: now,
    };
    store.purchaseOrders.unshift(createdPo);
  }

  saveStore(store, "inventory:opname");
  return { updatedCount, createdPo };
}

export function decidePurchaseOrder(
  poId: string,
  decision: "approved" | "rejected",
  approverName = "Pemilik Kopi Teduh"
): PurchaseOrder | null {
  const store = ensureDbFile();
  const po = store.purchaseOrders.find((p) => p.id === poId);
  if (!po) return null;

  po.status = decision;
  po.approvedByName = approverName;

  if (decision === "approved") {
    for (const line of po.items) {
      const inv = store.inventoryItems.find((i) => i.id === line.itemId);
      if (inv) {
        inv.currentStock += line.orderQty;
        inv.updatedAt = new Date().toISOString();
      }
    }
  }

  saveStore(store, `po:${decision}`);
  return po;
}

export function addWasteEntry(input: {
  branchId: string;
  itemId: string;
  quantity: number;
  reason: WasteReason;
  notes: string;
  reportedByName: string;
}) {
  const store = ensureDbFile();
  const item = store.inventoryItems.find(
    (i) => i.id === input.itemId && i.branchId === input.branchId
  );
  if (!item) {
    throw new Error("Bahan inventaris tidak ditemukan pada cabang ini.");
  }

  const qty = Math.max(0, Number(input.quantity));
  item.currentStock = Math.max(0, item.currentStock - qty);
  item.updatedAt = new Date().toISOString();

  const entry = {
    id: `wst-${crypto.randomUUID().slice(0, 8)}`,
    branchId: input.branchId,
    itemId: item.id,
    itemName: item.itemName,
    unit: item.unit,
    quantity: qty,
    estimatedLossRp: Math.round(qty * item.unitCost),
    reason: input.reason,
    notes: input.notes.trim(),
    reportedByName: input.reportedByName.trim() || "Staf Shift",
    createdAt: new Date().toISOString(),
  };
  store.wasteLogs.unshift(entry);
  saveStore(store, "waste:created");
  return entry;
}

export function createSingleUseQrToken(
  branchId: string,
  orderCode?: string
): QrToken {
  const store = ensureDbFile();
  const branchExists = store.branches.some((b) => b.id === branchId);
  if (!branchExists) {
    throw new Error("Cabang tidak valid.");
  }
  const now = new Date();
  const qr: QrToken = {
    token: crypto.randomUUID(),
    branchId,
    orderCode: orderCode?.trim() || `WALK-${100 + store.qrTokens.length}`,
    isUsed: false,
    expiresAt: new Date(
      now.getTime() + store.loyaltyConfig.qrExpiryMinutes * 60_000
    ).toISOString(),
    createdAt: now.toISOString(),
  };
  store.qrTokens.unshift(qr);
  saveStore(store, "qr:generated");
  return qr;
}

export function claimQrTokenAtomic(input: {
  token: string;
  phoneNumber: string;
  tasteRating: number;
  speedRating: number;
  comment?: string;
}):
  | {
      ok: true;
      stampsAdded: number;
      isFirstVisitBonus: boolean;
      customer: LoyaltyCustomer;
      feedback: CustomerFeedback;
      escalatedToShiftLead: boolean;
    }
  | {
      ok: false;
      code: "NOT_FOUND" | "ALREADY_USED" | "EXPIRED" | "INVALID_INPUT";
      message: string;
    } {
  const store = ensureDbFile();
  const normalizedPhone = normalizePhone(input.phoneNumber);
  if (normalizedPhone.length < 9 || normalizedPhone.length > 15) {
    return {
      ok: false,
      code: "INVALID_INPUT",
      message: "Masukkan nomor WhatsApp yang valid (9-15 digit).",
    };
  }
  if (
    input.tasteRating < 1 ||
    input.tasteRating > 5 ||
    input.speedRating < 1 ||
    input.speedRating > 5
  ) {
    return {
      ok: false,
      code: "INVALID_INPUT",
      message: "Pilih rating rasa dan kecepatan antara 1 sampai 5 bintang.",
    };
  }

  const qr = store.qrTokens.find((t) => t.token === input.token);
  if (!qr) {
    return {
      ok: false,
      code: "NOT_FOUND",
      message: "Token QR tidak ditemukan. Minta kasir mencetak QR transaksi baru.",
    };
  }
  if (qr.isUsed) {
    return {
      ok: false,
      code: "ALREADY_USED",
      message: "Token QR ini sudah pernah diklaim. Satu struk hanya berlaku satu kali.",
    };
  }
  if (new Date(qr.expiresAt).getTime() < Date.now()) {
    return {
      ok: false,
      code: "EXPIRED",
      message: "Masa berlaku token QR (15 menit) telah habis.",
    };
  }

  const now = new Date().toISOString();
  let customer = store.loyaltyCustomers.find(
    (c) => c.phoneNumber === normalizedPhone
  );
  let isFirstVisitBonus = false;
  let stampsAdded = 1;

  if (!customer) {
    isFirstVisitBonus = true;
    stampsAdded = 1 + store.loyaltyConfig.firstScanBonusStamps;
    customer = {
      id: `cust-${crypto.randomUUID().slice(0, 8)}`,
      phoneNumber: normalizedPhone,
      stampsCount: stampsAdded,
      totalVisits: 1,
      totalRedeemed: 0,
      lastVisitAt: now,
    };
    store.loyaltyCustomers.unshift(customer);
  } else {
    customer.stampsCount += 1;
    customer.totalVisits += 1;
    customer.lastVisitAt = now;
  }

  if (
    customer.stampsCount >= store.loyaltyConfig.stampsRequired &&
    !customer.redeemCode
  ) {
    customer.redeemCode = `TEDUH-FREE-${normalizedPhone.slice(-4)}-${Math.floor(
      10 + (store.revision % 89)
    )}`;
  }

  // Atomic single-use token lock within the same store write.
  qr.isUsed = true;
  qr.usedByCustomerId = customer.id;

  const escalatedToShiftLead =
    input.tasteRating <= 3 || input.speedRating <= 3;

  const feedback: CustomerFeedback = {
    id: `fb-${crypto.randomUUID().slice(0, 8)}`,
    branchId: qr.branchId,
    customerId: customer.id,
    phoneMasked: maskPhone(normalizedPhone),
    tasteRating: Math.round(input.tasteRating),
    speedRating: Math.round(input.speedRating),
    comment: (input.comment || "").trim(),
    isResolved: !escalatedToShiftLead,
    resolvedByName: escalatedToShiftLead ? undefined : "Otomatis (Rating >= 4)",
    createdAt: now,
  };
  store.customerFeedbacks.unshift(feedback);

  saveStore(
    store,
    escalatedToShiftLead ? "feedback:low_rating_alert" : "qr:claimed"
  );

  return {
    ok: true,
    stampsAdded,
    isFirstVisitBonus,
    customer,
    feedback,
    escalatedToShiftLead,
  };
}

export function redeemLoyaltyStamps(phoneOrCode: string):
  | { ok: true; customer: LoyaltyCustomer; rewardLabel: string }
  | { ok: false; message: string } {
  const store = ensureDbFile();
  const query = phoneOrCode.trim();
  const normalized = normalizePhone(query);

  const customer = store.loyaltyCustomers.find(
    (c) =>
      c.phoneNumber === normalized ||
      (c.redeemCode && c.redeemCode.toLowerCase() === query.toLowerCase())
  );

  if (!customer) {
    return {
      ok: false,
      message: "Nomor WhatsApp atau kode voucher pelanggan belum terdaftar.",
    };
  }
  if (customer.stampsCount < store.loyaltyConfig.stampsRequired) {
    return {
      ok: false,
      message: `Stempel saat ini baru ${customer.stampsCount}/${store.loyaltyConfig.stampsRequired}. Belum cukup untuk penukaran.`,
    };
  }

  customer.stampsCount -= store.loyaltyConfig.stampsRequired;
  customer.totalRedeemed += 1;
  customer.redeemCode =
    customer.stampsCount >= store.loyaltyConfig.stampsRequired
      ? `TEDUH-FREE-${customer.phoneNumber.slice(-4)}-${store.revision}`
      : undefined;

  saveStore(store, "loyalty:redeemed");
  return {
    ok: true,
    customer,
    rewardLabel: store.loyaltyConfig.rewardLabel,
  };
}

export function markFeedbackResolved(
  feedbackId: string,
  resolvedByName = "Kepala Shift"
): CustomerFeedback | null {
  const store = ensureDbFile();
  const fb = store.customerFeedbacks.find((f) => f.id === feedbackId);
  if (!fb) return null;
  fb.isResolved = true;
  fb.resolvedByName = resolvedByName;
  saveStore(store, "feedback:resolved");
  return fb;
}

export function upsertRecipe(input: {
  id?: string;
  menuName: string;
  category: Recipe["category"];
  brewTempC: number;
  iceType: string;
  ingredientsText: string;
  stepsText: string;
}): Recipe {
  const store = ensureDbFile();
  const ingredients = input.ingredientsText
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [item, ...rest] = line.split(":");
      return {
        item: item.trim(),
        qty: rest.join(":").trim() || "Sesuai SOP",
      };
    });

  const now = new Date().toISOString();
  if (input.id) {
    const existing = store.recipes.find((r) => r.id === input.id);
    if (existing) {
      existing.menuName = input.menuName.trim();
      existing.category = input.category;
      existing.brewTempC = Number(input.brewTempC);
      existing.iceType = input.iceType.trim();
      existing.ingredients = ingredients;
      existing.stepsText = input.stepsText.trim();
      existing.version += 1;
      existing.updatedAt = now;
      saveStore(store, "recipe:updated");
      return existing;
    }
  }

  const created: Recipe = {
    id: `rcp-${crypto.randomUUID().slice(0, 8)}`,
    menuName: input.menuName.trim(),
    category: input.category,
    brewTempC: Number(input.brewTempC),
    iceType: input.iceType.trim() || "Cube Ice 120g",
    ingredients,
    stepsText: input.stepsText.trim(),
    version: 1,
    updatedAt: now,
  };
  store.recipes.unshift(created);
  saveStore(store, "recipe:created");
  return created;
}

export function updateLoyaltyRules(input: {
  stampsRequired: number;
  firstScanBonusStamps: number;
  rewardLabel: string;
}) {
  const store = ensureDbFile();
  store.loyaltyConfig.stampsRequired = Math.max(2, Math.min(12, Math.round(input.stampsRequired)));
  store.loyaltyConfig.firstScanBonusStamps = Math.max(
    0,
    Math.min(3, Math.round(input.firstScanBonusStamps))
  );
  store.loyaltyConfig.rewardLabel =
    input.rewardLabel.trim() || "1 Es Kopi Susu Teduh Gratis";
  saveStore(store, "loyalty:config_updated");
  return store.loyaltyConfig;
}

export function recordBaristaQuiz(input: {
  branchId: string;
  baristaName: string;
  score: number;
  totalQuestions: number;
}) {
  const store = ensureDbFile();
  const attempt = {
    id: `qz-${crypto.randomUUID().slice(0, 8)}`,
    branchId: input.branchId,
    baristaName: input.baristaName.trim(),
    score: input.score,
    totalQuestions: input.totalQuestions,
    passed: input.score >= Math.ceil(input.totalQuestions * 0.8),
    createdAt: new Date().toISOString(),
  };
  store.quizAttempts.unshift(attempt);
  saveStore(store, "quiz:submitted");
  return attempt;
}

export function addInventorySeedForEmptyBranch(branchId: string) {
  const store = ensureDbFile();
  const exists = store.inventoryItems.some((i) => i.branchId === branchId);
  if (exists) return store.inventoryItems.filter((i) => i.branchId === branchId);

  const now = new Date().toISOString();
  const items = [
    {
      id: `inv-${crypto.randomUUID().slice(0, 6)}`,
      branchId,
      itemName: "Biji Kopi House Blend Teduh",
      unit: "gram",
      currentStock: 5000,
      parLevel: 3500,
      restockQty: 6000,
      unitCost: 240,
      supplierName: "Roastery Teduh Sentral",
      updatedAt: now,
    },
    {
      id: `inv-${crypto.randomUUID().slice(0, 6)}`,
      branchId,
      itemName: "Susu Segar Pasteurisasi",
      unit: "ml",
      currentStock: 12000,
      parLevel: 10000,
      restockQty: 18000,
      unitCost: 22,
      supplierName: "Dairy Segar Jawa",
      updatedAt: now,
    },
    {
      id: `inv-${crypto.randomUUID().slice(0, 6)}`,
      branchId,
      itemName: "Cup 14oz + Lid Rapat",
      unit: "pcs",
      currentStock: 300,
      parLevel: 250,
      restockQty: 500,
      unitCost: 950,
      supplierName: "Kemasan Bar Jaya",
      updatedAt: now,
    },
  ];
  store.inventoryItems.push(...items);
  saveStore(store, "inventory:initialized");
  return items;
}

export function computeOwnerSummary(storeArg?: TeduhStoreData): {
  datasetMode: "simulation" | "empty";
  revision: number;
  branches: BranchKpiSummary[];
  pendingPoCount: number;
  weeklyTrends: TeduhStoreData["weeklyTrends"];
} {
  const store = storeArg ?? ensureDbFile();
  const nowMs = Date.now();

  const summaries: BranchKpiSummary[] = store.branches.map((branch) => {
    const orders = store.barOrders.filter((o) => o.branchId === branch.id);
    const activeOrders = orders.filter(
      (o) => o.status === "queued" || o.status === "brewing"
    );
    const completedOrders = orders.filter(
      (o) => o.status === "completed" && o.completedAt
    );

    const waitSamplesMin: number[] = [
      ...completedOrders.map(
        (o) =>
          (new Date(o.completedAt!).getTime() -
            new Date(o.createdAt).getTime()) /
          60_000
      ),
      ...activeOrders.map(
        (o) => (nowMs - new Date(o.createdAt).getTime()) / 60_000
      ),
    ];

    const avgWaitMinutes =
      waitSamplesMin.length > 0
        ? Number(
            (
              waitSamplesMin.reduce((a, b) => a + b, 0) / waitSamplesMin.length
            ).toFixed(1)
          )
        : null;

    const lateOrdersCount = activeOrders.filter(
      (o) => (nowMs - new Date(o.createdAt).getTime()) / 60_000 > 5
    ).length;

    const branchInv = store.inventoryItems.filter(
      (i) => i.branchId === branch.id
    );
    const lowStockCount = branchInv.filter(
      (i) => i.currentStock <= i.parLevel
    ).length;
    const invValueRp = branchInv.reduce(
      (acc, i) => acc + i.currentStock * i.unitCost,
      0
    );

    const branchWaste = store.wasteLogs.filter((w) => w.branchId === branch.id);
    const wasteLossRp = branchWaste.reduce(
      (acc, w) => acc + w.estimatedLossRp,
      0
    );
    const wastePct =
      invValueRp + wasteLossRp > 0
        ? Number(((wasteLossRp / (invValueRp + wasteLossRp)) * 100).toFixed(1))
        : 0;

    const cals = store.calibrationLogs.filter((c) => c.branchId === branch.id);
    const passedCals = cals.filter((c) => c.isPassed).length;
    const calibrationCompliancePct =
      cals.length > 0 ? Math.round((passedCals / cals.length) * 100) : 0;

    const feedbacks = store.customerFeedbacks.filter(
      (f) => f.branchId === branch.id
    );
    const unresolvedComplaintsCount = feedbacks.filter(
      (f) => !f.isResolved
    ).length;
    const avgRating =
      feedbacks.length > 0
        ? Number(
            (
              feedbacks.reduce(
                (acc, f) => acc + (f.tasteRating + f.speedRating) / 2,
                0
              ) / feedbacks.length
            ).toFixed(1)
          )
        : null;

    const usedBranchQrs = store.qrTokens.filter(
      (t) => t.branchId === branch.id && t.isUsed
    ).length;
    const dailyStampsIssued = usedBranchQrs + feedbacks.length;

    const repeatCustomers = store.loyaltyCustomers.filter(
      (c) => c.totalVisits >= 2
    ).length;
    const repeatOrderPct =
      store.loyaltyCustomers.length > 0
        ? Math.min(
            95,
            Math.round(
              (branch.baselineRepeatPct +
                (repeatCustomers / store.loyaltyCustomers.length) * 18)
            )
          )
        : 0;

    const totalRewardsRedeemed = store.loyaltyCustomers.reduce(
      (acc, c) => acc + c.totalRedeemed,
      0
    );

    return {
      branch,
      avgWaitMinutes,
      activeQueueCount: activeOrders.length,
      lateOrdersCount,
      wastePct,
      wasteLossRp,
      calibrationCompliancePct,
      calibratedShiftsToday: cals.length,
      lowStockCount,
      unresolvedComplaintsCount,
      avgRating,
      dailyStampsIssued,
      totalRewardsRedeemed,
      repeatOrderPct,
    };
  });

  const pendingPoCount = store.purchaseOrders.filter(
    (p) => p.status === "pending_owner"
  ).length;

  return {
    datasetMode: store.datasetMode,
    revision: store.revision,
    branches: summaries,
    pendingPoCount,
    weeklyTrends: store.weeklyTrends,
  };
}
