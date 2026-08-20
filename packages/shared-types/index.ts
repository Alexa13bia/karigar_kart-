// ============================================================
// Karigar Kart — Shared Types
// All database entities, API contracts, WebSocket envelopes
// ============================================================

// ── Enums ───────────────────────────────────────────────────

export type KycStatus = 'NONE' | 'PENDING' | 'PASSED';

export type ReelStatus = 'PENDING' | 'AUTO_APPROVED' | 'REJECTED' | 'NEEDS_REVIEW';

export type ProjectStatus = 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export type BidStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';

export type EscrowRail = 'WEB2_NODAL' | 'WEB3_CONTRACT';

export type EscrowStatus =
  | 'AWAITING_PAYMENT'
  | 'HELD_IN_ESCROW'
  | 'DISPATCHED'
  | 'DELIVERED_PENDING_BUFFER'
  | 'DISPUTED'
  | 'RELEASED'
  | 'REFUNDED';

export type MessageType = 'TEXT' | 'IMAGE' | 'QUOTE';

export type UserRole = 'GUEST' | 'BUYER' | 'UNVERIFIED_VENDOR' | 'VERIFIED_VENDOR' | 'ADMIN';

// ── Database Entities ───────────────────────────────────────

export interface Profile {
  id: string;
  full_name: string;
  avatar_url: string | null;
  is_vendor: boolean;
  vendor_verified: boolean;
  kyc_status: KycStatus;
  geo_location: GeoPoint | null;
  wallet_address: string | null;
  created_at: string;
}

export interface GeoPoint {
  type: 'Point';
  coordinates: [number, number]; // [lng, lat]
}

export interface VerificationReel {
  id: string;
  vendor_id: string;
  video_url: string;
  stream_media_id: string | null;
  status: ReelStatus;
  confidence_score: number | null;
  extracted_metadata: ReelMetadata;
  rejection_reason: string | null;
  created_at: string;
}

export interface ReelMetadata {
  keyframe_count?: number;
  brand_logos_detected?: boolean;
  serial_markings_detected?: boolean;
  serial_markings_text?: string;
  maker_presence_detected?: boolean;
  liveness_indicators?: string[];
  admin_approved_by?: string;
  admin_approved_at?: string;
  admin_rejected_by?: string;
  admin_rejected_at?: string;
  processing_duration_ms?: number;
  error_message?: string;
}

export interface CustomProject {
  id: string;
  buyer_id: string;
  title: string;
  description: string;
  image_urls: string[];
  budget_min: number | null;
  budget_max: number | null;
  deadline: string | null;
  delivery_location: GeoPoint | null;
  status: ProjectStatus;
  created_at: string;
}

export interface ProjectBid {
  id: string;
  project_id: string;
  vendor_id: string;
  bid_amount: number;
  proposal_text: string | null;
  status: BidStatus;
  created_at: string;
  // Joined fields
  vendor?: Profile;
}

export interface Conversation {
  id: string;
  buyer_id: string;
  vendor_id: string;
  project_id: string | null;
  created_at: string;
  // Joined fields
  buyer?: Profile;
  vendor?: Profile;
  project?: CustomProject;
  last_message?: Message;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string | null;
  message_type: MessageType;
  quote_data: QuoteData | null;
  is_flagged: boolean;
  flag_reason: string | null;
  created_at: string;
}

export interface QuoteData {
  milestone_title: string;
  gross_amount: number;
  currency: 'INR' | 'USDC';
  tds_rate: number; // 0.01 = 1%
  tds_amount: number;
  gst_split: GstSplit;
  net_payout: number;
  project_id: string;
  bid_id: string;
}

export interface GstSplit {
  cgst: number;
  sgst: number;
  igst: number;
}

export interface EscrowOrder {
  id: string;
  display_id: string;
  project_id: string | null;
  bid_id: string | null;
  buyer_id: string;
  vendor_id: string;
  rail: EscrowRail;
  gross_amount: number;
  platform_fee: number;
  withheld_tds: number;
  gst_split: GstSplit;
  net_payout: number;
  status: EscrowStatus;
  contract_address: string | null;
  nodal_ref_id: string | null;
  payment_url: string | null;
  tracking_id: string | null;
  carrier_code: string | null;
  delivery_timestamp: string | null;
  auto_release_at: string | null;
  dispute_reason: string | null;
  dispute_evidence: string[] | null;
  created_at: string;
  updated_at: string;
  // Joined fields
  project?: CustomProject;
  buyer?: Profile;
  vendor?: Profile;
}

