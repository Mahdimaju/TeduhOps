-- Skema PostgreSQL & Row Level Security (RLS) TeduhOps
-- Sesuai docs/design.md Bagian 3 & Bagian 5

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  address TEXT,
  po_approval_limit NUMERIC(12,2) DEFAULT 1000000,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES branches(id),
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'shift_lead', 'barista')),
  pin_hash TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS recipes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  menu_name TEXT NOT NULL,
  category TEXT NOT NULL,
  brew_temp_c INT,
  ice_type TEXT,
  ingredients_json JSONB NOT NULL,
  steps_text TEXT NOT NULL,
  image_url TEXT,
  version INT DEFAULT 1,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS calibration_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id),
  barista_id UUID REFERENCES profiles(id),
  barista_name TEXT NOT NULL,
  shift_name TEXT NOT NULL CHECK (shift_name IN ('pagi', 'siang', 'malam')),
  dose_g NUMERIC(5,2) NOT NULL,
  yield_g NUMERIC(5,2) NOT NULL,
  time_sec INT NOT NULL,
  taste_notes TEXT,
  is_passed BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bar_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id),
  order_code TEXT NOT NULL,
  customer_name TEXT,
  items_json JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'brewing', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS inventory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id),
  item_name TEXT NOT NULL,
  unit TEXT NOT NULL,
  current_stock NUMERIC(10,2) NOT NULL DEFAULT 0,
  par_level NUMERIC(10,2) NOT NULL,
  restock_qty NUMERIC(10,2) NOT NULL DEFAULT 0,
  unit_cost NUMERIC(12,2) DEFAULT 0,
  supplier_name TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id),
  requested_by UUID REFERENCES profiles(id),
  requested_by_name TEXT NOT NULL,
  items_json JSONB NOT NULL,
  total_estimated_cost NUMERIC(12,2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_owner' CHECK (status IN ('auto_approved', 'pending_owner', 'approved', 'rejected', 'received')),
  approved_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS waste_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id),
  item_id UUID NOT NULL REFERENCES inventory_items(id),
  quantity NUMERIC(10,2) NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('salah_racik', 'basi_kadaluarsa', 'tumpah', 'kalibrasi', 'lainnya')),
  notes TEXT,
  reported_by UUID REFERENCES profiles(id),
  reported_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS loyalty_customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_number TEXT UNIQUE NOT NULL,
  stamps_count INT NOT NULL DEFAULT 0,
  total_visits INT NOT NULL DEFAULT 0,
  total_redeemed INT NOT NULL DEFAULT 0,
  last_visit_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS qr_tokens (
  token UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id),
  order_code TEXT,
  is_used BOOLEAN DEFAULT FALSE,
  used_by UUID REFERENCES loyalty_customers(id),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS customer_feedbacks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id),
  customer_id UUID REFERENCES loyalty_customers(id),
  customer_phone_masked TEXT,
  taste_rating INT NOT NULL CHECK (taste_rating BETWEEN 1 AND 5),
  speed_rating INT NOT NULL CHECK (speed_rating BETWEEN 1 AND 5),
  comment TEXT,
  is_resolved BOOLEAN DEFAULT FALSE,
  resolved_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE calibration_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE bar_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE waste_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_feedbacks ENABLE ROW LEVEL SECURITY;

-- Isolasi cabang: owner mengakses semua cabang, staf hanya membaca/menulis cabang profilnya.
CREATE POLICY branch_isolation_orders ON bar_orders
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
        AND (p.role = 'owner' OR p.branch_id = bar_orders.branch_id)
    )
  );

CREATE POLICY branch_isolation_inventory ON inventory_items
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
        AND (p.role = 'owner' OR p.branch_id = inventory_items.branch_id)
    )
  );

CREATE POLICY branch_isolation_feedback ON customer_feedbacks
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
        AND (p.role = 'owner' OR p.branch_id = customer_feedbacks.branch_id)
    )
  );

ALTER PUBLICATION supabase_realtime ADD TABLE bar_orders;
ALTER PUBLICATION supabase_realtime ADD TABLE customer_feedbacks;
