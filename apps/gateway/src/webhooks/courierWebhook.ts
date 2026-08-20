import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { supabase } from '../sockets/auth';
import { broadcastToAll } from '../sockets/rooms';
import { scheduleSettlement } from './settlementWorker';

const router = Router();

const COURIER_WEBHOOK_SECRET = process.env.COURIER_WEBHOOK_SECRET || '';

// Supported carriers
const SUPPORTED_CARRIERS = ['DELHIVERY', 'BLUEDART', 'FEDEX', 'DHL'] as const;

/**
 * Verify HMAC-SHA256 signature for courier webhooks.
 */
function verifySignature(payload: string, signature: string): boolean {
  if (!COURIER_WEBHOOK_SECRET) {
    console.warn('[Courier] COURIER_WEBHOOK_SECRET not configured');
    return false;
  }

  const expected = crypto
    .createHmac('sha256', COURIER_WEBHOOK_SECRET)
    .update(payload)
    .digest('hex');

  return crypto.timingSafeEqual(
    Buffer.from(signature),
    Buffer.from(expected)
  );
}

/**
 * POST /webhooks/courier/:carrier
 * Handle delivery status webhooks from courier partners.
 */
router.post('/:carrier', async (req: Request, res: Response) => {
  const carrier = req.params.carrier?.toUpperCase();

  // Validate carrier
  if (!carrier || !SUPPORTED_CARRIERS.includes(carrier as any)) {
    console.warn(`[Courier] Unknown carrier: ${carrier}`);
    res.status(400).json({ error: 'Unsupported carrier' });
    return;
  }

  // Verify HMAC signature
  const signature = req.headers['x-webhook-signature'] as string
    || req.headers['x-signature'] as string
    || '';

  const rawBody = JSON.stringify(req.body);

  if (!signature || !verifySignature(rawBody, signature)) {
    console.error(`[Courier] HMAC verification failed for ${carrier}`, {
      trackingId: req.body?.tracking_id,
      timestamp: new Date().toISOString(),
    });
    // Security audit log
    await logSecurityEvent('COURIER_SIGNATURE_MISMATCH', {
      carrier,
      trackingId: req.body?.tracking_id,
      ip: req.ip,
    });
    res.status(401).json({ error: 'Invalid signature' });
    return;
  }

  const { tracking_id, status, delivery_timestamp } = req.body;

  if (!tracking_id || !status) {
    res.status(400).json({ error: 'Missing required fields' });
    return;
  }

  // Process DELIVERED event
  if (status === 'DELIVERED') {
    await handleDelivered(tracking_id, carrier, delivery_timestamp);
  }

  res.status(200).json({ received: true });
});

/**
 * Handle a DELIVERED courier event.
 * Idempotent — checks tracking ID to avoid duplicate processing.
 */
async function handleDelivered(
  trackingId: string,
  carrierCode: string,
  deliveryTimestamp?: string
): Promise<void> {
  // Find the order by tracking ID
  const { data: order, error } = await supabase
    .from('escrow_orders')
    .select('*')
    .eq('tracking_id', trackingId)
    .single();

  if (error || !order) {
    console.warn(`[Courier] No order found for tracking ID: ${trackingId}`);
    return;
  }

  // Idempotency: only process if not already delivered
  if (order.status !== 'DISPATCHED' && order.status !== 'HELD_IN_ESCROW') {
    console.log(`[Courier] Order ${order.display_id} already in state: ${order.status}, skipping`);
    return;
  }

  const now = new Date();
  const autoReleaseAt = new Date(now.getTime() + 48 * 60 * 60 * 1000); // +48 hours

  // Update order to DELIVERED_PENDING_BUFFER
  const { error: updateError } = await supabase
    .from('escrow_orders')
    .update({
      status: 'DELIVERED_PENDING_BUFFER',
      delivery_timestamp: deliveryTimestamp || now.toISOString(),
      auto_release_at: autoReleaseAt.toISOString(),
      carrier_code: carrierCode,
    })
    .eq('id', order.id)
    .eq('status', order.status); // optimistic lock

  if (updateError) {
    console.error(`[Courier] Failed to update order ${order.display_id}:`, updateError);
    return;
  }

  console.log(`[Courier] Order ${order.display_id} marked as DELIVERED_PENDING_BUFFER`);

  // Schedule delayed settlement (48 hours)
  await scheduleSettlement(order.id, autoReleaseAt);

  // Broadcast escrow state change
  broadcastToAll(order.id, {
    type: 'ESCROW_STATE_CHANGED',
    orderId: order.display_id,
    status: 'DELIVERED_PENDING_BUFFER',
    autoReleaseAt: autoReleaseAt.toISOString(),
  });
}

/**
 * Log a security audit event.
 */
async function logSecurityEvent(event: string, details: object): Promise<void> {
  console.error(`[SECURITY] ${event}:`, JSON.stringify(details));
  // In production, this would write to an audit log table or external security service
}

export { router as courierWebhookRouter };
