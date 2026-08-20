'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabaseClient';
import {
  Shield, CheckCircle2, Clock, Star, Package, MessageSquare,
  Upload, IndianRupee, MapPin, ArrowRight, Loader2, AlertCircle, LogOut, User as UserIcon
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { formatINR, formatDate, formatDistance } from '@/lib/formatters';

interface DashboardData {
  profile: any;
  bids: any[];
  orders: any[];
  projects: any[];
}

export default function VendorDashboard() {
  const router = useRouter();
  const supabase = createClient();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'projects' | 'bids' | 'earnings'>('projects');

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const [profileRes, bidsRes, ordersRes, projectsRes] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).single(),
        supabase.from('project_bids').select('*, project:custom_projects(title, budget_min, budget_max, status, delivery_location)').eq('vendor_id', user.id).order('created_at', { ascending: false }),
        supabase.from('escrow_orders').select('*').eq('vendor_id', user.id).order('created_at', { ascending: false }),
        supabase.from('custom_projects').select('*').eq('status', 'OPEN').order('created_at', { ascending: false }).limit(20),
      ]);

      setData({
        profile: profileRes.data,
        bids: bidsRes.data || [],
        orders: ordersRes.data || [],
        projects: projectsRes.data || [],
      });
      setLoading(false);
    }
    load();
  }, []);

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#FDFBF7]">
        <Loader2 className="w-8 h-8 animate-spin text-[#C85A32]" />
      </main>
    );
  }

  if (!data) return null;

  const { profile, bids, orders, projects } = data;
  const isVerified = profile.vendor_verified;
  const totalEarnings = orders
    .filter((o: any) => o.status === 'RELEASED')
    .reduce((sum: number, o: any) => sum + (o.net_payout || 0), 0);

  return (
    <main className="min-h-screen bg-[#FDFBF7]">
      {/* Header */}
      <header className="sticky top-0 bg-white/80 backdrop-blur-lg border-b border-[#E8E2D9] z-[1100]">
        <div className="container-app flex items-center justify-between h-16">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#C85A32] flex items-center justify-center">
                <span className="text-white font-bold text-sm">KK</span>
              </div>
            </Link>
            <h1 className="text-lg font-semibold" style={{ fontFamily: 'var(--font-display)' }}>
              Maker Dashboard
            </h1>
          </div>
          <div className="flex items-center gap-3">
            {profile && (
              <div className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-full bg-[#F3EFEA] border border-[#E8E2D9] text-xs text-[#1E1B18]">
                <UserIcon className="w-3.5 h-3.5 text-[#C85A32]" />
                <span className="font-medium max-w-[120px] truncate">{profile.full_name || 'Maker'}</span>
                <span className="text-[10px] text-[#8C827A] font-mono">({profile.id?.slice(0, 6)})</span>
              </div>
            )}
            {isVerified ? (
              <span className="badge badge-verified">
                <CheckCircle2 className="w-3 h-3" /> Verified Maker
              </span>
            ) : (
              <Link href="/verification/upload" className="badge badge-warning">
                <Clock className="w-3 h-3" /> Verification Pending
              </Link>
            )}
            <button
              onClick={handleSignOut}
              className="btn btn-outline text-xs px-2.5 py-1.5 h-8 flex items-center gap-1.5 text-[#6B635B] hover:text-[#D32F2F] hover:border-[#D32F2F]/30"
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="container-app py-8 space-y-8">
        {/* Verification Banner (if unverified) */}
        {!isVerified && (
          <div className="card bg-[#FFF4E5] border-[#ED6C02]/20 animate-fade-in">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-[#ED6C02]/10 flex items-center justify-center flex-shrink-0">
                <Upload className="w-6 h-6 text-[#ED6C02]" />
              </div>
              <div className="flex-1">
                <h3 className="font-semibold text-[#ED6C02]">Complete Your Verification</h3>
                <p className="text-sm text-[#6B635B] mt-1">
                  Upload a 30-60 second process reel showing your craft. Our AI will verify your authenticity.
                  Once verified, you can bid on projects and receive payments.
                </p>
                <Link href="/verification/upload" className="btn btn-primary mt-3 text-sm">
                  <Upload className="w-4 h-4" />
                  Upload Process Reel
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="card">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#EDF7ED] flex items-center justify-center">
                <IndianRupee className="w-5 h-5 text-[#2E7D32]" />
              </div>
              <div>
                <p className="text-sm text-[#6B635B]">Total Earnings</p>
                <p className="text-xl font-bold font-mono text-[#2E7D32]">{formatINR(totalEarnings)}</p>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#E1F5FE] flex items-center justify-center">
                <Package className="w-5 h-5 text-[#0288D1]" />
              </div>
              <div>
                <p className="text-sm text-[#6B635B]">Active Orders</p>
                <p className="text-xl font-bold">{orders.filter((o: any) => !['RELEASED', 'REFUNDED'].includes(o.status)).length}</p>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#F7EAD9] flex items-center justify-center">
                <Star className="w-5 h-5 text-[#E08E45]" />
              </div>
              <div>
                <p className="text-sm text-[#6B635B]">Submitted Bids</p>
                <p className="text-xl font-bold">{bids.length}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[#E8E2D9] gap-0">
          {(['projects', 'bids', 'earnings'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-6 py-3 text-sm font-medium border-b-2 transition-colors capitalize ${
                activeTab === tab
                  ? 'border-[#C85A32] text-[#C85A32]'
                  : 'border-transparent text-[#6B635B] hover:text-[#1E1B18]'
              }`}
            >
              {tab === 'projects' ? 'Open Projects' : tab}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        {activeTab === 'projects' && (
          <div className="space-y-4">
            {!isVerified && (
              <div className="p-4 rounded-xl bg-[#FDEDED] border border-[#F5C2C7] text-[#D32F2F] text-sm flex items-center gap-3">
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                You must complete verification and pass artisan onboarding before placing bids.
              </div>
            )}

            {projects.length === 0 ? (
              <div className="text-center py-12 text-[#6B635B]">
                <Package className="w-12 h-12 mx-auto mb-4 opacity-30" />
                <p>No open projects at the moment.</p>
              </div>
            ) : (
              projects.map((project: any) => (
                <div key={project.id} className="card hover:border-[#C85A32]/20">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <h3 className="font-semibold">{project.title}</h3>
                      <p className="text-sm text-[#6B635B] mt-1 line-clamp-2">{project.description}</p>
                    </div>
                    {isVerified && (
                      <button className="btn btn-primary text-sm">
                        Place Bid <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-4 text-xs text-[#6B635B]">
                    {project.budget_min && project.budget_max && (
                      <span className="flex items-center gap-1">
                        <IndianRupee className="w-3 h-3" />
                        {formatINR(project.budget_min)} – {formatINR(project.budget_max)}
                      </span>
                    )}
                    {project.deadline && (
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        Due {formatDate(project.deadline)}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'bids' && (
          <div className="space-y-4">
            {bids.length === 0 ? (
              <div className="text-center py-12 text-[#6B635B]">
                <MessageSquare className="w-12 h-12 mx-auto mb-4 opacity-30" />
                <p>You haven&apos;t placed any bids yet.</p>
              </div>
            ) : (
              bids.map((bid: any) => (
                <div key={bid.id} className="card">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-medium">{bid.project?.title || 'Project'}</h4>
                      <p className="text-sm text-[#6B635B]">Bid: <span className="font-mono font-medium">{formatINR(bid.bid_amount)}</span></p>
                    </div>
                    <span className={`badge ${
                      bid.status === 'ACCEPTED' ? 'badge-success' :
                      bid.status === 'REJECTED' ? 'badge-error' :
                      'badge-warning'
                    }`}>
                      {bid.status}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'earnings' && (
          <div className="space-y-4">
            {orders.length === 0 ? (
              <div className="text-center py-12 text-[#6B635B]">
                <IndianRupee className="w-12 h-12 mx-auto mb-4 opacity-30" />
                <p>No earnings yet.</p>
              </div>
            ) : (
              orders.map((order: any) => (
                <div key={order.id} className="card">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-mono text-sm font-medium">{order.display_id}</p>
                      <p className="text-sm text-[#6B635B] mt-0.5">{formatDate(order.created_at)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono font-semibold">{formatINR(order.net_payout)}</p>
                      <span className={`badge text-xs ${
                        order.status === 'RELEASED' ? 'badge-success' :
                        order.status === 'DISPUTED' ? 'badge-error' :
                        'badge-warning'
                      }`}>
                        {order.status}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </main>
  );
}
