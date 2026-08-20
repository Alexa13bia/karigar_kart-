/**
 * Karigar Kart — Formatter Utilities
 * Currency, date, distance, TDS/GST calculations
 */

// ── Currency Formatting ─────────────────────────────────────

const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const INR_COMPACT = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  notation: 'compact',
  maximumFractionDigits: 1,
});

export function formatINR(amount: number): string {
  return INR_FORMATTER.format(amount);
}

export function formatINRCompact(amount: number): string {
  return INR_COMPACT.format(amount);
}

export function formatUSDC(amount: number): string {
  return `${amount.toFixed(2)} USDC`;
}

// ── Amount from paise to rupees ─────────────────────────────

export function paiseToRupees(paise: number): number {
  return paise / 100;
}

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

// ── Date Formatting ─────────────────────────────────────────

const DATE_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const DATETIME_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const RELATIVE_FORMATTER = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

export function formatDate(date: string | Date): string {
  return DATE_FORMATTER.format(new Date(date));
}

export function formatDateTime(date: string | Date): string {
  return DATETIME_FORMATTER.format(new Date(date));
}

export function formatRelativeTime(date: string | Date): string {
  const now = new Date();
  const target = new Date(date);
  const diffMs = target.getTime() - now.getTime();
  const diffSecs = Math.round(diffMs / 1000);
  const diffMins = Math.round(diffSecs / 60);
  const diffHours = Math.round(diffMins / 60);
  const diffDays = Math.round(diffHours / 24);

  if (Math.abs(diffSecs) < 60) return RELATIVE_FORMATTER.format(diffSecs, 'second');
  if (Math.abs(diffMins) < 60) return RELATIVE_FORMATTER.format(diffMins, 'minute');
  if (Math.abs(diffHours) < 24) return RELATIVE_FORMATTER.format(diffHours, 'hour');
  return RELATIVE_FORMATTER.format(diffDays, 'day');
}

// ── Countdown (for 48-hour buffer) ──────────────────────────

export function formatCountdown(targetDate: string | Date): string {
  const now = new Date();
  const target = new Date(targetDate);
  const diffMs = target.getTime() - now.getTime();

  if (diffMs <= 0) return 'Expired';

  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((diffMs % (1000 * 60)) / 1000);

  if (hours > 0) return `${hours}h ${minutes}m remaining`;
  if (minutes > 0) return `${minutes}m ${seconds}s remaining`;
  return `${seconds}s remaining`;
}

export function isCountdownExpired(targetDate: string | Date): boolean {
  return new Date(targetDate).getTime() <= Date.now();
}

// ── Distance Formatting ─────────────────────────────────────

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

// ── TDS & GST Calculations ──────────────────────────────────

export const TDS_RATE = 0.01; // 1% Section 194-O
export const PLATFORM_FEE_RATE = 0.05; // 5% platform commission
export const GST_RATE = 0.18; // 18% GST on platform fee

export interface EscrowBreakdown {
  grossAmount: number;
  tdsAmount: number;
  platformFee: number;
  gstOnFee: number;
  gstSplit: { cgst: number; sgst: number; igst: number };
  netPayout: number;
}

export function calculateEscrowBreakdown(
  grossAmount: number,
  isInterstate: boolean = false
): EscrowBreakdown {
  const tdsAmount = Math.round(grossAmount * TDS_RATE * 100) / 100;
  const platformFee = Math.round(grossAmount * PLATFORM_FEE_RATE * 100) / 100;
  const gstOnFee = Math.round(platformFee * GST_RATE * 100) / 100;

  const gstSplit = isInterstate
    ? { cgst: 0, sgst: 0, igst: gstOnFee }
    : {
        cgst: Math.round((gstOnFee / 2) * 100) / 100,
        sgst: Math.round((gstOnFee / 2) * 100) / 100,
        igst: 0,
      };

  const netPayout = Math.round((grossAmount - tdsAmount - platformFee - gstOnFee) * 100) / 100;

  return {
    grossAmount,
    tdsAmount,
    platformFee,
    gstOnFee,
    gstSplit,
    netPayout,
  };
}

// ── Order Display ID ────────────────────────────────────────

export function formatOrderId(id: string): string {
  if (id.startsWith('ORD-')) return id;
  return `ORD-${id.slice(0, 4).toUpperCase()}`;
}

// ── File size ───────────────────────────────────────────────

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ── Confidence score display ────────────────────────────────

export function formatConfidence(score: number): string {
  return `${(score * 100).toFixed(1)}%`;
}

export function getConfidenceColor(score: number): string {
  if (score >= 0.85) return 'text-[#2E7D32]'; // success green
  if (score >= 0.60) return 'text-[#ED6C02]'; // warning amber
  return 'text-[#D32F2F]'; // error red
}

export function getConfidenceBadge(score: number): string {
  if (score >= 0.85) return 'badge-success';
  if (score >= 0.60) return 'badge-warning';
  return 'badge-error';
}
