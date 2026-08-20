import { createClient } from '@/lib/supabaseServer';
import { NextResponse } from 'next/server';

/**
 * OAuth Callback Handler
 * 
 * Exchanges authorization code for a session,
 * ensures the application profile record is created/updated,
 * handles OAuth provider errors gracefully,
 * and safely redirects to the target destination.
 */
export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const searchParams = requestUrl.searchParams;
  const origin = requestUrl.origin;

  const code = searchParams.get('code');
  const next = searchParams.get('next');
  const oauthError = searchParams.get('error');
  const oauthErrorDescription = searchParams.get('error_description');
  const oauthErrorCode = searchParams.get('error_code');

  // 1. Handle OAuth provider errors (e.g. user cancelled or permission denied)
  if (oauthError) {
    console.error('[OAuth Callback Provider Error]:', {
      error: oauthError,
      description: oauthErrorDescription,
      code: oauthErrorCode,
    });

    if (oauthError === 'access_denied' || oauthErrorDescription?.toLowerCase().includes('denied') || oauthErrorDescription?.toLowerCase().includes('cancel')) {
      return NextResponse.redirect(`${origin}/login?error=cancelled`);
    }

    return NextResponse.redirect(
      `${origin}/login?error=oauth_failed&error_description=${encodeURIComponent(oauthErrorDescription || oauthError)}`
    );
  }

  // 2. Handle missing authorization code
  if (!code) {
    console.warn('[OAuth Callback]: No code provided in query parameters.');
    return NextResponse.redirect(`${origin}/login?error=missing_code`);
  }

  try {
    const supabase = await createClient();

    // 3. Exchange authorization code for active session
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (error || !data.user) {
      console.error('[OAuth Session Exchange Error]:', error);
      return NextResponse.redirect(`${origin}/login?error=session_error`);
    }

    const user = data.user;
    const provider =
      user.app_metadata?.provider ||
      user.identities?.[0]?.provider ||
      'oauth';

    const fullName =
      user.user_metadata?.full_name ||
      user.user_metadata?.name ||
      user.email?.split('@')[0] ||
      'User';

    const avatarUrl =
      user.user_metadata?.avatar_url ||
      user.user_metadata?.picture ||
      null;

    // 4. Ensure application profile record exists and is synchronized
    const { error: profileError } = await supabase
      .from('profiles')
      .upsert(
        {
          id: user.id,
          user_id: user.id,
          email: user.email,
          full_name: fullName,
          avatar_url: avatarUrl,
          auth_provider: provider,
          updated_at: new Date().toISOString(),
        },
        {
          onConflict: 'id',
          ignoreDuplicates: false,
        }
      );

    if (profileError) {
      console.warn('[OAuth Callback]: Profile upsert notice (may have been handled by database trigger):', profileError.message);
    }

    // 5. Sanitize target redirect URL to prevent open redirects
    let targetPath = '/';
    if (next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\')) {
      targetPath = next;
    }

    // 6. Support local, preview, and production host headers
    const forwardedProto = request.headers.get('x-forwarded-proto') || 'https';
    const forwardedHost = request.headers.get('x-forwarded-host') || request.headers.get('host');
    const isLocalEnv = process.env.NODE_ENV === 'development';

    if (isLocalEnv || !forwardedHost) {
      return NextResponse.redirect(`${origin}${targetPath}`);
    } else {
      return NextResponse.redirect(`${forwardedProto}://${forwardedHost}${targetPath}`);
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[OAuth Callback Exception]:', message);
    return NextResponse.redirect(`${origin}/login?error=unexpected_error`);
  }
}
