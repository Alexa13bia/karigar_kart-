'use client';

import { createClient } from '@/lib/supabaseClient';
import { Hammer, Lock, Eye, EyeOff, CheckCircle2, AlertCircle, ArrowRight, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

function formatAuthError(error: unknown): string {
  if (!error) return 'Failed to update password. Please try again.';
  const msg =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error && 'message' in error
      ? String((error as { message?: string }).message)
      : String(error);
  const lower = msg.toLowerCase();

  if (lower.includes('failed to fetch') || lower.includes('network') || lower.includes('econnrefused')) {
    return 'Unable to connect to the Supabase authentication server. Please check your Supabase configuration in .env.local or your network connection.';
  }
  if (lower.includes('expired') || lower.includes('invalid token')) {
    return 'Your password reset link has expired. Please request a new reset link from the login page.';
  }
  return msg || 'Failed to update password. Please try again.';
}

export default function ResetPasswordPage() {
  const router = useRouter();
  const supabase = createClient();
  const [, startTransition] = useTransition();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();

    if (!password) {
      setErrorMessage('Please enter a new password.');
      return;
    }
    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const { error } = await supabase.auth.updateUser({
        password,
      });

      if (error) {
        setErrorMessage(formatAuthError(error));
        setLoading(false);
        return;
      }

      setSuccessMessage('Your password has been successfully reset! Redirecting to dashboard...');
      setTimeout(() => {
        startTransition(() => {
          router.push('/dashboard');
          router.refresh();
        });
      }, 1500);
    } catch (err: unknown) {
      setErrorMessage(formatAuthError(err));
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-6 bg-[#FDFBF7]">
      <div className="w-full max-w-md bg-white p-8 rounded-2xl border border-[#E8E2D9] shadow-lg shadow-black/5 space-y-6">
        <div className="text-center space-y-2">
          <Link href="/" className="inline-flex items-center gap-2 mb-2">
            <div className="w-10 h-10 rounded-xl bg-[#C85A32] flex items-center justify-center shadow-md">
              <Hammer className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-bold" style={{ fontFamily: 'var(--font-display)' }}>
              Karigar<span className="text-[#C85A32]">Kart</span>
            </span>
          </Link>
          <h1 className="text-2xl font-bold text-[#1E1B18]" style={{ fontFamily: 'var(--font-display)' }}>
            Set New Password
          </h1>
          <p className="text-xs text-[#6B635B]">
            Please enter your new password below. Make sure it is at least 6 characters long.
          </p>
        </div>

        {errorMessage && (
          <div className="p-3.5 rounded-xl bg-[#FDEDED] border border-[#F5C2C7] text-[#D32F2F] text-sm flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <span className="flex-1">{errorMessage}</span>
          </div>
        )}

        {successMessage && (
          <div className="p-3.5 rounded-xl bg-[#EDF7ED] border border-[#C8E6C9] text-[#2E7D32] text-sm flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <span className="flex-1">{successMessage}</span>
          </div>
        )}

        {!successMessage && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#1E1B18] mb-1.5" htmlFor="new-password">
                New Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8C827A]" />
                <input
                  id="new-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                  placeholder="At least 6 characters"
                  className="w-full h-11 pl-10 pr-10 rounded-xl border border-[#E8E2D9] bg-white text-sm text-[#1E1B18] placeholder-[#B5AEA5] focus:outline-none focus:ring-2 focus:ring-[#C85A32]/20 focus:border-[#C85A32] transition-all disabled:bg-[#F8F5F0]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  disabled={loading}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8C827A] hover:text-[#1E1B18]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1E1B18] mb-1.5" htmlFor="confirm-new-password">
                Confirm New Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8C827A]" />
                <input
                  id="confirm-new-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={loading}
                  placeholder="Repeat new password"
                  className="w-full h-11 pl-10 pr-10 rounded-xl border border-[#E8E2D9] bg-white text-sm text-[#1E1B18] placeholder-[#B5AEA5] focus:outline-none focus:ring-2 focus:ring-[#C85A32]/20 focus:border-[#C85A32] transition-all disabled:bg-[#F8F5F0]"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  disabled={loading}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8C827A] hover:text-[#1E1B18]"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-xl bg-[#C85A32] hover:bg-[#B34E2A] text-white text-sm font-medium flex items-center justify-center gap-2 shadow-md shadow-[#C85A32]/20 hover:shadow-lg transition-all disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin text-white" />
              ) : (
                <>
                  <span>Save New Password</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}

        <div className="text-center pt-2">
          <Link href="/login" className="text-xs text-[#6B635B] hover:text-[#1E1B18] font-medium">
            Back to Sign In
          </Link>
        </div>
      </div>
    </main>
  );
}
