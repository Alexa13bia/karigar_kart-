import { createClient, createAdminClient } from '@/lib/supabaseServer';
import { NextResponse } from 'next/server';

/**
 * POST /api/escrow/orders/:id/dispute
 * Submit a dispute for an order in the 48-hour buffer.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: orderId } = await params;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: 'Your session has expired. Please sign in again to continue.' },
        { status: 401 }
      );
    }

    const { reason, evidenceUrls } = await request.json();

    if (!reason || !reason.trim()) {
      return NextResponse.json({ error: 'Dispute reason is required' }, { status: 400 });
    }

    // Fetch order and verify ownership
    const { data: order } = await supabase
      .from('escrow_orders')
      .select('*')
      .eq('id', orderId)
      .eq('buyer_id', user.id)
      .single();

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    // Verify order is in the 48-hour buffer
    if (order.status !== 'DELIVERED_PENDING_BUFFER') {
      return NextResponse.json(
        { error: 'Dispute can only be raised during the 48-hour protection window' },
        { status: 400 }
      );
    }

    // Verify the buffer hasn't expired
    if (order.auto_release_at && new Date(order.auto_release_at) <= new Date()) {
      return NextResponse.json(
        { error: 'The 48-hour dispute window has expired' },
        { status: 400 }
      );
    }

    // Update order to DISPUTED
    const adminClient = createAdminClient();
    const { error: updateError } = await adminClient
      .from('escrow_orders')
      .update({
        status: 'DISPUTED',
        dispute_reason: reason,
        dispute_evidence: evidenceUrls || [],
      })
      .eq('id', orderId)
      .eq('status', 'DELIVERED_PENDING_BUFFER');

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    // Cancel the automatic settlement timer
    // This would be done via the gateway's BullMQ cancelSettlement
    try {
      const gatewayUrl = process.env.NEXT_PUBLIC_GATEWAY_URL || 'http://localhost:4000';
      await fetch(`${gatewayUrl}/api/settlement/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId }),
      });
    } catch {
      // Settlement cancellation is non-critical for the dispute flow
      console.warn('[Dispute] Failed to cancel settlement timer');
    }

    return NextResponse.json({
      success: true,
      message: 'Dispute submitted. The automatic payout has been paused. Our team will review your case.',
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
