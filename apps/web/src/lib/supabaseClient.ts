import { createBrowserClient } from '@supabase/ssr';

/**
 * Supabase browser client for client-side components.
 * Uses NEXT_PUBLIC_ env vars (safe for client exposure).
 */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
