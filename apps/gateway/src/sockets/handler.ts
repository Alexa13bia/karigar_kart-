import { WebSocketServer, WebSocket } from 'ws';
import { authenticateWebSocket, verifyConversationAccess, isVerifiedVendor } from './auth';
import { joinRoom, leaveAllRooms, broadcastToRoom, broadcastToAll } from './rooms';
import { persistMessage, loadConversationMessages } from '../services/messageService';
import { createQuoteMessage } from '../services/quoteService';
import { sanitizeText } from '../sanitizers/textSanitizer';
import { scanImageForContactInfo } from '../sanitizers/imageSanitizer';

interface AuthenticatedSocket extends WebSocket {
  userId?: string;
  isAuthenticated?: boolean;
}

/**
 * Setup the WebSocket server with authentication and message handling.
 */
export function setupWebSocketServer(wss: WebSocketServer): void {
  wss.on('connection', (ws: AuthenticatedSocket) => {
    console.log('[WS] New connection');

    // Set a timeout for authentication
    const authTimeout = setTimeout(() => {
      if (!ws.isAuthenticated) {
        ws.send(JSON.stringify({ type: 'AUTH_ERROR', error: 'Authentication timeout' }));
        ws.close(4001, 'Authentication timeout');
      }
    }, 10000); // 10 second auth timeout

    ws.on('message', async (rawData) => {
      try {
        const data = JSON.parse(rawData.toString());
        await handleMessage(ws, data);
      } catch (err) {
        console.error('[WS] Message parse error:', err);
        ws.send(JSON.stringify({ type: 'ERROR', error: 'Invalid message format' }));
      }
    });

    ws.on('close', () => {
      clearTimeout(authTimeout);
      if (ws.userId) {
        leaveAllRooms(ws.userId, ws);
        console.log(`[WS] User ${ws.userId} disconnected`);
      }
    });

    ws.on('error', (err) => {
      console.error('[WS] Socket error:', err);
    });
  });

  console.log('[WS] WebSocket server configured');
}

/**
 * Handle incoming WebSocket messages.
 */
async function handleMessage(ws: AuthenticatedSocket, data: any): Promise<void> {
  switch (data.type) {
    case 'AUTH':
      await handleAuth(ws, data.token);
      break;

    case 'JOIN_CONVERSATION':
      await handleJoinConversation(ws, data.conversationId);
      break;

    case 'SEND_MESSAGE':
      await handleSendMessage(ws, data);
      break;

    case 'TYPING_START':
    case 'TYPING_STOP':
      handleTypingIndicator(ws, data);
      break;

    case 'CREATE_QUOTE':
      await handleCreateQuote(ws, data);
      break;

    default:
      ws.send(JSON.stringify({ type: 'ERROR', error: `Unknown message type: ${data.type}` }));
  }
}

/**
 * Handle AUTH message — verify JWT and authenticate the socket.
 */
async function handleAuth(ws: AuthenticatedSocket, token: string): Promise<void> {
  const result = await authenticateWebSocket(token);

  if (!result) {
    ws.send(JSON.stringify({ type: 'AUTH_ERROR', error: 'Invalid or expired token' }));
    ws.close(4003, 'Authentication failed');
    return;
  }

  ws.userId = result.userId;
  ws.isAuthenticated = true;

  ws.send(JSON.stringify({
    type: 'AUTH_SUCCESS',
    userId: result.userId,
  }));

  console.log(`[WS] User ${result.userId} authenticated`);
}

/**
 * Handle JOIN_CONVERSATION — verify access and join room.
 */
async function handleJoinConversation(ws: AuthenticatedSocket, conversationId: string): Promise<void> {
  if (!ws.isAuthenticated || !ws.userId) {
    ws.send(JSON.stringify({ type: 'ERROR', error: 'Not authenticated' }));
    return;
  }

  const hasAccess = await verifyConversationAccess(ws.userId, conversationId);
  if (!hasAccess) {
    ws.send(JSON.stringify({ type: 'ERROR', error: 'Access denied to this conversation' }));
    return;
  }

  joinRoom(conversationId, ws.userId, ws);

  // Load existing messages
  const messages = await loadConversationMessages(conversationId);
  ws.send(JSON.stringify({ type: 'CONVERSATION_HISTORY', conversationId, messages }));
}

