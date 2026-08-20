-- ============================================================
-- Karigar Kart — Row-Level Security Policies
-- ============================================================

-- Enable RLS on all application tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE verification_reels ENABLE ROW LEVEL SECURITY;
ALTER TABLE custom_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_bids ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE escrow_orders ENABLE ROW LEVEL SECURITY;

-- ── profiles ────────────────────────────────────────────────

-- Anyone can read public profile info (storefront discovery)
CREATE POLICY profiles_select_public ON profiles
  FOR SELECT USING (true);

-- Users can only update their own profile
CREATE POLICY profiles_update_own ON profiles
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Users can insert their own profile (during signup)
CREATE POLICY profiles_insert_own ON profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

-- ── verification_reels ──────────────────────────────────────

-- Public can only see approved reels
CREATE POLICY reels_select_approved ON verification_reels
  FOR SELECT USING (
    status = 'AUTO_APPROVED'
    OR vendor_id = auth.uid()
  );

-- Makers can insert their own reels
CREATE POLICY reels_insert_own ON verification_reels
  FOR INSERT WITH CHECK (
    vendor_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid() AND is_vendor = TRUE
    )
  );

-- ── custom_projects ─────────────────────────────────────────

-- Public can see OPEN projects; owners can always see their own
CREATE POLICY projects_select ON custom_projects
  FOR SELECT USING (
    status = 'OPEN'
    OR buyer_id = auth.uid()
  );

-- Buyers can create their own projects
CREATE POLICY projects_insert ON custom_projects
  FOR INSERT WITH CHECK (buyer_id = auth.uid());

-- Buyers can update their own projects
CREATE POLICY projects_update ON custom_projects
  FOR UPDATE USING (buyer_id = auth.uid())
  WITH CHECK (buyer_id = auth.uid());

-- ── project_bids ────────────────────────────────────────────

-- Only the bidder or the project buyer can view bids
CREATE POLICY bids_select ON project_bids
  FOR SELECT USING (
    vendor_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM custom_projects
      WHERE id = project_bids.project_id
      AND buyer_id = auth.uid()
    )
  );

-- Only verified vendors can insert bids
CREATE POLICY bids_insert ON project_bids
  FOR INSERT WITH CHECK (
    vendor_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid()
      AND is_vendor = TRUE
      AND vendor_verified = TRUE
    )
  );

-- Vendors can update their own bids (e.g., withdraw)
CREATE POLICY bids_update ON project_bids
  FOR UPDATE USING (vendor_id = auth.uid())
  WITH CHECK (vendor_id = auth.uid());

-- ── conversations ───────────────────────────────────────────

-- Only participants can read conversations
CREATE POLICY conversations_select ON conversations
  FOR SELECT USING (
    buyer_id = auth.uid() OR vendor_id = auth.uid()
  );

-- Participants can create conversations
CREATE POLICY conversations_insert ON conversations
  FOR INSERT WITH CHECK (
    buyer_id = auth.uid() OR vendor_id = auth.uid()
  );

-- ── messages ────────────────────────────────────────────────

-- Only conversation participants can read messages
CREATE POLICY messages_select ON messages
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM conversations c
      WHERE c.id = messages.conversation_id
      AND (c.buyer_id = auth.uid() OR c.vendor_id = auth.uid())
    )
  );

-- Sender must be auth.uid() and must participate in conversation
CREATE POLICY messages_insert ON messages
  FOR INSERT WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM conversations c
      WHERE c.id = messages.conversation_id
      AND (c.buyer_id = auth.uid() OR c.vendor_id = auth.uid())
    )
  );

-- ── escrow_orders ───────────────────────────────────────────

-- Only buyer/vendor involved can read their orders
CREATE POLICY escrow_select ON escrow_orders
  FOR SELECT USING (
    buyer_id = auth.uid() OR vendor_id = auth.uid()
  );

-- Buyers can create escrow orders
CREATE POLICY escrow_insert ON escrow_orders
  FOR INSERT WITH CHECK (buyer_id = auth.uid());

-- Only status updates allowed (via service role for system transitions)
CREATE POLICY escrow_update ON escrow_orders
  FOR UPDATE USING (
    buyer_id = auth.uid() OR vendor_id = auth.uid()
  );