// ── Nearby Makers Result ────────────────────────────────────

export interface NearbyMaker {
  id: string;
  full_name: string;
  avatar_url: string | null;
  distance_km: number;
  vendor_verified: boolean;
}

// ── API Contracts ───────────────────────────────────────────

// Presigned upload
export interface PresignRequest {
  filename: string;
  content_type: string;
  file_size: number;
}

export interface PresignResponse {
  upload_url: string;
  reel_id: string;
  object_key: string;
  expires_in: number;
}

// Verification trigger
export interface VerifyReelRequest {
  reelId: string;
}

export interface VerifyReelResponse {
  status: 'QUEUED' | 'ERROR';
  message: string;
}

// Web2 escrow
export interface CreateWeb2EscrowRequest {
  projectId: string;
  bidId: string;
  amountPaise: number;
}

export interface CreateWeb2EscrowResponse {
  orderId: string;
  displayId: string;
  paymentUrl: string;
  tdsPreview: number;
  gstSplit: GstSplit;
  netPayout: number;
}

// Dispute
export interface DisputeRequest {
  reason: string;
  evidenceUrls: string[];
}

// Admin reel review
export interface AdminReelAction {
  reelId: string;
  action: 'APPROVE' | 'REJECT';
  reason?: string;
}

// Courier webhook
export interface CourierWebhookPayload {
  tracking_id: string;
  carrier_code: string;
  status: string;
  delivery_timestamp?: string;
  signature: string;
}

// ── WebSocket Envelopes ─────────────────────────────────────

export type WsClientMessage =
  | { type: 'AUTH'; token: string }
  | { type: 'SEND_MESSAGE'; conversationId: string; content: string; messageType?: MessageType }
  | { type: 'TYPING_START'; conversationId: string }
  | { type: 'TYPING_STOP'; conversationId: string }
  | { type: 'CREATE_QUOTE'; conversationId: string; quoteData: QuoteData };

export type WsServerMessage =
  | { type: 'AUTH_SUCCESS'; userId: string }
  | { type: 'AUTH_ERROR'; error: string }
  | { type: 'NEW_MESSAGE'; message: Message }
  | { type: 'MESSAGE_FLAGGED'; error: string }
  | { type: 'TYPING_INDICATOR'; conversationId: string; userId: string; isTyping: boolean }
  | { type: 'ESCROW_STATE_CHANGED'; orderId: string; status: EscrowStatus; autoReleaseAt?: string }
  | { type: 'ERROR'; error: string };

// ── Error Messages (from Section 24) ────────────────────────

export const ERROR_MESSAGES = {
  SESSION_EXPIRED: 'Your session has expired. Please sign in again to continue.',
  UNVERIFIED_VENDOR: 'You must complete verification and pass artisan onboarding before placing bids.',
  CONTACT_INTERCEPTED: 'External contact details and off-platform payment info are hidden for safety.',
  PAYMENT_FAILED: 'Payment could not be completed. Your funds have not been debited. Please try again.',
  WEB3_TX_FAILED: 'Blockchain transaction failed or was rejected in your wallet. Please check gas fees and retry.',
  AI_TIMEOUT: 'Your video is taking a bit longer to process. Our moderation team is completing the review.',
  SETTLEMENT_SUCCESS: 'Order finalized. Payout has been released to the maker.',
} as const;

// ── Escrow Calculations ─────────────────────────────────────

export const TDS_RATE = 0.01; // 1% Section 194-O
export const PLATFORM_FEE_RATE = 0.05; // 5% platform commission (configurable)

export function calculateEscrowBreakdown(grossAmount: number, isInterstate: boolean = false) {
  const tdsAmount = Math.round(grossAmount * TDS_RATE * 100) / 100;
  const platformFee = Math.round(grossAmount * PLATFORM_FEE_RATE * 100) / 100;
  const gstOnFee = Math.round(platformFee * 0.18 * 100) / 100;

  const gstSplit: GstSplit = isInterstate
    ? { cgst: 0, sgst: 0, igst: gstOnFee }
    : { cgst: Math.round(gstOnFee / 2 * 100) / 100, sgst: Math.round(gstOnFee / 2 * 100) / 100, igst: 0 };

  const netPayout = Math.round((grossAmount - tdsAmount - platformFee - gstOnFee) * 100) / 100;

  return {
    grossAmount,
    tdsAmount,
    platformFee,
    gstSplit,
    gstOnFee,
    netPayout,
  };
}
