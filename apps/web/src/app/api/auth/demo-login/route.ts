import { NextResponse, type NextRequest } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { role = 'BUYER', fullName, email } = body;

    interface DemoUserPayload {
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
      role: 'BUYER' | 'VERIFIED_VENDOR' | 'ADMIN';
      isAdmin: boolean;
      created_at: string;
      updated_at: string;
    }

    let userObj: DemoUserPayload = {
      id: 'demo-buyer-id-001',
      userId: 'demo-buyer-id-001',
      email: email || 'buyer@karigarkart.dev',
      fullName: fullName || 'Ramesh Sharma',
      avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop',
      authProvider: 'demo',
      isVendor: false,
      vendorVerified: false,
      kycStatus: 'APPROVED',
      walletAddress: '0x71C...8942',
      role: 'BUYER',
      isAdmin: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (role === 'VERIFIED_VENDOR' || role === 'vendor') {
      userObj = {
        id: 'demo-vendor-id-002',
        userId: 'demo-vendor-id-002',
        email: email || 'artisan@karigarkart.dev',
        fullName: fullName || 'Kavita Devi (Master Weaver)',
        avatarUrl: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100&h=100&fit=crop',
        authProvider: 'demo',
        isVendor: true,
        vendorVerified: true,
        kycStatus: 'APPROVED',
        walletAddress: '0x32A...1109',
        role: 'VERIFIED_VENDOR',
        isAdmin: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
    } else if (role === 'ADMIN' || role === 'admin') {
      userObj = {
        id: 'demo-admin-id-003',
        userId: 'demo-admin-id-003',
        email: email || 'admin@karigarkart.dev',
        fullName: fullName || 'Pooja Iyer (Admin)',
        avatarUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=100&h=100&fit=crop',
        authProvider: 'demo',
        isVendor: false,
        vendorVerified: false,
        kycStatus: 'APPROVED',
        walletAddress: null,
        role: 'ADMIN',
        isAdmin: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
    }

    const response = NextResponse.json({ success: true, user: userObj });

    // Set demo cookie
    response.cookies.set('karigar_demo_user', JSON.stringify(userObj), {
      httpOnly: false,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7, // 7 days
    });

    return response;
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Demo login failed' }, { status: 500 });
  }
}