/**
 * Handle SEND_MESSAGE — sanitize, persist, and broadcast.
 */
async function handleSendMessage(ws: AuthenticatedSocket, data: any): Promise<void> {
  if (!ws.isAuthenticated || !ws.userId) {
    ws.send(JSON.stringify({ type: 'ERROR', error: 'Not authenticated' }));
    return;
  }

  const { conversationId, content, messageType = 'TEXT' } = data;

  if (!conversationId || !content) {
    ws.send(JSON.stringify({ type: 'ERROR', error: 'Missing conversationId or content' }));
    return;
  }

  // Verify conversation access
  const hasAccess = await verifyConversationAccess(ws.userId, conversationId);
  if (!hasAccess) {
    ws.send(JSON.stringify({ type: 'ERROR', error: 'Access denied' }));
    return;
  }

  // Sanitize text content
  let finalContent = content;
  let isFlagged = false;
  let flagReason: string | null = null;

  if (messageType === 'TEXT') {
    const sanitized = sanitizeText(content);
    finalContent = sanitized.sanitizedContent;
    isFlagged = sanitized.isFlagged;
    flagReason = sanitized.flagReason;
  }

  // Persist message
  const message = await persistMessage({
    conversationId,
    senderId: ws.userId,
    content: finalContent,
    messageType,
    isFlagged,
    flagReason,
  });

  if (!message) {
    ws.send(JSON.stringify({ type: 'ERROR', error: 'Failed to save message' }));
    return;
  }

  // If flagged, notify the sender
  if (isFlagged) {
    ws.send(JSON.stringify({
      type: 'MESSAGE_FLAGGED',
      error: 'External contact details and off-platform payment info are hidden for safety.',
    }));
  }

  // Broadcast to all room members
  broadcastToAll(conversationId, {
    type: 'NEW_MESSAGE',
    message,
  });

  // If it's an image message, run async OCR scan
  if (messageType === 'IMAGE' && content) {
    scanImageForContactInfo(content).then(async (scanResult) => {
      if (scanResult.containsContactInfo && message) {
        // Update the message as flagged
        await persistMessage({
          conversationId,
          senderId: 'SYSTEM',
          content: 'An image in this conversation was flagged for containing contact information.',
          messageType: 'TEXT',
          isFlagged: true,
          flagReason: 'CONTACT_INFO_IN_IMAGE',
        });
      }
    }).catch(err => {
      console.error('[WS] Async image scan error:', err);
    });
  }
}

/**
 * Handle typing indicators.
 */
function handleTypingIndicator(ws: AuthenticatedSocket, data: any): void {
  if (!ws.isAuthenticated || !ws.userId) return;

  const { conversationId } = data;
  if (!conversationId) return;

  broadcastToRoom(conversationId, ws.userId, {
    type: 'TYPING_INDICATOR',
    conversationId,
    userId: ws.userId,
    isTyping: data.type === 'TYPING_START',
  });
}

/**
 * Handle CREATE_QUOTE — verified vendors only.
 */
async function handleCreateQuote(ws: AuthenticatedSocket, data: any): Promise<void> {
  if (!ws.isAuthenticated || !ws.userId) {
    ws.send(JSON.stringify({ type: 'ERROR', error: 'Not authenticated' }));
    return;
  }

  // Only verified vendors can create quotes
  const verified = await isVerifiedVendor(ws.userId);
  if (!verified) {
    ws.send(JSON.stringify({
      type: 'ERROR',
      error: 'Only verified makers can issue quotes',
    }));
    return;
  }

  const { conversationId, quoteData } = data;
  if (!conversationId || !quoteData) {
    ws.send(JSON.stringify({ type: 'ERROR', error: 'Missing quote data' }));
    return;
  }

  const message = await createQuoteMessage(conversationId, ws.userId, quoteData);
  if (!message) {
    ws.send(JSON.stringify({ type: 'ERROR', error: 'Failed to create quote' }));
    return;
  }

  // Broadcast quote to all room members
  broadcastToAll(conversationId, {
    type: 'NEW_MESSAGE',
    message,
  });
}
