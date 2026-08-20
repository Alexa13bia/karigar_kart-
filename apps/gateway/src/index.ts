import express from 'express';
import http from 'http';
import { WebSocketServer } from 'ws';
import cors from 'cors';
import { setupWebSocketServer } from './sockets/handler';
import { setupSettlementWorker } from './services/settlementWorker';
import { courierWebhookRouter } from './webhooks/courierWebhook';

const PORT = parseInt(process.env.GATEWAY_PORT || '4000', 10);
const WS_PORT = parseInt(process.env.GATEWAY_WS_PORT || '4001', 10);
const CORS_ORIGIN = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

// ── Express App ─────────────────────────────────────────────

const app = express();

app.use(cors({ origin: CORS_ORIGIN, credentials: true }));
app.use(express.json());

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'karigar-gateway', timestamp: new Date().toISOString() });
});

// Courier webhook (HMAC-verified)
app.use('/webhooks/courier', courierWebhookRouter);

// Settlement cancel API (called by Next.js API routes)
app.post('/api/settlement/cancel', async (req, res) => {
  try {
    const { cancelSettlement } = await import('./services/settlementWorker');
    await cancelSettlement(req.body.orderId);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Start HTTP server
app.listen(PORT, () => {
  console.log(`[Gateway] HTTP server running on port ${PORT}`);
});

// ── WebSocket Server ────────────────────────────────────────

const wsServer = http.createServer();
const wss = new WebSocketServer({ server: wsServer });

setupWebSocketServer(wss);

wsServer.listen(WS_PORT, () => {
  console.log(`[Gateway] WebSocket server running on port ${WS_PORT}`);
});

// ── Settlement Worker ───────────────────────────────────────

setupSettlementWorker().then(() => {
  console.log('[Gateway] Settlement worker initialized');
}).catch((err) => {
  console.warn('[Gateway] Settlement worker failed to start:', err.message);
  console.warn('[Gateway] Delayed settlements will not auto-process until Redis is available');
});

console.log(`[Gateway] CORS origin: ${CORS_ORIGIN}`);
