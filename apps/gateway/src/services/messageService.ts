import { supabase } from '../sockets/auth';

interface PersistMessageParams {
  conversationId: string;
  senderId: string;
  content: string;
  messageType: string;
  quoteData?: any;
  isFlagged: boolean;
  flagReason: string | null;
}

/**
 * Persist a message to the database.
 */
export async function persistMessage(params: PersistMessageParams) {
  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: params.conversationId,
      sender_id: params.senderId,
      content: params.content,
      message_type: params.messageType,
      quote_data: params.quoteData || null,
      is_flagged: params.isFlagged,
      flag_reason: params.flagReason,
    })
    .select()
    .single();

  if (error) {
    console.error('[MessageService] Failed to persist message:', error);
    return null;
  }

  return data;
}

/**
 * Load conversation messages with pagination.
 */
export async function loadConversationMessages(
  conversationId: string,
  limit: number = 50,
  before?: string
) {
  let query = supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })
    .limit(limit);

  if (before) {
    query = query.lt('created_at', before);
  }

  const { data, error } = await query;

  if (error) {
    console.error('[MessageService] Failed to load messages:', error);
    return [];
  }

  return data || [];
}

/**
 * Create or get a conversation between buyer and vendor.
 */
export async function getOrCreateConversation(
  buyerId: string,
  vendorId: string,
  projectId?: string
) {
  // Try to find existing conversation
  let query = supabase
    .from('conversations')
    .select('*')
    .eq('buyer_id', buyerId)
    .eq('vendor_id', vendorId);

  if (projectId) {
    query = query.eq('project_id', projectId);
  }

  const { data: existing } = await query.single();

  if (existing) return existing;

  // Create new conversation
  const { data: created, error } = await supabase
    .from('conversations')
    .insert({
      buyer_id: buyerId,
      vendor_id: vendorId,
      project_id: projectId || null,
    })
    .select()
    .single();

  if (error) {
    console.error('[MessageService] Failed to create conversation:', error);
    return null;
  }

  return created;
}
