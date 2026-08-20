import { supabase } from '../sockets/auth';

const TDS_RATE = 0.01; // 1% Section 194-O
const PLATFORM_FEE_RATE = 0.05; // 5%

interface QuoteInput {
  milestoneTitle: string;
  grossAmount: number;
  currency: 'INR' | 'USDC';
  projectId: string;
  bidId: string;
  isInterstate?: boolean;
}

/**
 * Calculate quote breakdown with TDS and GST.
 */
export function calculateQuoteBreakdown(grossAmount: number, isInterstate: boolean = false) {
  const tdsAmount = Math.round(grossAmount * TDS_RATE * 100) / 100;
  const platformFee = Math.round(grossAmount * PLATFORM_FEE_RATE * 100) / 100;
  const gstOnFee = Math.round(platformFee * 0.18 * 100) / 100;

  const gstSplit = isInterstate
    ? { cgst: 0, sgst: 0, igst: gstOnFee }
    : {
        cgst: Math.round(gstOnFee / 2 * 100) / 100,
        sgst: Math.round(gstOnFee / 2 * 100) / 100,
        igst: 0,
      };

  const netPayout = Math.round(
    (grossAmount - tdsAmount - platformFee - gstOnFee) * 100
  ) / 100;

  return {
    grossAmount,
    tdsRate: TDS_RATE,
    tdsAmount,
    platformFee,
    gstSplit,
    netPayout,
  };
}

/**
 * Create a quote card message in a conversation.
 */
export async function createQuoteMessage(
  conversationId: string,
  vendorId: string,
  quoteInput: QuoteInput
) {
  const breakdown = calculateQuoteBreakdown(
    quoteInput.grossAmount,
    quoteInput.isInterstate
  );

  const quoteData = {
    milestone_title: quoteInput.milestoneTitle,
    gross_amount: quoteInput.grossAmount,
    currency: quoteInput.currency,
    tds_rate: breakdown.tdsRate,
    tds_amount: breakdown.tdsAmount,
    gst_split: breakdown.gstSplit,
    net_payout: breakdown.netPayout,
    project_id: quoteInput.projectId,
    bid_id: quoteInput.bidId,
  };

  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: conversationId,
      sender_id: vendorId,
      content: `Quote: ${quoteInput.milestoneTitle} — ₹${quoteInput.grossAmount.toLocaleString('en-IN')}`,
      message_type: 'QUOTE',
      quote_data: quoteData,
      is_flagged: false,
      flag_reason: null,
    })
    .select()
    .single();

  if (error) {
    console.error('[QuoteService] Failed to create quote message:', error);
    return null;
  }

  return data;
}
