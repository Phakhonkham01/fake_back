/**
 * Mock merchant callback server.
 *
 * Receives payment webhooks from the LaoBank Simulator, verifies the HMAC
 * signature, logs the payload and answers according to WEBHOOK_MODE - which
 * lets you exercise the bank's retry logic against real failure modes.
 */
import crypto from 'node:crypto';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const PORT = Number(process.env.PORT ?? 4100);
const SECRET = process.env.MERCHANT_WEBHOOK_SECRET ?? '';
const TOLERANCE = Number(process.env.SIGNATURE_TOLERANCE_SECONDS ?? 300);
const MODE = (process.env.WEBHOOK_MODE ?? 'ok').toLowerCase() as 'ok' | 'fail' | 'timeout' | 'flaky';
const FLAKY_FAILURES = Number(process.env.FLAKY_FAILURES ?? 2);

interface RawRequest extends Request {
  rawBody?: string;
}

interface WebhookPayload {
  event?: string;
  payment_reference?: string;
  order_id?: string | null;
  amount?: number;
  currency?: string;
  status?: string;
  transaction_reference?: string | null;
  merchant_code?: string;
  paid_at?: string | null;
}

interface ReceivedWebhook {
  receivedAt: string;
  signatureValid: boolean;
  signatureError: string | null;
  responded: number | 'timeout';
  payload: WebhookPayload;
}

const app = express();

// The raw body is needed byte-for-byte: the signature covers the exact bytes
// the bank sent, so re-serialising the parsed JSON would break verification.
app.use(
  express.json({
    verify: (req, _res, buf) => {
      (req as RawRequest).rawBody = buf.toString('utf8');
    },
  }),
);

const received: ReceivedWebhook[] = [];
const attemptsByReference = new Map<string, number>();

function timingSafeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/** Recomputes HMAC-SHA256 over `${timestamp}.${rawBody}` and compares. */
function verifySignature(req: RawRequest): { valid: boolean; error: string | null } {
  if (!SECRET) {
    return { valid: false, error: 'MERCHANT_WEBHOOK_SECRET is not configured on this server' };
  }

  const signature = req.header('x-bank-signature');
  const timestamp = req.header('x-bank-timestamp');

  if (!signature) return { valid: false, error: 'missing X-Bank-Signature header' };
  if (!timestamp) return { valid: false, error: 'missing X-Bank-Timestamp header' };

  const age = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
  if (!Number.isFinite(age)) return { valid: false, error: 'X-Bank-Timestamp is not a unix timestamp' };
  if (age > TOLERANCE) return { valid: false, error: `timestamp is ${age}s old (tolerance ${TOLERANCE}s)` };

  const expected = crypto
    .createHmac('sha256', SECRET)
    .update(`${timestamp}.${req.rawBody ?? ''}`)
    .digest('hex');

  return timingSafeEqual(expected, signature)
    ? { valid: true, error: null }
    : { valid: false, error: 'signature mismatch' };
}

function decide(reference: string): number | 'timeout' {
  if (MODE === 'fail') return 500;
  if (MODE === 'timeout') return 'timeout';

  if (MODE === 'flaky') {
    const seen = attemptsByReference.get(reference) ?? 0;
    attemptsByReference.set(reference, seen + 1);
    return seen < FLAKY_FAILURES ? 500 : 200;
  }

  return 200;
}

app.post('/api/webhook/payment', (req: Request, res: Response) => {
  const { valid, error } = verifySignature(req as RawRequest);
  const payload = (req.body ?? {}) as WebhookPayload;
  const reference = payload.payment_reference ?? 'unknown';

  console.log('\n=== webhook received ===');
  console.log(`event      : ${payload.event}`);
  console.log(`reference  : ${reference}`);
  console.log(`order_id   : ${payload.order_id ?? '-'}`);
  console.log(`amount     : ${payload.currency ?? 'LAK'} ${payload.amount ?? '-'}`);
  console.log(`txn ref    : ${payload.transaction_reference ?? '-'}`);
  console.log(`signature  : ${valid ? 'VALID' : `INVALID (${error})`}`);

  if (!valid) {
    received.push({
      receivedAt: new Date().toISOString(),
      signatureValid: false,
      signatureError: error,
      responded: 401,
      payload,
    });
    console.log('responded  : 401 (rejected)');
    res.status(401).json({ ok: false, error: error ?? 'invalid signature' });
    return;
  }

  const decision = decide(reference);

  received.push({
    receivedAt: new Date().toISOString(),
    signatureValid: true,
    signatureError: null,
    responded: decision,
    payload,
  });

  if (decision === 'timeout') {
    console.log('responded  : never (simulating timeout)');
    return; // Deliberately no response: the bank must time out and retry.
  }

  console.log(`responded  : ${decision}`);

  if (decision >= 500) {
    res.status(decision).json({ ok: false, error: `simulated failure (mode=${MODE})` });
    return;
  }

  res.status(200).json({ ok: true, received: reference });
});

/** Inspection endpoints, handy while testing. */
app.get('/api/webhooks', (_req, res) => {
  res.json({ mode: MODE, count: received.length, webhooks: received.slice().reverse() });
});

app.post('/api/webhooks/reset', (_req, res) => {
  received.length = 0;
  attemptsByReference.clear();
  res.json({ ok: true });
});

app.get('/', (_req, res) => {
  res.json({
    service: 'mock merchant callback server',
    mode: MODE,
    endpoints: {
      webhook: 'POST /api/webhook/payment',
      inspect: 'GET /api/webhooks',
      reset: 'POST /api/webhooks/reset',
    },
  });
});

app.listen(PORT, () => {
  console.log(`Mock merchant callback server on http://localhost:${PORT}`);
  console.log(`  webhook endpoint : POST http://localhost:${PORT}/api/webhook/payment`);
  console.log(`  mode             : ${MODE}${MODE === 'flaky' ? ` (fail first ${FLAKY_FAILURES} attempts)` : ''}`);
  console.log(`  signature secret : ${SECRET ? 'configured' : 'MISSING - set MERCHANT_WEBHOOK_SECRET in .env'}`);
});
