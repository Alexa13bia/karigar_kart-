'use client';

import { useState, useEffect, useCallback } from 'react';
import { createClient } from '@/lib/supabaseClient';
import { useParams } from 'next/navigation';
import {
  ArrowLeft, Shield, Clock, Package, AlertTriangle,
  CheckCircle2, Loader2, ExternalLink, IndianRupee,
  Truck, FileWarning
} from 'lucide-react';
import Link from 'next/link';
import { formatINR, formatDateTime, formatCountdown, isCountdownExpired, formatOrderId } from '@/lib/formatters';

type EscrowStatus = 'AWAITING_PAYMENT' | 'HELD_IN_ESCROW' | 'DISPATCHED' | 'DELIVERED_PENDING_BUFFER' | 'DISPUTED' | 'RELEASED' | 'REFUNDED';

interface EscrowOrder {
  id: string;
  display_id: string;
  rail: string;
  gross_amount: number;
  withheld_tds: number;
  gst_split: { cgst: number; sgst: number; igst: number };
  net_payout: number;
  status: EscrowStatus;
  tracking_id: string | null;
  carrier_code: string | null;
  delivery_timestamp: string | null;
  auto_release_at: string | null;
  contract_address: string | null;
  dispute_reason: string | null;
  created_at: string;
  vendor: { full_name: string; avatar_url: string | null } | null;
  project: { title: string } | null;
}

const STATUS_CONFIG: Record<EscrowStatus, { label: string; color: string; icon: React.ReactNode; bg: string }> = {
  AWAITING_PAYMENT: { label: 'Awaiting Payment', color: 'text-[#ED6C02]', icon: <Clock className="w-4 h-4" />, bg: 'bg-[#FFF4E5]' },
  HELD_IN_ESCROW: { label: 'Held in Escrow', color: 'text-[#2E7D32]', icon: <Shield className="w-4 h-4" />, bg: 'bg-[#EDF7ED]' },
  DISPATCHED: { label: 'Dispatched', color: 'text-[#0288D1]', icon: <Truck className="w-4 h-4" />, bg: 'bg-[#E1F5FE]' },
  DELIVERED_PENDING_BUFFER: { label: '48hr Buyer Protection', color: 'text-[#ED6C02]', icon: <Clock className="w-4 h-4" />, bg: 'bg-[#FFF4E5]' },
  DISPUTED: { label: 'Disputed', color: 'text-[#D32F2F]', icon: <AlertTriangle className="w-4 h-4" />, bg: 'bg-[#FDEDED]' },
  RELEASED: { label: 'Released', color: 'text-[#2E7D32]', icon: <CheckCircle2 className="w-4 h-4" />, bg: 'bg-[#EDF7ED]' },
  REFUNDED: { label: 'Refunded', color: 'text-[#0288D1]', icon: <CheckCircle2 className="w-4 h-4" />, bg: 'bg-[#E1F5FE]' },
};

