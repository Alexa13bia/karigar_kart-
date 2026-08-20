'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabaseClient';
import {
  Shield, CheckCircle2, X, AlertTriangle, Loader2,
  Eye, ThumbsUp, ThumbsDown, Clock, User, Video
} from 'lucide-react';
import { formatConfidence, getConfidenceColor, getConfidenceBadge, formatDateTime } from '@/lib/formatters';

interface Reel {
  id: string;
  vendor_id: string;
  video_url: string;
  status: string;
  confidence_score: number | null;
  extracted_metadata: any;
  created_at: string;
  vendor?: { full_name: string; avatar_url: string | null };
}

export default function AdminTriagePage() {
  const supabase = createClient();
  const [reels, setReels] = useState<Reel[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedReel, setSelectedReel] = useState<Reel | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [filter, setFilter] = useState<'NEEDS_REVIEW' | 'ALL'>('NEEDS_REVIEW');

  useEffect(() => {
    async function load() {
      let query = supabase
        .from('verification_reels')
        .select('*, vendor:profiles(full_name, avatar_url)')
        .order('created_at', { ascending: false });

      if (filter === 'NEEDS_REVIEW') {
        query = query.in('status', ['NEEDS_REVIEW', 'PENDING']);
      }

      const { data } = await query;
      setReels(data || []);
      setLoading(false);
    }
    load();
  }, [filter]);

  async function handleAction(reelId: string, action: 'APPROVE' | 'REJECT') {
    if (action === 'REJECT' && !rejectReason.trim()) {
      alert('Rejection reason is required');
      return;
    }

    setActionLoading(true);

    try {
      const res = await fetch('/api/admin/reels/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reelId,
          action,
          reason: action === 'REJECT' ? rejectReason : undefined,
        }),
      });

      if (!res.ok) throw new Error('Action failed');

      // Update local state
      setReels(prev => prev.map(r =>
        r.id === reelId
          ? { ...r, status: action === 'APPROVE' ? 'AUTO_APPROVED' : 'REJECTED' }
          : r
      ));
      setSelectedReel(null);
      setRejectReason('');
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(false);
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#FDFBF7]">
        <Loader2 className="w-8 h-8 animate-spin text-[#C85A32]" />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#FDFBF7]">
      {/* Header */}
      <header className="sticky top-0 bg-white/80 backdrop-blur-lg border-b border-[#E8E2D9] z-[1100]">
        <div className="container-app flex items-center justify-between h-16">
          <div className="flex items-center gap-3">
            <Shield className="w-6 h-6 text-[#C85A32]" />
            <h1 className="text-lg font-semibold" style={{ fontFamily: 'var(--font-display)' }}>
              Admin — Verification Triage
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setFilter('NEEDS_REVIEW')}
              className={`btn text-sm ${filter === 'NEEDS_REVIEW' ? 'btn-primary' : 'btn-outline'}`}
            >
              <Clock className="w-4 h-4" /> Needs Review
            </button>
            <button
              onClick={() => setFilter('ALL')}
              className={`btn text-sm ${filter === 'ALL' ? 'btn-primary' : 'btn-outline'}`}
            >
              All Reels
            </button>
          </div>
        </div>
      </header>

      <div className="container-app py-8">
        {reels.length === 0 ? (
          <div className="text-center py-16 text-[#6B635B]">
            <CheckCircle2 className="w-16 h-16 mx-auto mb-4 opacity-30" />
            <h2 className="text-xl font-semibold">All caught up!</h2>
            <p className="mt-2">No reels pending review at the moment.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {reels.map(reel => (
              <div key={reel.id} className="card group animate-fade-in">
                {/* Video Preview Placeholder */}
                <div className="bg-[#1E1B18] rounded-xl overflow-hidden relative" style={{ aspectRatio: '9/16', maxHeight: '300px' }}>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Video className="w-12 h-12 text-white/30" />
                  </div>

                  {/* Confidence Pill */}
                  {reel.confidence_score !== null && (
                    <div className="absolute top-3 right-3">
                      <span className={`badge ${getConfidenceBadge(reel.confidence_score)}`}>
                        {formatConfidence(reel.confidence_score)}
                      </span>
                    </div>
                  )}

                  {/* Status Pill */}
                  <div className="absolute top-3 left-3">
                    <span className={`badge ${
                      reel.status === 'NEEDS_REVIEW' ? 'badge-warning' :
                      reel.status === 'AUTO_APPROVED' ? 'badge-success' :
                      reel.status === 'REJECTED' ? 'badge-error' :
                      'badge-info'
                    }`}>
                      {reel.status}
                    </span>
                  </div>
                </div>

                {/* Maker Info */}
                <div className="flex items-center gap-3 mt-2">
                  <div className="w-8 h-8 rounded-full bg-[#C85A32]/10 flex items-center justify-center">
                    <User className="w-4 h-4 text-[#C85A32]" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">{reel.vendor?.full_name || 'Unknown Maker'}</p>
                    <p className="text-xs text-[#6B635B]">{formatDateTime(reel.created_at)}</p>
                  </div>
                </div>

                {/* Metadata */}
                {reel.extracted_metadata && (
                  <div className="text-xs text-[#6B635B] space-y-1 mt-1">
                    {reel.extracted_metadata.craft_type && (
                      <span className="badge badge-info">{reel.extracted_metadata.craft_type}</span>
                    )}
                    {reel.extracted_metadata.maker_presence_detected && (
                      <span className="badge badge-success ml-1">Maker Present</span>
                    )}
                    {reel.extracted_metadata.serial_markings_detected && (
                      <span className="badge badge-success ml-1">
                        Serial: {reel.extracted_metadata.serial_markings_text || 'detected'}
                      </span>
                    )}
                  </div>
                )}

                {/* Actions */}
                {(reel.status === 'NEEDS_REVIEW' || reel.status === 'PENDING') && (
                  <div className="flex gap-2 mt-2">
                    <button
                      onClick={() => handleAction(reel.id, 'APPROVE')}
                      disabled={actionLoading}
                      className="btn btn-verified flex-1 text-sm"
                      id={`btn-approve-${reel.id}`}
                    >
                      <ThumbsUp className="w-4 h-4" /> Approve
                    </button>
                    <button
                      onClick={() => setSelectedReel(reel)}
                      disabled={actionLoading}
                      className="btn btn-destructive flex-1 text-sm"
                      id={`btn-reject-${reel.id}`}
                    >
                      <ThumbsDown className="w-4 h-4" /> Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Rejection Modal */}
      {selectedReel && (
        <div className="fixed inset-0 bg-black/50 z-[1200] flex items-center justify-center p-4" onClick={() => setSelectedReel(null)}>
          <div className="bg-white rounded-2xl p-6 max-w-md w-full animate-slide-up" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-[#D32F2F]">Reject Verification Reel</h3>
              <button onClick={() => setSelectedReel(null)} className="p-1 hover:bg-[#F3EFEA] rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-[#6B635B] mb-4">
              Maker: <strong>{selectedReel.vendor?.full_name}</strong>
            </p>

            <label className="block text-sm font-medium mb-1.5">
              Rejection Reason <span className="text-[#D32F2F]">*</span>
            </label>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Explain why this reel was rejected..."
              className="input min-h-[100px] py-3"
              style={{ height: 'auto' }}
              required
            />

            <div className="flex gap-3 mt-4">
              <button onClick={() => setSelectedReel(null)} className="btn btn-outline flex-1">
                Cancel
              </button>
              <button
                onClick={() => handleAction(selectedReel.id, 'REJECT')}
                disabled={!rejectReason.trim() || actionLoading}
                className="btn btn-destructive flex-1"
              >
                {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
