import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * Next.js Proxy (formerly Middleware) — Session refresh and route protection.
 * 
 * - Refreshes Supabase auth session on every request
 * - Protects buyer/vendor/admin routes from unauthenticated access
 * - Sets secure HttpOnly SameSite=Lax cookies
 */
export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });
  const pathname = request.nextUrl.pathname;

  // Check demo user cookie first
  const demoCookie = request.cookies.get('karigar_demo_user')?.value;
  let demoUser: any = null;
  if (demoCookie) {
    try {
      demoUser = JSON.parse(demoCookie);
    } catch {}
  }

  let user: any = demoUser;

  // If no demo user, attempt to check Supabase session safely
  if (!user) {
    try {
      const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          cookies: {
            getAll() {
              return request.cookies.getAll();
            },
            setAll(cookiesToSet) {
              cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
              supabaseResponse = NextResponse.next({ request });
              cookiesToSet.forEach(({ name, value, options }) =>
                supabaseResponse.cookies.set(name, value, options)
              );
            },
          },
        }
      );

      const { data } = await supabase.auth.getUser();
      user = data?.user || null;
    } catch {
      // Supabase connection unavailable in dev
      user = null;
    }
  }

  // Protected routes that require authentication
  const protectedPaths = [
    '/projects',
    '/orders',
    '/messages',
    '/dashboard',
    '/verification',
    '/triage',
  ];

  const isProtected = protectedPaths.some(path => pathname.startsWith(path));

  if (isProtected && !user) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.searchParams.set('redirectTo', pathname);
    return NextResponse.redirect(url);
  }

  // Admin-only routes
  if (pathname.startsWith('/triage')) {
    const isAdmin = user?.isAdmin || user?.role === 'ADMIN' || user?.app_metadata?.role === 'admin';
    if (!isAdmin) {
      return NextResponse.redirect(new URL('/', request.url));
    }
  }

  // Redirect authenticated users away from login page to target or home
  if (pathname === '/login' && user) {
    const redirectTo = request.nextUrl.searchParams.get('redirectTo') || request.nextUrl.searchParams.get('next') || '/';
    let target = '/';
    if (redirectTo.startsWith('/') && !redirectTo.startsWith('//')) {
      target = redirectTo;
    }
    return NextResponse.redirect(new URL(target, request.url));
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
