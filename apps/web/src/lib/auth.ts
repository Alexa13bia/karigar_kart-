import { createClient } from './supabaseServer';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';

export type UserRole = 'GUEST' | 'BUYER' | 'UNVERIFIED_VENDOR' | 'VERIFIED_VENDOR' | 'ADMIN';

export interface AuthUser {
  id: string;
  userId: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  authProvider: string;
  isVendor: boolean;
  vendorVerified: boolean;
  kycStatus: string;
  walletAddress: string | null;
  role: UserRole;
  isAdmin: boolean;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Get the current session. Returns null if not authenticated.
 */
export async function getSession() {
  const cookieStore = await cookies();
  const demoCookie = cookieStore.get('karigar_demo_user')?.value;
  if (demoCookie) {
    try {
      const demoUser = JSON.parse(demoCookie);
      return {
        user: demoUser,
        access_token: 'demo-access-token',
        expires_at: 9999999999,
      } as any;
    } catch {}
  }

  try {
    const supabase = await createClient();
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error || !session) return null;
    return session;
  } catch {
    return null;
  }
}

/**
 * Get the current authenticated user with profile data.
 * Returns null if not authenticated.
 */
export async function getAuthUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const demoCookie = cookieStore.get('karigar_demo_user')?.value;
  if (demoCookie) {
    try {
      const demoUser = JSON.parse(demoCookie);
      return {
        id: demoUser.id || 'demo-user-id',
        userId: demoUser.userId || demoUser.id || 'demo-user-id',
        email: demoUser.email || '',
        fullName: demoUser.fullName || demoUser.full_name || 'Demo User',
        avatarUrl: demoUser.avatarUrl || demoUser.avatar_url || null,
        authProvider: 'demo',
        isVendor: !!demoUser.isVendor,
        vendorVerified: !!demoUser.vendorVerified,
        kycStatus: demoUser.kycStatus || 'APPROVED',
        walletAddress: demoUser.walletAddress || null,
        role: demoUser.role || 'BUYER',
        isAdmin: !!demoUser.isAdmin,
        createdAt: demoUser.created_at || new Date().toISOString(),
        updatedAt: demoUser.updated_at || new Date().toISOString(),
      };
    } catch {}
  }

  try {
    const supabase = await createClient();
    const { data: { user }, error } = await supabase.auth.getUser();

    if (error || !user) return null;

    // Fetch profile data
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    const isAdmin = user.app_metadata?.role === 'admin';
    const isVendor = profile?.is_vendor || false;
    const vendorVerified = profile?.vendor_verified || false;

    let role: UserRole = 'BUYER';
    if (isAdmin) role = 'ADMIN';
    else if (isVendor && vendorVerified) role = 'VERIFIED_VENDOR';
    else if (isVendor) role = 'UNVERIFIED_VENDOR';

    const provider = (profile?.auth_provider || user.app_metadata?.provider || user.identities?.[0]?.provider || 'email') as string;

    return {
      id: user.id,
      userId: profile?.user_id || user.id,
      email: user.email || profile?.email || '',
      fullName: profile?.full_name || user.user_metadata?.full_name || user.user_metadata?.name || 'User',
      avatarUrl: profile?.avatar_url || user.user_metadata?.avatar_url || user.user_metadata?.picture || null,
      authProvider: provider,
      isVendor,
      vendorVerified,
      kycStatus: profile?.kyc_status || 'NONE',
      walletAddress: profile?.wallet_address || null,
      role,
      isAdmin,
      createdAt: profile?.created_at || user.created_at,
      updatedAt: profile?.updated_at || user.updated_at,
    };
  } catch {
    return null;
  }
}

/**
 * Sign out helper for server actions / routes
 */
export async function signOutUser() {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch {}
  const cookieStore = await cookies();
  cookieStore.delete('karigar_demo_user');
  redirect('/login');
}

/**
 * Require authentication. Redirects to login if not authenticated.
 */
export async function requireAuth(): Promise<AuthUser> {
  const user = await getAuthUser();
  if (!user) {
    redirect('/login');
  }
  return user;
}

/**
 * Require a specific role. Redirects if unauthorized.
 */
export async function requireRole(allowedRoles: UserRole[]): Promise<AuthUser> {
  const user = await requireAuth();
  if (!allowedRoles.includes(user.role)) {
    redirect('/');
  }
  return user;
}

/**
 * Require admin access. Redirects if not admin.
 */
export async function requireAdmin(): Promise<AuthUser> {
  const user = await requireAuth();
  if (!user.isAdmin) {
    redirect('/');
  }
  return user;
}

/**
 * Require verified vendor access.
 */
export async function requireVerifiedVendor(): Promise<AuthUser> {
  return requireRole(['VERIFIED_VENDOR']);
}

/**
 * Require any vendor (verified or unverified).
 */
export async function requireVendor(): Promise<AuthUser> {
  return requireRole(['UNVERIFIED_VENDOR', 'VERIFIED_VENDOR']);
}
