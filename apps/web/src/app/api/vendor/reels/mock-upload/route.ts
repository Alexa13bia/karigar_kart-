import { NextResponse } from 'next/server';

/**
 * PUT /api/vendor/reels/mock-upload
 * Accepts direct video binary upload for local dev storage.
 */
export async function PUT() {
  return NextResponse.json({ success: true, message: 'Upload received successfully' });
}
