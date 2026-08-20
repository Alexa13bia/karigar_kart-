'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { createClient } from '@/lib/supabaseClient';
import { useWebSocket } from '@/hooks/useWebSockets';
import {
  ArrowLeft, Send, Shield, AlertTriangle, Loader2,
  CheckCircle2, IndianRupee, Clock
} from 'lucide-react';
import Link from 'next/link';
import { formatINR, formatRelativeTime } from '@/lib/formatters';

interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string | null;
  message_type: string;
  quote_data: any;
  is_flagged: boolean;
  flag_reason: string | null;
  created_at: string;
}

interface Conversation {
  id: string;
  buyer_id: string;
  vendor_id: string;
  project_id: string | null;
  buyer?: { full_name: string; avatar_url: string | null };
  vendor?: { full_name: string; avatar_url: string | null };
  project?: { title: string };
}

export default function MessagesPage() {
  const supabase = createClient();
  const [userId, setUserId] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConv, setActiveConv] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [typingUsers, setTypingUsers] = useState<Set<string>>(new Set());
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeout = useRef<NodeJS.Timeout | null>(null);

  const wsUrl = process.env.NEXT_PUBLIC_GATEWAY_WS_URL || 'ws://localhost:4001';

  // Get user and token
  useEffect(() => {
    async function init() {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        setUserId(session.user.id);
        setToken(session.access_token);
      }
      // Load conversations
      const { data } = await supabase
        .from('conversations')
        .select('*, buyer:profiles!conversations_buyer_id_fkey(full_name, avatar_url), vendor:profiles!conversations_vendor_id_fkey(full_name, avatar_url), project:custom_projects(title)')
        .order('created_at', { ascending: false });

      setConversations(data || []);
      setLoading(false);
    }
    init();
  }, []);

  // WebSocket connection
  const { isConnected, isAuthenticated, sendMessage: wsSend, lastMessage } = useWebSocket({
    url: wsUrl,
    token,
    onMessage: (data) => {
      if (data.type === 'NEW_MESSAGE') {
        setMessages(prev => [...prev, data.message]);
        scrollToBottom();
      }
      if (data.type === 'MESSAGE_FLAGGED') {
        // Show safety alert — handled inline
      }
      if (data.type === 'TYPING_INDICATOR') {
        setTypingUsers(prev => {
          const next = new Set(prev);
          if (data.isTyping) next.add(data.userId);
          else next.delete(data.userId);
          return next;
        });
      }
      if (data.type === 'CONVERSATION_HISTORY') {
        setMessages(data.messages || []);
        scrollToBottom();
      }
    },
  });

  // Join conversation when selected
  useEffect(() => {
    if (activeConv && isAuthenticated) {
      wsSend({ type: 'JOIN_CONVERSATION', conversationId: activeConv.id });
    }
  }, [activeConv, isAuthenticated]);

  function scrollToBottom() {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  }

  function handleSend() {
    if (!newMessage.trim() || !activeConv) return;

    // Optimistic UI — add message immediately
    const optimisticMsg: Message = {
      id: `temp-${Date.now()}`,
      conversation_id: activeConv.id,
      sender_id: userId || '',
      content: newMessage,
      message_type: 'TEXT',
      quote_data: null,
      is_flagged: false,
      flag_reason: null,
      created_at: new Date().toISOString(),
    };

    setMessages(prev => [...prev, optimisticMsg]);
    wsSend({
      type: 'SEND_MESSAGE',
      conversationId: activeConv.id,
      content: newMessage,
    });
    setNewMessage('');
    scrollToBottom();
  }

  function handleTyping() {
    if (!activeConv) return;
    wsSend({ type: 'TYPING_START', conversationId: activeConv.id });

    if (typingTimeout.current) clearTimeout(typingTimeout.current);
    typingTimeout.current = setTimeout(() => {
      wsSend({ type: 'TYPING_STOP', conversationId: activeConv.id });
    }, 2000);
  }

  const otherName = useCallback((conv: Conversation) => {
    if (conv.buyer_id === userId) return conv.vendor?.full_name || 'Maker';
    return conv.buyer?.full_name || 'Buyer';
  }, [userId]);

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#FDFBF7]">
        <Loader2 className="w-8 h-8 animate-spin text-[#C85A32]" />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#FDFBF7] flex flex-col">
      {/* Header */}
      <header className="sticky top-0 bg-white/80 backdrop-blur-lg border-b border-[#E8E2D9] z-[1100]">
        <div className="container-app flex items-center gap-4 h-16">
          <Link href="/" className="p-2 hover:bg-[#F3EFEA] rounded-lg">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <h1 className="text-lg font-semibold" style={{ fontFamily: 'var(--font-display)' }}>
            Messages
          </h1>
          <div className="ml-auto flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-[#2E7D32]' : 'bg-[#D32F2F]'}`} />
            <span className="text-xs text-[#6B635B]">{isConnected ? 'Connected' : 'Reconnecting...'}</span>
          </div>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Conversation List */}
        <div className="w-80 border-r border-[#E8E2D9] bg-white overflow-y-auto hidden md:block">
          {conversations.length === 0 ? (
            <div className="p-8 text-center text-[#6B635B] text-sm">
              No conversations yet. Start a chat from a project or bid.
            </div>
          ) : (
            conversations.map(conv => (
              <button
                key={conv.id}
                onClick={() => setActiveConv(conv)}
                className={`w-full p-4 text-left border-b border-[#E8E2D9] hover:bg-[#F3EFEA] transition-colors ${activeConv?.id === conv.id ? 'bg-[#F3EFEA] border-l-2 border-l-[#C85A32]' : ''}`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#C85A32]/10 flex items-center justify-center text-[#C85A32] font-semibold text-sm">
                    {otherName(conv).charAt(0)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{otherName(conv)}</p>
                    <p className="text-xs text-[#6B635B] truncate">
                      {conv.project?.title || 'Direct message'}
                    </p>
                  </div>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Chat Area */}
        <div className="flex-1 flex flex-col">
          {!activeConv ? (
            <div className="flex-1 flex items-center justify-center text-[#6B635B]">
              Select a conversation to start chatting
            </div>
          ) : (
            <>
              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.map((msg) => {
                  const isMine = msg.sender_id === userId;
                  const isQuote = msg.message_type === 'QUOTE';

                  if (isQuote && msg.quote_data) {
                    return (
                      <div key={msg.id} className="max-w-sm mx-auto">
                        <div className="quote-card animate-fade-in">
                          <p className="text-xs font-semibold text-[#C85A32] uppercase tracking-wider">
                            Maker Quote Proposal
                          </p>
                          <h4 className="font-semibold text-lg mt-1">{msg.quote_data.milestone_title}</h4>
                          <div className="space-y-1 text-sm mt-3">
                            <div className="flex justify-between">
                              <span className="text-[#6B635B]">Amount</span>
                              <span className="font-mono font-semibold">{formatINR(msg.quote_data.gross_amount)}</span>
                            </div>
                            <div className="flex justify-between text-[#6B635B]">
                              <span>TDS (1%)</span>
                              <span className="font-mono">-{formatINR(msg.quote_data.tds_amount)}</span>
                            </div>
                            {(msg.quote_data.gst_split?.cgst > 0 || msg.quote_data.gst_split?.igst > 0) && (
                              <div className="flex justify-between text-[#6B635B]">
                                <span>GST</span>
                                <span className="font-mono">
                                  -{formatINR((msg.quote_data.gst_split?.cgst || 0) + (msg.quote_data.gst_split?.sgst || 0) + (msg.quote_data.gst_split?.igst || 0))}
                                </span>
                              </div>
                            )}
                            <div className="border-t border-[#E8E2D9] pt-1 flex justify-between font-semibold">
                              <span>Net Payout</span>
                              <span className="font-mono text-[#2E7D32]">{formatINR(msg.quote_data.net_payout)}</span>
                            </div>
                          </div>
                          {!isMine && (
                            <Link
                              href={`/orders/${msg.quote_data.project_id}?bid=${msg.quote_data.bid_id}`}
                              className="btn btn-primary w-full mt-4"
                            >
                              <IndianRupee className="w-4 h-4" />
                              Accept & Fund Escrow
                            </Link>
                          )}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={msg.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'} animate-fade-in`}>
                      <div className={`max-w-[70%] rounded-2xl px-4 py-2.5 ${isMine
                        ? 'bg-[#C85A32] text-white rounded-br-md'
                        : 'bg-white border border-[#E8E2D9] rounded-bl-md'
                      }`}>
                        <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                        <div className={`flex items-center gap-1 mt-1 ${isMine ? 'justify-end' : ''}`}>
                          <span className={`text-xs ${isMine ? 'text-white/60' : 'text-[#6B635B]'}`}>
                            {formatRelativeTime(msg.created_at)}
                          </span>
                          {msg.is_flagged && (
                            <span className="text-xs flex items-center gap-0.5 text-[#ED6C02]">
                              <Shield className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Flagged message alert */}
                {lastMessage?.type === 'MESSAGE_FLAGGED' && (
                  <div className="flex justify-center animate-fade-in">
                    <div className="bg-[#FFF4E5] border border-[#ED6C02]/20 rounded-xl px-4 py-2 text-sm text-[#ED6C02] flex items-center gap-2">
                      <Shield className="w-4 h-4" />
                      External contact details and off-platform payment info are hidden for safety.
                    </div>
                  </div>
                )}

                {/* Typing indicator */}
                {typingUsers.size > 0 && (
                  <div className="flex items-center gap-2 text-sm text-[#6B635B] animate-pulse">
                    <div className="flex gap-1">
                      <div className="w-1.5 h-1.5 rounded-full bg-[#6B635B] animate-bounce" style={{ animationDelay: '0ms' }} />
                      <div className="w-1.5 h-1.5 rounded-full bg-[#6B635B] animate-bounce" style={{ animationDelay: '200ms' }} />
                      <div className="w-1.5 h-1.5 rounded-full bg-[#6B635B] animate-bounce" style={{ animationDelay: '400ms' }} />
                    </div>
                    typing...
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Input */}
              <div className="border-t border-[#E8E2D9] bg-white p-4">
                <div className="flex items-center gap-3">
                  <input
                    type="text"
                    value={newMessage}
                    onChange={(e) => { setNewMessage(e.target.value); handleTyping(); }}
                    onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSend()}
                    placeholder="Type a message..."
                    className="input flex-1"
                    id="chat-input"
                  />
                  <button
                    onClick={handleSend}
                    disabled={!newMessage.trim()}
                    className="btn btn-primary p-3"
                    id="btn-send-message"
                  >
                    <Send className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
