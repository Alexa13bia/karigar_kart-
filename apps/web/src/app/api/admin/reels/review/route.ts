import { createClient, createAdminClient } from '@/lib/supabaseServer';
import { NextResponse } from 'next/server';

/**
 * POST /api/admin/reels/review
 * Admin approve or reject verification reel.
 */
export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Verify admin claim
    const isAdmin = user.app_metadata?.role === 'admin';
    if (!isAdmin) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    const { reelId, action, reason } = await request.json();

    if (!reelId || !action || !['APPROVE', 'REJECT'].includes(action)) {
      return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
    }

    if (action === 'REJECT' && (!reason || !reason.trim())) {
      return NextResponse.json({ error: 'Rejection reason is required' }, { status: 400 });
    }

    // Use admin client for elevated privileges
    const adminClient = createAdminClient();

    if (action === 'APPROVE') {
      const { error } = await adminClient.rpc('admin_approve_reel', {
        p_reel_id: reelId,
        p_admin_id: user.id,
      });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
    } else {
      const { error } = await adminClient.rpc('admin_reject_reel', {
        p_reel_id: reelId,
        p_admin_id: user.id,
        p_reason: reason,
      });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
    }

    return NextResponse.json({ success: true, action });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