export default function OrderDetailPage() {
  const params = useParams();
  const orderId = params.id as string;
  const supabase = createClient();

  const [order, setOrder] = useState<EscrowOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [countdown, setCountdown] = useState('');
  const [showDispute, setShowDispute] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const [disputeSubmitting, setDisputeSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch order
  useEffect(() => {
    async function fetchOrder() {
      const { data, error } = await supabase
        .from('escrow_orders')
        .select('*, vendor:profiles!escrow_orders_vendor_id_fkey(full_name, avatar_url), project:custom_projects(title)')
        .eq('id', orderId)
        .single();

      if (error) {
        setError('Order not found');
      } else {
        setOrder(data as any);
      }
      setLoading(false);
    }
    fetchOrder();
  }, [orderId]);

  // Countdown timer
  useEffect(() => {
    if (!order?.auto_release_at || order.status !== 'DELIVERED_PENDING_BUFFER') return;

    const timer = setInterval(() => {
      setCountdown(formatCountdown(order.auto_release_at!));
    }, 1000);

    return () => clearInterval(timer);
  }, [order]);

  // Dispute submission
  async function handleDispute() {
    if (!disputeReason.trim()) return;
    setDisputeSubmitting(true);

    try {
      const response = await fetch(`/api/escrow/orders/${orderId}/dispute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: disputeReason,
          evidenceUrls: [],
        }),
      });

      if (!response.ok) throw new Error('Failed to submit dispute');

      setOrder(prev => prev ? { ...prev, status: 'DISPUTED', dispute_reason: disputeReason } : null);
      setShowDispute(false);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setDisputeSubmitting(false);
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#FDFBF7] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#C85A32]" />
      </main>
    );
  }

  if (!order) {
    return (
      <main className="min-h-screen bg-[#FDFBF7] flex items-center justify-center">
        <div className="text-center">
          <FileWarning className="w-12 h-12 text-[#6B635B] mx-auto mb-4" />
          <h2 className="text-xl font-semibold">Order Not Found</h2>
          <Link href="/" className="text-[#C85A32] mt-2 inline-block">Back to Home</Link>
        </div>
      </main>
    );
  }

  const statusConfig = STATUS_CONFIG[order.status];
  const canDispute = order.status === 'DELIVERED_PENDING_BUFFER' && order.auto_release_at && !isCountdownExpired(order.auto_release_at);

  return (
    <main className="min-h-screen bg-[#FDFBF7]">
      <header className="sticky top-0 bg-white/80 backdrop-blur-lg border-b border-[#E8E2D9] z-[1100]">
        <div className="container-app flex items-center gap-4 h-16">
          <Link href="/" className="p-2 hover:bg-[#F3EFEA] rounded-lg">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-lg font-semibold font-mono">{order.display_id}</h1>
            <p className="text-xs text-[#6B635B]">{order.project?.title || 'Custom Order'}</p>
          </div>
        </div>
      </header>

      <div className="container-app py-8 max-w-2xl space-y-6">
        {/* Status Card */}
        <div className={`card ${statusConfig.bg} border-none`}>
          <div className="flex items-center gap-3">
            <div className={`${statusConfig.color}`}>{statusConfig.icon}</div>
            <div>
              <p className={`font-semibold ${statusConfig.color}`}>{statusConfig.label}</p>
              {order.status === 'DELIVERED_PENDING_BUFFER' && (
                <p className="text-sm text-[#6B635B] mt-0.5">
                  Auto-release: {countdown}
                </p>
              )}
              {order.status === 'RELEASED' && (
                <p className="text-sm text-[#2E7D32] mt-0.5">
                  Order finalized. Payout has been released to the maker.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Amount Breakdown */}
        <div className="card">
          <h3 className="font-semibold">Payment Details</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-[#6B635B]">Gross Amount</span>
              <span className="font-mono font-medium">{formatINR(order.gross_amount)}</span>
            </div>
            <div className="flex justify-between text-[#6B635B]">
              <span>TDS (1% Sec 194-O)</span>
              <span className="font-mono">-{formatINR(order.withheld_tds)}</span>
            </div>
            {order.gst_split.cgst > 0 && (
              <div className="flex justify-between text-[#6B635B]">
                <span>CGST + SGST</span>
                <span className="font-mono">-{formatINR(order.gst_split.cgst + order.gst_split.sgst)}</span>
              </div>
            )}
            {order.gst_split.igst > 0 && (
              <div className="flex justify-between text-[#6B635B]">
                <span>IGST</span>
                <span className="font-mono">-{formatINR(order.gst_split.igst)}</span>
              </div>
            )}
            <div className="border-t border-[#E8E2D9] pt-2 flex justify-between font-semibold">
              <span>Maker Payout</span>
              <span className="font-mono text-[#2E7D32]">{formatINR(order.net_payout)}</span>
            </div>
          </div>

          {/* Rail indicator */}
          <div className="flex items-center gap-2 mt-2">
            <span className={`badge ${order.rail === 'WEB3_CONTRACT' ? 'badge-info' : 'badge-verified'}`}>
              {order.rail === 'WEB3_CONTRACT' ? '⛓ Web3 Escrow' : '🏦 Nodal Escrow'}
            </span>
            {order.contract_address && (
              <span className="text-xs font-mono text-[#6B635B] truncate max-w-[200px]">
                {order.contract_address}
              </span>
            )}
          </div>
        </div>

        {/* Tracking */}
        {order.tracking_id && (
          <div className="card">
            <h3 className="font-semibold">Delivery Tracking</h3>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-[#6B635B]">{order.carrier_code}</p>
                <p className="font-mono text-sm">{order.tracking_id}</p>
              </div>
              {order.delivery_timestamp && (
                <p className="text-sm text-[#2E7D32]">
                  Delivered {formatDateTime(order.delivery_timestamp)}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Dispute Button */}
        {canDispute && (
          <div className="card border-[#F5C2C7]">
            {!showDispute ? (
              <button
                onClick={() => setShowDispute(true)}
                className="btn btn-destructive w-full"
                id="btn-open-dispute"
              >
                <AlertTriangle className="w-4 h-4" />
                Raise Dispute
              </button>
            ) : (
              <div className="space-y-4">
                <h3 className="font-semibold text-[#D32F2F]">Submit Dispute</h3>
                <textarea
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                  placeholder="Describe the issue with your order..."
                  className="input min-h-[100px] py-3"
                  style={{ height: 'auto' }}
                  required
                />
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowDispute(false)}
                    className="btn btn-outline flex-1"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleDispute}
                    disabled={!disputeReason.trim() || disputeSubmitting}
                    className="btn btn-destructive flex-1"
                    id="btn-submit-dispute"
                  >
                    {disputeSubmitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      'Submit Dispute'
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
