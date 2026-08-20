-- ============================================================
-- Karigar Kart — Admin Functions
-- Protected functions for admin operations
-- ============================================================

-- Admin: approve verification reel
CREATE OR REPLACE FUNCTION admin_approve_reel(
  p_reel_id UUID,
  p_admin_id UUID
)
RETURNS BOOLEAN AS $$
DECLARE
  v_vendor_id UUID;
BEGIN
  -- Get reel and verify it needs review
  SELECT vendor_id INTO v_vendor_id
  FROM verification_reels
  WHERE id = p_reel_id AND status IN ('NEEDS_REVIEW', 'PENDING')
  FOR UPDATE;

  IF v_vendor_id IS NULL THEN
    RAISE EXCEPTION 'Reel not found or not in reviewable state';
  END IF;

  -- Approve the reel
  UPDATE verification_reels
  SET status = 'AUTO_APPROVED',
      extracted_metadata = extracted_metadata || jsonb_build_object(
        'admin_approved_by', p_admin_id,
        'admin_approved_at', NOW()
      )
  WHERE id = p_reel_id;

  -- Set vendor as verified
  UPDATE profiles
  SET vendor_verified = TRUE
  WHERE id = v_vendor_id;

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- Admin: reject verification reel (reason required)
CREATE OR REPLACE FUNCTION admin_reject_reel(
  p_reel_id UUID,
  p_admin_id UUID,
  p_reason TEXT
)
RETURNS BOOLEAN AS $$
BEGIN
  IF p_reason IS NULL OR TRIM(p_reason) = '' THEN
    RAISE EXCEPTION 'Rejection reason is required';
  END IF;

  UPDATE verification_reels
  SET status = 'REJECTED',
      rejection_reason = p_reason,
      extracted_metadata = extracted_metadata || jsonb_build_object(
        'admin_rejected_by', p_admin_id,
        'admin_rejected_at', NOW()
      )
  WHERE id = p_reel_id AND status IN ('NEEDS_REVIEW', 'PENDING');

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reel not found or not in reviewable state';
  END IF;

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- Admin: resolve dispute (release or refund)
CREATE OR REPLACE FUNCTION admin_resolve_dispute(
  p_order_id UUID,
  p_admin_id UUID,
  p_action VARCHAR(10), -- 'RELEASE' or 'REFUND'
  p_reason TEXT
)
RETURNS BOOLEAN AS $$
BEGIN
  IF p_action NOT IN ('RELEASE', 'REFUND') THEN
    RAISE EXCEPTION 'Action must be RELEASE or REFUND';
  END IF;

  IF p_reason IS NULL OR TRIM(p_reason) = '' THEN
    RAISE EXCEPTION 'Resolution reason is required';
  END IF;

  UPDATE escrow_orders
  SET status = CASE WHEN p_action = 'RELEASE' THEN 'RELEASED'::escrow_status
                    ELSE 'REFUNDED'::escrow_status END,
      updated_at = NOW()
  WHERE id = p_order_id AND status = 'DISPUTED';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found or not in disputed state';
  END IF;

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql;
