import { createClient } from '@/lib/supabaseServer';
import { NextResponse } from 'next/server';

/**
 * POST /api/vendor/reels/presign
 * Generate a presigned upload URL for a vendor's verification reel.
 * Supports AI engine forwarding with a resilient fallback for local development.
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

    // Verify or ensure vendor status
    const { data: profile } = await supabase
      .from('profiles')
      .select('is_vendor')
      .eq('id', user.id)
      .single();

    if (profile && !profile.is_vendor) {
      // Auto-set vendor flag if user is initiating verification
      await supabase
        .from('profiles')
        .update({ is_vendor: true })
        .eq('id', user.id);
    }

    const body = await request.json();
    const { filename, content_type, file_size } = body;

    // Validate MIME type
    const ALLOWED_TYPES = ['video/mp4', 'video/quicktime'];
    if (content_type && !ALLOWED_TYPES.includes(content_type)) {
      return NextResponse.json(
        { error: `Unsupported file type: ${content_type}. Allowed: ${ALLOWED_TYPES.join(', ')}` },
        { status: 400 }
      );
    }

    // Validate file size (100 MB max)
    const MAX_SIZE = 100 * 1024 * 1024;
    if (file_size && file_size > MAX_SIZE) {
      return NextResponse.json(
        { error: `File too large. Maximum: ${MAX_SIZE / (1024 * 1024)} MB` },
        { status: 400 }
      );
    }

    // Try forwarding to AI engine for S3/R2 presigned URL
    const aiEngineUrl = process.env.AI_ENGINE_URL || 'http://localhost:8000';
    try {
      const response = await fetch(`${aiEngineUrl}/api/reels/presign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: filename || 'reel.mp4',
          content_type: content_type || 'video/mp4',
          file_size: file_size || 1024 * 1024,
          vendor_id: user.id,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        return NextResponse.json(data);
      }
    } catch {
      console.warn('[Presign] AI engine offline, creating database reel record directly');
    }

    // Fallback: create verification reel record in database
    const { data: newReel, error: insertError } = await supabase
      .from('verification_reels')
      .insert({
        vendor_id: user.id,
        video_url: `/uploads/reels/${Date.now()}_${filename || 'reel.mp4'}`,
        status: 'PENDING',
      })
      .select('id')
      .single();

    if (insertError) {
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }

    return NextResponse.json({
      upload_url: `/api/vendor/reels/mock-upload?reelId=${newReel.id}`,
      reel_id: newReel.id,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
