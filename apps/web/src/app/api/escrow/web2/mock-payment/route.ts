import { createAdminClient } from '@/lib/supabaseServer';
import { NextResponse } from 'next/server';

/**
 * GET/POST /api/escrow/web2/mock-payment
 * Simulates payment gateway success for development/testing environments.
 * Updates order status from AWAITING_PAYMENT to HELD_IN_ESCROW and redirects to the order page.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const orderId = searchParams.get('orderId');

  if (!orderId) {
    return NextResponse.redirect(`${origin}/?error=missing_order_id`);
  }

  try {
    const adminClient = createAdminClient();

    // Update order status to HELD_IN_ESCROW
    const { data: order, error } = await adminClient
      .from('escrow_orders')
      .update({
        status: 'HELD_IN_ESCROW',
        updated_at: new Date().toISOString(),
      })
      .eq('id', orderId)
      .select('id, project_id')
      .single();

    if (error || !order) {
      console.error('[Mock Payment Error]:', error);
      return NextResponse.redirect(`${origin}/orders/${orderId}?error=payment_failed`);
    }

    return NextResponse.redirect(`${origin}/orders/${orderId}?payment=success`);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[Mock Payment Exception]:', message);
    return NextResponse.redirect(`${origin}/orders/${orderId}?error=payment_error`);
  }
}

export async function POST(request: Request) {
  try {
    const { orderId } = await request.json();
    if (!orderId) {
      return NextResponse.json({ error: 'Missing orderId' }, { status: 400 });
    }

    const adminClient = createAdminClient();
    const { data, error } = await adminClient
      .from('escrow_orders')
      .update({
        status: 'HELD_IN_ESCROW',
        updated_at: new Date().toISOString(),
      })
      .eq('id', orderId)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, order: data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
