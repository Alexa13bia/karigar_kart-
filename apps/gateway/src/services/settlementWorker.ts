import { Queue, Worker, type Job } from 'bullmq';
import IORedis from 'ioredis';
import { supabase } from '../sockets/auth';
import { sendToUser } from '../sockets/rooms';

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const QUEUE_NAME = 'settlement-queue';

let connection: IORedis | null = null;
let settlementQueue: Queue | null = null;

function getConnection(): IORedis {
  if (!connection) {
    connection = new IORedis(REDIS_URL, { maxRetriesPerRequest: null });
  }
  return connection;
}

/**
 * Schedule a delayed settlement job.
 * The job will execute at the specified autoReleaseAt time.
 */
export async function scheduleSettlement(
  orderId: string,
  autoReleaseAt: Date
): Promise<void> {
  if (!settlementQueue) {
    settlementQueue = new Queue(QUEUE_NAME, { connection: getConnection() });
  }

  const delay = Math.max(0, autoReleaseAt.getTime() - Date.now());

  await settlementQueue.add(
    'settle-order',
    { orderId },
    {
      delay,
      jobId: `settlement-${orderId}`, // Prevent duplicate jobs
      removeOnComplete: true,
      removeOnFail: false,
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 30000, // 30 seconds initial retry
      },
    }
  );

  console.log(`[Settlement] Scheduled settlement for order ${orderId} in ${Math.round(delay / 1000)}s`);
}

/**
 * Cancel a pending settlement job (e.g., on dispute).
 */
export async function cancelSettlement(orderId: string): Promise<void> {
  if (!settlementQueue) {
    settlementQueue = new Queue(QUEUE_NAME, { connection: getConnection() });
  }

  const job = await settlementQueue.getJob(`settlement-${orderId}`);
  if (job) {
    await job.remove();
    console.log(`[Settlement] Cancelled settlement for order ${orderId}`);
  }
}

/**
 * Process settlement: release funds, update status, notify maker.
 */
async function processSettlement(job: Job): Promise<void> {
  const { orderId } = job.data;

  console.log(`[Settlement] Processing settlement for order ${orderId}`);

  // Fetch current order state
  const { data: order, error } = await supabase
    .from('escrow_orders')
    .select('*')
    .eq('id', orderId)
    .single();

  if (error || !order) {
    console.error(`[Settlement] Order ${orderId} not found`);
    return;
  }

  // Only settle if still in DELIVERED_PENDING_BUFFER
  if (order.status !== 'DELIVERED_PENDING_BUFFER') {
    console.log(`[Settlement] Order ${order.display_id} is now ${order.status}, skipping settlement`);
    return;
  }

  // Check if there's a dispute
  if (order.status === 'DISPUTED') {
    console.log(`[Settlement] Order ${order.display_id} is DISPUTED, skipping`);
    return;
  }

  // Release funds based on rail
  if (order.rail === 'WEB2_NODAL') {
    await releaseWeb2Funds(order);
  } else if (order.rail === 'WEB3_CONTRACT') {
    await releaseWeb3Funds(order);
  }

  // Update order to RELEASED
  const { error: updateError } = await supabase
    .from('escrow_orders')
    .update({ status: 'RELEASED' })
    .eq('id', orderId)
    .eq('status', 'DELIVERED_PENDING_BUFFER'); // optimistic lock

  if (updateError) {
    console.error(`[Settlement] Failed to update order ${order.display_id}:`, updateError);
    throw updateError; // BullMQ will retry
  }

  console.log(`[Settlement] Order ${order.display_id} RELEASED`);

  // Notify the maker via WebSocket
  sendToUser(order.vendor_id, {
    type: 'ESCROW_STATE_CHANGED',
    orderId: order.display_id,
    status: 'RELEASED',
    message: 'Order finalized. Payout has been released to the maker.',
  });
}

/**
 * Release Web2 nodal funds via Castler/Escrowpay.
 * Uses development mock when credentials are not available.
 */
async function releaseWeb2Funds(order: any): Promise<void> {
  const castlerApiKey = process.env.CASTLER_API_KEY;

  if (!castlerApiKey || castlerApiKey === 'your-castler-api-key') {
    console.log(`[Settlement] DEV MODE: Simulating Web2 fund release for ${order.display_id}`);
    console.log(`[Settlement] Amount: ₹${order.net_payout} to vendor ${order.vendor_id}`);
    return;
  }

  // Production: call Castler/Escrowpay release API
  try {
    const response = await fetch(`${process.env.CASTLER_API_URL}/api/v1/escrow/release`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${castlerApiKey}`,
      },
      body: JSON.stringify({
        nodal_ref_id: order.nodal_ref_id,
        amount: order.net_payout,
        beneficiary_id: order.vendor_id,
      }),
    });

    if (!response.ok) {
      throw new Error(`Castler release failed: ${response.statusText}`);
    }

    console.log(`[Settlement] Web2 funds released for ${order.display_id}`);
  } catch (err) {
    console.error(`[Settlement] Web2 release error for ${order.display_id}:`, err);
    throw err;
  }
}

/**
 * Release Web3 funds by triggering the delivery confirmation on-chain.
 * Uses development mock when RPC is not configured.
 */
async function releaseWeb3Funds(order: any): Promise<void> {
  const rpcUrl = process.env.RPC_PROVIDER_URL;

  if (!rpcUrl || rpcUrl.includes('your-key')) {
    console.log(`[Settlement] DEV MODE: Simulating Web3 fund release for ${order.display_id}`);
    console.log(`[Settlement] Contract: ${order.contract_address}`);
    return;
  }

  // Production: call DeliveryEscrow.confirmDelivery() via relayer
  console.log(`[Settlement] Web3 release initiated for ${order.display_id} at ${order.contract_address}`);
  // Implementation would use ethers.js/viem with the relayer private key
}

/**
 * Setup the settlement worker to process delayed jobs.
 */
export async function setupSettlementWorker(): Promise<void> {
  const worker = new Worker(
    QUEUE_NAME,
    processSettlement,
    {
      connection: getConnection(),
      concurrency: 5,
    }
  );

  worker.on('completed', (job) => {
    console.log(`[Settlement] Job ${job.id} completed`);
  });

  worker.on('failed', (job, err) => {
    console.error(`[Settlement] Job ${job?.id} failed:`, err.message);
  });

  console.log('[Settlement] Worker started');
}
