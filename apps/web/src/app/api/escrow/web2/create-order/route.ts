import { createClient, createAdminClient } from '@/lib/supabaseServer';
import { NextResponse } from 'next/server';
import { calculateEscrowBreakdown } from '@/lib/formatters';

/**
 * POST /api/escrow/web2/create-order
 * Create a Web2 nodal escrow order.
 */
export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: 'Your session has expired. Please sign in again to continue.' },
        { status: 401 }
      );
    }

    const { projectId, bidId, amountPaise } = await request.json();

    if (!projectId || !bidId || !amountPaise) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Verify the bid belongs to a project the user owns
    const { data: bid } = await supabase
      .from('project_bids')
      .select('*, project:custom_projects(*)')
      .eq('id', bidId)
      .single();

    if (!bid) {
      return NextResponse.json({ error: 'Bid not found' }, { status: 404 });
    }

    if (bid.project?.buyer_id !== user.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    // Calculate breakdown
    const grossAmount = amountPaise / 100;
    const breakdown = calculateEscrowBreakdown(grossAmount);

    // Create escrow order
    const adminClient = createAdminClient();
    const { data: order, error: orderError } = await adminClient
      .from('escrow_orders')
      .insert({
        project_id: projectId,
        bid_id: bidId,
        buyer_id: user.id,
        vendor_id: bid.vendor_id,
        rail: 'WEB2_NODAL',
        gross_amount: breakdown.grossAmount,
        platform_fee: breakdown.platformFee,
        withheld_tds: breakdown.tdsAmount,
        gst_split: breakdown.gstSplit,
        net_payout: breakdown.netPayout,
        status: 'AWAITING_PAYMENT',
      })
      .select()
      .single();

    if (orderError) {
      return NextResponse.json({ error: orderError.message }, { status: 500 });
    }

    // Create payment via Castler/Escrowpay (with dev fallback)
    const paymentUrl = await createNodalPayment(order);

    // Update order with payment URL
    await adminClient
      .from('escrow_orders')
      .update({ payment_url: paymentUrl })
      .eq('id', order.id);

    return NextResponse.json({
      orderId: order.id,
      displayId: order.display_id,
      paymentUrl,
      tdsPreview: breakdown.tdsAmount,
      gstSplit: breakdown.gstSplit,
      netPayout: breakdown.netPayout,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

/**
 * Create a nodal escrow payment via Castler/Escrowpay.
 * Falls back to a dev mock when credentials aren't available.
 */
async function createNodalPayment(order: any): Promise<string> {
  const castlerApiKey = process.env.CASTLER_API_KEY;

  if (!castlerApiKey || castlerApiKey === 'your-castler-api-key') {
    console.log(`[Escrow] DEV MODE: Simulating nodal payment for ${order.display_id}`);
    return `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/escrow/web2/mock-payment?orderId=${order.id}`;
  }

  // Production: create Castler/Escrowpay order
  const response = await fetch(`${process.env.CASTLER_API_URL}/api/v1/escrow/create`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${castlerApiKey}`,
    },
    body: JSON.stringify({
      order_id: order.display_id,
      amount: Math.round(order.gross_amount * 100), // paise
      buyer_id: order.buyer_id,
      vendor_id: order.vendor_id,
      callback_url: `${process.env.NEXT_PUBLIC_APP_URL}/api/escrow/web2/webhook`,
    }),
  });

  if (!response.ok) {
    throw new Error('Payment could not be completed. Your funds have not been debited. Please try again.');
  }

  const data = await response.json();
  return data.payment_url || data.redirect_url;
}
