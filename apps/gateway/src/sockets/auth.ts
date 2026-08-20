import { createClient } from '@supabase/supabase-js';
import type { WebSocket } from 'ws';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const supabase = createClient(supabaseUrl, supabaseServiceKey);

interface AuthResult {
  userId: string;
  email: string;
  role: string;
}

/**
 * Authenticate a WebSocket connection using Supabase JWT.
 * Returns user info if valid, null if invalid.
 */
export async function authenticateWebSocket(token: string): Promise<AuthResult | null> {
  try {
    // Remove 'Bearer ' prefix if present
    const jwt = token.startsWith('Bearer ') ? token.slice(7) : token;

    const { data: { user }, error } = await supabase.auth.getUser(jwt);

    if (error || !user) {
      console.warn('[WS Auth] Invalid token:', error?.message);
      return null;
    }

    // Check for admin claim in app_metadata
    const role = user.app_metadata?.role || 'user';

    return {
      userId: user.id,
      email: user.email || '',
      role,
    };
  } catch (err) {
    console.error('[WS Auth] Error:', err);
    return null;
  }
}

/**
 * Verify that a user is a participant in a conversation.
 */
export async function verifyConversationAccess(
  userId: string,
  conversationId: string
): Promise<boolean> {
  const { data, error } = await supabase
    .from('conversations')
    .select('id')
    .eq('id', conversationId)
    .or(`buyer_id.eq.${userId},vendor_id.eq.${userId}`)
    .single();

  return !error && !!data;
}

/**
 * Check if a user is a verified vendor.
 */
export async function isVerifiedVendor(userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('profiles')
    .select('vendor_verified')
    .eq('id', userId)
    .eq('is_vendor', true)
    .eq('vendor_verified', true)
    .single();

  return !error && !!data;
}

export { supabase };
