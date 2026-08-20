-- ============================================================
-- Karigar Kart — Initial Database Schema
-- PostgreSQL 16 + PostGIS
-- ============================================================

-- Enable extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "postgis";

-- ── ENUM Types ──────────────────────────────────────────────

DO $$ BEGIN
  CREATE TYPE kyc_status AS ENUM ('NONE', 'PENDING', 'PASSED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE reel_status AS ENUM ('PENDING', 'AUTO_APPROVED', 'REJECTED', 'NEEDS_REVIEW');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE project_status AS ENUM ('OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE bid_status AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE escrow_rail AS ENUM ('WEB2_NODAL', 'WEB3_CONTRACT');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE escrow_status AS ENUM (
    'AWAITING_PAYMENT',
    'HELD_IN_ESCROW',
    'DISPATCHED',
    'DELIVERED_PENDING_BUFFER',
    'DISPUTED',
    'RELEASED',
    'REFUNDED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ── Tables ──────────────────────────────────────────────────

-- profiles: extends auth.users
CREATE TABLE IF NOT EXISTS profiles (
  id            UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  user_id       UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  email         TEXT,
  full_name     TEXT NOT NULL,
  avatar_url    TEXT,
  auth_provider TEXT DEFAULT 'email',
  is_vendor     BOOLEAN DEFAULT FALSE,
  vendor_verified BOOLEAN DEFAULT FALSE,
  kyc_status    kyc_status DEFAULT 'NONE',
  geo_location  GEOGRAPHY(Point, 4326),
  wallet_address VARCHAR(42),
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

-- Spatial index on profiles.geo_location
CREATE INDEX IF NOT EXISTS idx_profiles_geo
  ON profiles USING GIST (geo_location);

-- Index for vendor discovery
CREATE INDEX IF NOT EXISTS idx_profiles_vendor_verified
  ON profiles (vendor_verified) WHERE is_vendor = TRUE;

-- verification_reels
CREATE TABLE IF NOT EXISTS verification_reels (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  vendor_id         UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  video_url         TEXT NOT NULL,
  stream_media_id   TEXT,
  status            reel_status DEFAULT 'PENDING',
  confidence_score  NUMERIC(5,4),
  extracted_metadata JSONB DEFAULT '{}',
  rejection_reason  TEXT,
  created_at        TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reels_vendor ON verification_reels(vendor_id);
CREATE INDEX IF NOT EXISTS idx_reels_status ON verification_reels(status);

-- custom_projects
CREATE TABLE IF NOT EXISTS custom_projects (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  buyer_id          UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title             VARCHAR(255) NOT NULL,
  description       TEXT NOT NULL,
  image_urls        TEXT[] DEFAULT '{}',
  budget_min        NUMERIC(12,2),
  budget_max        NUMERIC(12,2),
  deadline          TIMESTAMPTZ,
  delivery_location GEOGRAPHY(Point, 4326),
  status            project_status DEFAULT 'OPEN',
  created_at        TIMESTAMPTZ DEFAULT NOW(),

  CONSTRAINT chk_budget CHECK (budget_min <= budget_max)
);

CREATE INDEX IF NOT EXISTS idx_projects_buyer ON custom_projects(buyer_id);
CREATE INDEX IF NOT EXISTS idx_projects_status ON custom_projects(status);
CREATE INDEX IF NOT EXISTS idx_projects_delivery_location
  ON custom_projects USING GIST (delivery_location);

-- project_bids
CREATE TABLE IF NOT EXISTS project_bids (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id     UUID NOT NULL REFERENCES custom_projects(id) ON DELETE CASCADE,
  vendor_id      UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  bid_amount     NUMERIC(12,2) NOT NULL,
  proposal_text  TEXT,
  status         bid_status DEFAULT 'PENDING',
  created_at     TIMESTAMPTZ DEFAULT NOW(),

  CONSTRAINT chk_bid_amount CHECK (bid_amount > 0),
  UNIQUE(project_id, vendor_id)  -- one bid per vendor per project
);

CREATE INDEX IF NOT EXISTS idx_bids_project ON project_bids(project_id);
CREATE INDEX IF NOT EXISTS idx_bids_vendor ON project_bids(vendor_id);

-- conversations
CREATE TABLE IF NOT EXISTS conversations (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  buyer_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  vendor_id   UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  project_id  UUID REFERENCES custom_projects(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ DEFAULT NOW(),

  UNIQUE(buyer_id, vendor_id, project_id)
);

CREATE INDEX IF NOT EXISTS idx_conversations_buyer ON conversations(buyer_id);
CREATE INDEX IF NOT EXISTS idx_conversations_vendor ON conversations(vendor_id);

-- messages
CREATE TABLE IF NOT EXISTS messages (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id  UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id        UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content          TEXT,
  message_type     VARCHAR(20) DEFAULT 'TEXT', -- TEXT, IMAGE, QUOTE
  quote_data       JSONB, -- structured quote card data
  is_flagged       BOOLEAN DEFAULT FALSE,
  flag_reason      TEXT,
  created_at       TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation
  ON messages(conversation_id, created_at);

-- escrow_orders
CREATE TABLE IF NOT EXISTS escrow_orders (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  display_id        VARCHAR(20) UNIQUE NOT NULL, -- e.g., ORD-XXXX
  project_id        UUID REFERENCES custom_projects(id),
  bid_id            UUID REFERENCES project_bids(id),
  buyer_id          UUID NOT NULL REFERENCES profiles(id),
  vendor_id         UUID NOT NULL REFERENCES profiles(id),
  rail              escrow_rail DEFAULT 'WEB2_NODAL',
  gross_amount      NUMERIC(12,2) NOT NULL,
  platform_fee      NUMERIC(12,2) DEFAULT 0,
  withheld_tds      NUMERIC(12,2) DEFAULT 0,
  gst_split         JSONB DEFAULT '{"cgst": 0, "sgst": 0, "igst": 0}',
  net_payout        NUMERIC(12,2) NOT NULL,
  status            escrow_status DEFAULT 'AWAITING_PAYMENT',
  contract_address  VARCHAR(42),
  nodal_ref_id      VARCHAR(100),
  payment_url       TEXT,
  tracking_id       VARCHAR(100),
  carrier_code      VARCHAR(50),
  delivery_timestamp TIMESTAMPTZ,
  auto_release_at   TIMESTAMPTZ,
  dispute_reason    TEXT,
  dispute_evidence  TEXT[],
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW(),

  CONSTRAINT chk_gross CHECK (gross_amount > 0),
  CONSTRAINT chk_net CHECK (net_payout >= 0)
);

CREATE INDEX IF NOT EXISTS idx_escrow_buyer ON escrow_orders(buyer_id);
CREATE INDEX IF NOT EXISTS idx_escrow_vendor ON escrow_orders(vendor_id);
CREATE INDEX IF NOT EXISTS idx_escrow_status ON escrow_orders(status);
CREATE INDEX IF NOT EXISTS idx_escrow_auto_release ON escrow_orders(auto_release_at)
  WHERE status = 'DELIVERED_PENDING_BUFFER';

-- ── Functions ───────────────────────────────────────────────

-- Generate display ID for escrow orders
CREATE OR REPLACE FUNCTION generate_order_display_id()
RETURNS TRIGGER AS $$
DECLARE
  seq_num INT;
BEGIN
  SELECT COUNT(*) + 1 INTO seq_num FROM escrow_orders;
  NEW.display_id := 'ORD-' || LPAD(seq_num::TEXT, 4, '0');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_escrow_display_id ON escrow_orders;
CREATE TRIGGER trg_escrow_display_id
  BEFORE INSERT ON escrow_orders
  FOR EACH ROW
  WHEN (NEW.display_id IS NULL)
  EXECUTE FUNCTION generate_order_display_id();

-- Updated_at trigger
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_escrow_updated ON escrow_orders;
CREATE TRIGGER trg_escrow_updated
  BEFORE UPDATE ON escrow_orders
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

-- find_nearby_makers: PostGIS proximity search
CREATE OR REPLACE FUNCTION find_nearby_makers(
  lat FLOAT,
  lng FLOAT,
  radius_meters INT DEFAULT 50000
)
RETURNS TABLE (
  id UUID,
  full_name TEXT,
  avatar_url TEXT,
  distance_km FLOAT,
  vendor_verified BOOLEAN,
  geo_location GEOGRAPHY
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    p.id,
    p.full_name,
    p.avatar_url,
    ROUND((ST_Distance(
      p.geo_location,
      ST_SetSRID(ST_MakePoint(lng, lat), 4326)::GEOGRAPHY
    ) / 1000.0)::NUMERIC, 2)::FLOAT AS distance_km,
    p.vendor_verified,
    p.geo_location
  FROM profiles p
  WHERE p.is_vendor = TRUE
    AND p.vendor_verified = TRUE
    AND p.geo_location IS NOT NULL
    AND ST_DWithin(
      p.geo_location,
      ST_SetSRID(ST_MakePoint(lng, lat), 4326)::GEOGRAPHY,
      radius_meters
    )
  ORDER BY ST_Distance(
    p.geo_location,
    ST_SetSRID(ST_MakePoint(lng, lat), 4326)::GEOGRAPHY
  ) ASC;
END;
$$ LANGUAGE plpgsql STABLE;

-- Atomic bid acceptance with transactional locking
CREATE OR REPLACE FUNCTION accept_bid(
  p_bid_id UUID,
  p_buyer_id UUID
)
RETURNS BOOLEAN AS $$
DECLARE
  v_project_id UUID;
  v_project_status project_status;
  v_bid_status bid_status;
BEGIN
  -- Lock the bid row
  SELECT pb.project_id, pb.status INTO v_project_id, v_bid_status
  FROM project_bids pb
  WHERE pb.id = p_bid_id
  FOR UPDATE;

  IF v_bid_status != 'PENDING' THEN
    RAISE EXCEPTION 'Bid is no longer pending';
  END IF;

  -- Lock the project and verify ownership
  SELECT cp.status INTO v_project_status
  FROM custom_projects cp
  WHERE cp.id = v_project_id AND cp.buyer_id = p_buyer_id
  FOR UPDATE;

  IF v_project_status IS NULL THEN
    RAISE EXCEPTION 'Project not found or not owned by buyer';
  END IF;

  IF v_project_status != 'OPEN' THEN
    RAISE EXCEPTION 'Project is no longer open for bids';
  END IF;

  -- Accept this bid
  UPDATE project_bids SET status = 'ACCEPTED' WHERE id = p_bid_id;

  -- Reject all other pending bids for this project
  UPDATE project_bids
  SET status = 'REJECTED'
  WHERE project_id = v_project_id AND id != p_bid_id AND status = 'PENDING';

  -- Move project to IN_PROGRESS
  UPDATE custom_projects SET status = 'IN_PROGRESS' WHERE id = v_project_id;

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql;
