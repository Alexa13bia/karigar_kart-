'use client';

import { createClient } from '@/lib/supabaseClient';
import {
  Hammer, Shield, Sparkles, CheckCircle2, AlertCircle, Eye, EyeOff,
  ArrowRight, ArrowLeft, Mail, Lock, User as UserIcon, Loader2
} from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, useTransition, Suspense } from 'react';

type AuthMode = 'signin' | 'signup' | 'forgot_password';

function formatAuthError(error: unknown): string {
  if (!error) return 'Authentication failed. Please try again.';
  const msg =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error && 'message' in error
      ? String((error as { message?: string }).message)
      : String(error);
  const lower = msg.toLowerCase();

  if (lower.includes('failed to fetch') || lower.includes('network') || lower.includes('econnrefused')) {
    return 'Unable to connect to the Supabase authentication server. Please check your NEXT_PUBLIC_SUPABASE_URL and keys in .env.local, or verify your network connection.';
  }
  if (lower.includes('invalid login credentials') || lower.includes('invalid credentials')) {
    return 'Incorrect email or password. Please try again.';
  }
  if (lower.includes('already registered') || lower.includes('user already exists') || lower.includes('email already in use')) {
    return 'An account with this email already exists. Please sign in instead.';
  }
  if (lower.includes('email not confirmed') || lower.includes('email_not_confirmed')) {
    return 'Please verify your email address before signing in.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (lower.includes('invalid api key') || lower.includes('jwt') || lower.includes('anon key')) {
    return 'Invalid Supabase API key. Please check NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local.';
  }
  return msg || 'Authentication failed. Please try again.';
}

function AuthContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get('redirectTo') || searchParams.get('next') || '/';
  
  const initialError = (() => {
    const urlError = searchParams.get('error');
    const urlErrorDesc = searchParams.get('error_description') || searchParams.get('message');
    if (!urlError) return null;
    if (urlError === 'cancelled') {
      return 'Sign-in was cancelled. You can try again whenever you are ready.';
    } else if (urlError === 'session_error') {
      return 'Authentication session could not be established. Please try again.';
    } else if (urlError === 'missing_code') {
      return 'Invalid authorization response received. Please try again.';
    } else if (urlError === 'auth_failed') {
      return 'Sign-in failed. Please check your credentials and try again.';
    } else if (urlErrorDesc) {
      try {
        return decodeURIComponent(urlErrorDesc);
      } catch {
        return urlErrorDesc;
      }
    }
    return 'Sign-in failed. Please try again.';
  })();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [loadingAction, setLoadingAction] = useState<'google' | 'apple' | 'email' | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Form Fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const supabase = createClient();
  const [, startTransition] = useTransition();

  // Handle 1-Click Fast-Track Demo Login
  async function handleDemoLogin(role: 'buyer' | 'vendor' | 'admin', customName?: string, customEmail?: string) {
    setLoadingAction('email');
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await fetch('/api/auth/demo-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: role === 'vendor' ? 'VERIFIED_VENDOR' : role === 'admin' ? 'ADMIN' : 'BUYER',
          fullName: customName,
          email: customEmail,
        }),
      });

      if (res.ok) {
        startTransition(() => {
          let dest = redirectTo;
          if (dest === '/' || !dest) {
            if (role === 'vendor') dest = '/dashboard';
            else if (role === 'admin') dest = '/triage';
            else dest = '/projects/new';
          }
          router.push(dest);
          router.refresh();
        });
      } else {
        setErrorMessage('Failed to sign in with demo mode. Please try again.');
        setLoadingAction(null);
      }
    } catch {
      setErrorMessage('Network error initiating demo login.');
      setLoadingAction(null);
    }
  }

  // Handle Google / Apple OAuth
  async function handleOAuth(provider: 'google' | 'apple') {
    setLoadingAction(provider);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const callbackUrl = `${window.location.origin}/callback?next=${encodeURIComponent(redirectTo)}`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: callbackUrl,
          queryParams: {
            access_type: 'offline',
            prompt: 'select_account',
          },
        },
      });

      if (error) {
        setErrorMessage(formatAuthError(error));
        setLoadingAction(null);
      }
    } catch (err: unknown) {
      setErrorMessage(formatAuthError(err));
      setLoadingAction(null);
    }
  }

  // Handle Email + Password Sign In
  async function handleEmailSignIn(e: React.FormEvent) {
    e.preventDefault();
    if (!email || !password) {
      setErrorMessage('Please enter both email and password.');
      return;
    }

    setLoadingAction('email');
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        setErrorMessage(formatAuthError(error));
        setLoadingAction(null);
        return;
      }

      if (data.session) {
        startTransition(() => {
          router.push(redirectTo);
          router.refresh();
        });
      }
    } catch (err: unknown) {
      setErrorMessage(formatAuthError(err));
      setLoadingAction(null);
    }
  }

  // Handle Email + Password Sign Up
  async function handleEmailSignUp(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) {
      setErrorMessage('Please enter your full name.');
      return;
    }
    if (!email.trim() || !password) {
      setErrorMessage('Please fill in all required fields.');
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

    setLoadingAction('email');
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const callbackUrl = `${window.location.origin}/callback?next=${encodeURIComponent(redirectTo)}`;
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
          },
          emailRedirectTo: callbackUrl,
        },
      });

      if (error) {
        setErrorMessage(formatAuthError(error));
        setLoadingAction(null);
        return;
      }

      // Check if user session was created immediately or confirmation email was sent
      if (data.session) {
        // Automatically sync profile
        if (data.user) {
          await supabase.from('profiles').upsert(
            {
              id: data.user.id,
              user_id: data.user.id,
              email: data.user.email,
              full_name: fullName.trim(),
              auth_provider: 'email',
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'id' }
          );
        }
        startTransition(() => {
          router.push(redirectTo);
          router.refresh();
        });
      } else {
        setSuccessMessage('Account created! Please check your email to confirm your account before signing in.');
        setLoadingAction(null);
        setMode('signin');
      }
    } catch (err: unknown) {
      setErrorMessage(formatAuthError(err));
      setLoadingAction(null);
    }
  }

  // Handle Forgot Password
  async function handleForgotPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) {
      setErrorMessage('Please enter your email address.');
      return;
    }

    setLoadingAction('email');
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const resetRedirectUrl = `${window.location.origin}/reset-password`;
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: resetRedirectUrl,
      });

      if (error) {
        setErrorMessage(formatAuthError(error));
      } else {
        setSuccessMessage('Password reset link has been sent to your email address.');
      }
    } catch (err: unknown) {
      setErrorMessage(formatAuthError(err));
    } finally {
      setLoadingAction(null);
    }
  }

  const isAnyLoading = loadingAction !== null;

  return (
    <main className="min-h-screen flex bg-[#FDFBF7]">
      {/* Left Panel — Brand Storytelling */}
      <div className="hidden lg:flex flex-1 bg-[#2C4A3E] relative overflow-hidden flex-col justify-between p-12">
        <div className="absolute inset-0 bg-gradient-to-br from-[#2C4A3E] via-[#1a3a2e] to-[#0f2a20]" />
        <div className="absolute top-1/4 -right-20 w-80 h-80 rounded-full bg-[#C85A32]/10 blur-3xl" />
        <div className="absolute bottom-1/4 -left-20 w-96 h-96 rounded-full bg-[#E08E45]/10 blur-3xl" />

        <div className="relative z-10">
          <Link href="/" className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#C85A32] flex items-center justify-center shadow-lg">
              <Hammer className="w-6 h-6 text-white" />
            </div>
            <span className="text-2xl font-bold text-white tracking-wide" style={{ fontFamily: 'var(--font-display)' }}>
              Karigar<span className="text-[#E08E45]">Kart</span>
            </span>
          </Link>
        </div>

        <div className="relative z-10 space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 text-white/90 text-xs font-medium backdrop-blur-md">
            <Sparkles className="w-3.5 h-3.5 text-[#E08E45]" />
            AI-Verified Artisan Marketplace
          </div>

          <h2 className="text-4xl font-bold text-white leading-tight" style={{ fontFamily: 'var(--font-display)' }}>
            Where artisans meet<br />
            <span className="text-[#E08E45]">appreciators</span>
          </h2>

          <p className="text-white/70 text-base max-w-md leading-relaxed">
            Join a trusted community of verified Indian makers and discerning buyers. 
            Every transaction is protected by escrow, every craft process is AI-verified.
          </p>

          <div className="flex items-center gap-4 pt-4">
            <div className="flex items-center gap-2 text-xs font-medium text-white/70">
              <Shield className="w-4 h-4 text-[#E08E45]" />
              AI Verified
            </div>
            <div className="w-1 h-1 rounded-full bg-white/30" />
            <div className="flex items-center gap-2 text-xs font-medium text-white/70">
              <Shield className="w-4 h-4 text-[#E08E45]" />
              Escrow Protected
            </div>
            <div className="w-1 h-1 rounded-full bg-white/30" />
            <div className="flex items-center gap-2 text-xs font-medium text-white/70">
              <Shield className="w-4 h-4 text-[#E08E45]" />
              48hr Buyer Shield
            </div>
          </div>
        </div>

        <div className="relative z-10 text-white/40 text-xs">
          © {new Date().getFullYear()} KarigarKart. All rights reserved.
        </div>
      </div>

      {/* Right Panel — Interactive Auth Form */}
      <div className="flex-1 flex items-center justify-center p-6 md:p-12 overflow-y-auto">
        <div className="w-full max-w-md space-y-6">
          {/* Mobile Logo */}
          <div className="lg:hidden flex items-center gap-3 justify-center mb-6">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#C85A32] flex items-center justify-center shadow-md">
                <Hammer className="w-5 h-5 text-white" />
              </div>
              <span className="text-xl font-bold" style={{ fontFamily: 'var(--font-display)' }}>
                Karigar<span className="text-[#C85A32]">Kart</span>
              </span>
            </Link>
          </div>

          {/* Heading */}
          <div className="text-center lg:text-left space-y-1">
            <h1 className="text-2xl md:text-3xl font-bold text-[#1E1B18]" style={{ fontFamily: 'var(--font-display)' }}>
              {mode === 'signin' && 'Welcome Back'}
              {mode === 'signup' && 'Create Your Account'}
              {mode === 'forgot_password' && 'Reset Your Password'}
            </h1>
            <p className="text-sm text-[#6B635B]">
              {mode === 'signin' && 'Sign in to access your orders, maker dashboard, and custom projects.'}
              {mode === 'signup' && 'Join KarigarKart to commission crafts or showcase your artisan skills.'}
              {mode === 'forgot_password' && 'Enter your email address and we will send you a password reset link.'}
            </p>
          </div>

          {/* Mode Switcher Tabs (Sign In / Sign Up) */}
          {mode !== 'forgot_password' && (
            <div className="flex p-1 bg-[#EFEAE2] rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                disabled={isAnyLoading}
                className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all ${
                  mode === 'signin'
                    ? 'bg-white text-[#1E1B18] shadow-sm'
                    : 'text-[#6B635B] hover:text-[#1E1B18]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                disabled={isAnyLoading}
                className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all ${
                  mode === 'signup'
                    ? 'bg-white text-[#1E1B18] shadow-sm'
                    : 'text-[#6B635B] hover:text-[#1E1B18]'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {/* Alerts */}
          {errorMessage && (
            <div className="p-4 rounded-xl bg-[#FDEDED] border border-[#F5C2C7] text-[#D32F2F] text-sm space-y-3 animate-fade-in">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <div className="flex-1 leading-relaxed">{errorMessage}</div>
                <button
                  type="button"
                  onClick={() => setErrorMessage(null)}
                  className="text-[#D32F2F] font-bold text-xs opacity-70 hover:opacity-100"
                >
                  ✕
                </button>
              </div>

              {/* Quick bypass if Supabase is offline/unconfigured */}
              {errorMessage.includes('NEXT_PUBLIC_SUPABASE_URL') && (
                <div className="pt-2 border-t border-[#F5C2C7]/60">
                  <div className="text-xs font-semibold text-[#B71C1C] mb-2 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#C85A32]" />
                    <span>Instant Demo Mode (No Supabase required):</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => handleDemoLogin('buyer', fullName || 'Test Buyer', email || 'buyer@example.com')}
                      disabled={isAnyLoading}
                      className="py-1.5 px-2 bg-white hover:bg-[#FDF3EE] border border-[#E8E2D9] rounded-lg text-xs font-medium text-[#1E1B18] shadow-sm transition-all text-center hover:border-[#C85A32]"
                    >
                      🛒 As Buyer
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDemoLogin('vendor', fullName || 'Kavita Devi', email || 'artisan@example.com')}
                      disabled={isAnyLoading}
                      className="py-1.5 px-2 bg-white hover:bg-[#FDF3EE] border border-[#E8E2D9] rounded-lg text-xs font-medium text-[#1E1B18] shadow-sm transition-all text-center hover:border-[#C85A32]"
                    >
                      🔨 As Artisan
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDemoLogin('admin', fullName || 'Admin User', email || 'admin@example.com')}
                      disabled={isAnyLoading}
                      className="py-1.5 px-2 bg-white hover:bg-[#FDF3EE] border border-[#E8E2D9] rounded-lg text-xs font-medium text-[#1E1B18] shadow-sm transition-all text-center hover:border-[#C85A32]"
                    >
                      🛡️ As Admin
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Quick Demo Access Bar */}
          <div className="p-3 bg-gradient-to-r from-[#FDF3EE] to-[#FAF6F0] rounded-xl border border-[#E8E2D9] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#1E1B18] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#C85A32]" />
                1-Click Quick Demo Sign-In
              </span>
              <span className="text-[10px] text-[#8C827A] font-medium uppercase tracking-wider">Dev Mode</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleDemoLogin('buyer')}
                disabled={isAnyLoading}
                className="py-1.5 px-2 bg-white hover:bg-[#F8F5F0] border border-[#E8E2D9] rounded-lg text-xs font-medium text-[#1E1B18] transition-all text-center hover:border-[#C85A32] shadow-xs"
              >
                🛒 Buyer
              </button>
              <button
                type="button"
                onClick={() => handleDemoLogin('vendor')}
                disabled={isAnyLoading}
                className="py-1.5 px-2 bg-white hover:bg-[#F8F5F0] border border-[#E8E2D9] rounded-lg text-xs font-medium text-[#1E1B18] transition-all text-center hover:border-[#C85A32] shadow-xs"
              >
                🔨 Artisan
              </button>
              <button
                type="button"
                onClick={() => handleDemoLogin('admin')}
                disabled={isAnyLoading}
                className="py-1.5 px-2 bg-white hover:bg-[#F8F5F0] border border-[#E8E2D9] rounded-lg text-xs font-medium text-[#1E1B18] transition-all text-center hover:border-[#C85A32] shadow-xs"
              >
                🛡️ Admin
              </button>
            </div>
          </div>

          {successMessage && (
            <div className="p-3.5 rounded-xl bg-[#EDF7ED] border border-[#C8E6C9] text-[#2E7D32] text-sm flex items-start gap-2.5 animate-fade-in">
              <CheckCircle2 className="w-4 h-4 mt-0.5 flex-shrink-0" />
              <div className="flex-1">{successMessage}</div>
              <button
                type="button"
                onClick={() => setSuccessMessage(null)}
                className="text-[#2E7D32] font-bold text-xs opacity-70 hover:opacity-100"
              >
                ✕
              </button>
            </div>
          )}

          {/* OAuth Buttons (Only shown for signin/signup) */}
          {mode !== 'forgot_password' && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => handleOAuth('google')}
                disabled={isAnyLoading}
                className="w-full flex items-center justify-center gap-3 h-11 rounded-xl border border-[#E8E2D9] bg-white hover:bg-[#F8F5F0] transition-all text-[#1E1B18] text-sm font-medium shadow-sm hover:shadow disabled:opacity-60 disabled:cursor-not-allowed"
                id="btn-google-signin"
              >
                {loadingAction === 'google' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#C85A32]" />
                ) : (
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                  </svg>
                )}
                <span>Continue with Google</span>
              </button>

              <button
                type="button"
                onClick={() => handleOAuth('apple')}
                disabled={isAnyLoading}
                className="w-full flex items-center justify-center gap-3 h-11 rounded-xl bg-[#1E1B18] hover:bg-[#2F2B26] transition-all text-white text-sm font-medium shadow-sm hover:shadow disabled:opacity-60 disabled:cursor-not-allowed"
                id="btn-apple-signin"
              >
                {loadingAction === 'apple' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                ) : (
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
                  </svg>
                )}
                <span>Continue with Apple</span>
              </button>

              <div className="relative py-2">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-[#E8E2D9]" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-[#FDFBF7] px-3 text-[#8C827A]">
                    or continue with email
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Form: Sign In */}
          {mode === 'signin' && (
            <form onSubmit={handleEmailSignIn} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#1E1B18] mb-1.5" htmlFor="signin-email">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8C827A]" />
                  <input
                    id="signin-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={isAnyLoading}
                    placeholder="you@example.com"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E8E2D9] bg-white text-sm text-[#1E1B18] placeholder-[#B5AEA5] focus:outline-none focus:ring-2 focus:ring-[#C85A32]/20 focus:border-[#C85A32] transition-all disabled:bg-[#F8F5F0]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-[#1E1B18]" htmlFor="signin-password">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot_password');
                      setErrorMessage(null);
                      setSuccessMessage(null);
                    }}
                    disabled={isAnyLoading}
                    className="text-xs text-[#C85A32] hover:underline font-medium"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8C827A]" />
                  <input
                    id="signin-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={isAnyLoading}
                    placeholder="••••••••"
                    className="w-full h-11 pl-10 pr-10 rounded-xl border border-[#E8E2D9] bg-white text-sm text-[#1E1B18] placeholder-[#B5AEA5] focus:outline-none focus:ring-2 focus:ring-[#C85A32]/20 focus:border-[#C85A32] transition-all disabled:bg-[#F8F5F0]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    disabled={isAnyLoading}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8C827A] hover:text-[#1E1B18]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isAnyLoading}
                className="w-full h-11 rounded-xl bg-[#C85A32] hover:bg-[#B34E2A] text-white text-sm font-medium flex items-center justify-center gap-2 shadow-md shadow-[#C85A32]/20 hover:shadow-lg transition-all disabled:opacity-60 disabled:cursor-not-allowed"
                id="btn-email-signin"
              >
                {loadingAction === 'email' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* Form: Sign Up */}
          {mode === 'signup' && (
            <form onSubmit={handleEmailSignUp} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#1E1B18] mb-1.5" htmlFor="signup-name">
                  Full Name
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8C827A]" />
                  <input
                    id="signup-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    disabled={isAnyLoading}
                    placeholder="Ramesh Sharma"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E8E2D9] bg-white text-sm text-[#1E1B18] placeholder-[#B5AEA5] focus:outline-none focus:ring-2 focus:ring-[#C85A32]/20 focus:border-[#C85A32] transition-all disabled:bg-[#F8F5F0]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1E1B18] mb-1.5" htmlFor="signup-email">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8C827A]" />
                  <input
                    id="signup-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={isAnyLoading}
                    placeholder="you@example.com"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E8E2D9] bg-white text-sm text-[#1E1B18] placeholder-[#B5AEA5] focus:outline-none focus:ring-2 focus:ring-[#C85A32]/20 focus:border-[#C85A32] transition-all disabled:bg-[#F8F5F0]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1E1B18] mb-1.5" htmlFor="signup-password">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8C827A]" />
                  <input
                    id="signup-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={isAnyLoading}
                    placeholder="At least 6 characters"
                    className="w-full h-11 pl-10 pr-10 rounded-xl border border-[#E8E2D9] bg-white text-sm text-[#1E1B18] placeholder-[#B5AEA5] focus:outline-none focus:ring-2 focus:ring-[#C85A32]/20 focus:border-[#C85A32] transition-all disabled:bg-[#F8F5F0]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    disabled={isAnyLoading}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8C827A] hover:text-[#1E1B18]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1E1B18] mb-1.5" htmlFor="signup-confirm-password">
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8C827A]" />
                  <input
                    id="signup-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    disabled={isAnyLoading}
                    placeholder="Repeat password"
                    className="w-full h-11 pl-10 pr-10 rounded-xl border border-[#E8E2D9] bg-white text-sm text-[#1E1B18] placeholder-[#B5AEA5] focus:outline-none focus:ring-2 focus:ring-[#C85A32]/20 focus:border-[#C85A32] transition-all disabled:bg-[#F8F5F0]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    disabled={isAnyLoading}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8C827A] hover:text-[#1E1B18]"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isAnyLoading}
                className="w-full h-11 rounded-xl bg-[#C85A32] hover:bg-[#B34E2A] text-white text-sm font-medium flex items-center justify-center gap-2 shadow-md shadow-[#C85A32]/20 hover:shadow-lg transition-all disabled:opacity-60 disabled:cursor-not-allowed mt-2"
                id="btn-email-signup"
              >
                {loadingAction === 'email' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                ) : (
                  <>
                    <span>Create Account</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* Form: Forgot Password */}
          {mode === 'forgot_password' && (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#1E1B18] mb-1.5" htmlFor="forgot-email">
                  Registered Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8C827A]" />
                  <input
                    id="forgot-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={isAnyLoading}
                    placeholder="you@example.com"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E8E2D9] bg-white text-sm text-[#1E1B18] placeholder-[#B5AEA5] focus:outline-none focus:ring-2 focus:ring-[#C85A32]/20 focus:border-[#C85A32] transition-all disabled:bg-[#F8F5F0]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isAnyLoading}
                className="w-full h-11 rounded-xl bg-[#C85A32] hover:bg-[#B34E2A] text-white text-sm font-medium flex items-center justify-center gap-2 shadow-md shadow-[#C85A32]/20 hover:shadow-lg transition-all disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {loadingAction === 'email' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                ) : (
                  <>
                    <span>Send Reset Instructions</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMessage(null);
                }}
                disabled={isAnyLoading}
                className="w-full py-2 text-xs font-semibold text-[#6B635B] hover:text-[#1E1B18] flex items-center justify-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Sign In</span>
              </button>
            </form>
          )}

          {/* Privacy & Terms */}
          <div className="pt-2 text-center text-xs text-[#8C827A] space-y-1">
            <p>
              By continuing, you agree to our{' '}
              <Link href="/terms" className="underline hover:text-[#1E1B18]">
                Terms of Service
              </Link>{' '}
              and{' '}
              <Link href="/privacy" className="underline hover:text-[#1E1B18]">
                Privacy Policy
              </Link>.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#FDFBF7]">
          <Loader2 className="w-8 h-8 animate-spin text-[#C85A32]" />
        </div>
      }
    >
      <AuthContent />
    </Suspense>
  );
}
