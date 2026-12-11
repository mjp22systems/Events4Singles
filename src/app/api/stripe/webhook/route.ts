import { NextRequest, NextResponse } from "next/server";
import { getAdvertisingProduct } from "@/lib/advertising-products";
import { ensureAdvertiserBillingTables, updateAccountBillingState } from "@/lib/stripe-billing";
import { getD1 } from "@/lib/db";

type StripeEvent = {
  id: string;
  type: string;
  data: { object: Record<string, unknown> };
};

export const dynamic = "force-dynamic";
const MAX_WEBHOOK_BODY_BYTES = 1024 * 1024;

async function readBoundedBody(req: NextRequest): Promise<{ kind: "too-large" } | { kind: "invalid" } | { kind: "body"; value: string }> {
  const contentLength = Number(req.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_WEBHOOK_BODY_BYTES) return { kind: "too-large" };

  const reader = req.body?.getReader();
  if (!reader) return { kind: "invalid" };
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > MAX_WEBHOOK_BODY_BYTES) {
      await reader.cancel();
      return { kind: "too-large" };
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { kind: "body", value: new TextDecoder().decode(bytes) };
}

function bytesToHex(bytes: ArrayBuffer | Uint8Array) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return [...view].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function verifyStripeSignature(rawBody: string, signature: string | null) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secret) throw new Error("Webhook secret is unavailable.");
  if (!signature) throw new Error("Missing Stripe signature.");

  const parts = signature.split(",").map((part) => part.trim().split("=", 2));
  const timestampText = parts.find(([key]) => key === "t")?.[1];
  const timestamp = timestampText ? Number(timestampText) : Number.NaN;
  const signatures = parts
    .filter(([key, value]) => key === "v1" && typeof value === "string" && /^[a-f0-9]{64}$/i.test(value))
    .map(([, value]) => value!.toLowerCase());
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(timestamp) || Math.abs(now - timestamp) > 300 || signatures.length === 0) {
    throw new Error("Invalid Stripe signature.");
  }

  const signedPayload = `${timestamp}.${rawBody}`;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(signedPayload));
  const expected = bytesToHex(digest);
  if (!signatures.some((candidate) => safeEqual(expected, candidate))) {
    throw new Error("Invalid Stripe signature.");
  }
}

function textField(object: Record<string, unknown>, key: string) {
  const value = object[key];
  return typeof value === "string" ? value : null;
}

function metadataField(object: Record<string, unknown>, key: string) {
  const metadata = object.metadata;
  if (!metadata || typeof metadata !== "object") return null;
  const value = (metadata as Record<string, unknown>)[key];
  return typeof value === "string" ? value : null;
}

async function ensureStripeWebhookEventsTable(db: D1Database) {
  await ensureAdvertiserBillingTables(db);
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS stripe_webhook_events (
        id TEXT PRIMARY KEY,
        event_type TEXT NOT NULL,
        processed_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();
}

async function hasRecordedWebhookEvent(db: D1Database, eventId: string) {
  await ensureStripeWebhookEventsTable(db);
  const row = await db
    .prepare("SELECT id FROM stripe_webhook_events WHERE id = ? LIMIT 1")
    .bind(eventId)
    .first<{ id: string }>();
  return Boolean(row);
}

async function recordWebhookEvent(db: D1Database, event: StripeEvent) {
  const result = await db
    .prepare("INSERT OR IGNORE INTO stripe_webhook_events (id, event_type) VALUES (?, ?)")
    .bind(event.id, event.type)
    .run();
  return result.meta.changes !== 0;
}

async function handleCheckoutCompleted(object: Record<string, unknown>) {
  const accountId = metadataField(object, "account_id") ?? textField(object, "client_reference_id");
  const productId = metadataField(object, "product_id");
  const product = getAdvertisingProduct(productId);
  if (!accountId || !product) return;

  const customer = textField(object, "customer");
  const subscription = textField(object, "subscription");
  const paymentStatus = textField(object, "payment_status");
  const checkoutStatus = textField(object, "status");
  const activeStatus = product.checkoutMode === "payment"
    ? (paymentStatus === "paid" ? "paid" : paymentStatus ?? "pending")
    : (checkoutStatus === "complete" ? "active" : checkoutStatus ?? "pending");

  await updateAccountBillingState(accountId, {
    plan: product.id,
    stripe_customer_id: customer,
    stripe_sub_id: subscription,
    sub_status: activeStatus,
  });
}

async function handleSubscriptionChanged(object: Record<string, unknown>) {
  const accountId = metadataField(object, "account_id");
  const productId = metadataField(object, "product_id");
  if (!accountId) return;

  const subscriptionId = textField(object, "id");
  const status = textField(object, "status") ?? "unknown";
  const currentPeriodEnd = typeof object.current_period_end === "number"
    ? new Date(object.current_period_end * 1000).toISOString()
    : null;

  await updateAccountBillingState(accountId, {
    ...(productId ? { plan: productId } : {}),
    stripe_sub_id: subscriptionId,
    sub_status: status,
    sub_expires_at: currentPeriodEnd,
  });
}

export async function POST(req: NextRequest) {
  const body = await readBoundedBody(req);
  if (body.kind === "too-large") return NextResponse.json({ error: "Webhook payload too large" }, { status: 413 });
  if (body.kind !== "body") return NextResponse.json({ error: "Invalid webhook payload" }, { status: 400 });
  const rawBody = body.value;
  if (!process.env.STRIPE_WEBHOOK_SECRET?.trim()) {
    return NextResponse.json({ error: "Webhook is temporarily unavailable" }, { status: 500 });
  }

  let event: StripeEvent;
  try {
    await verifyStripeSignature(rawBody, req.headers.get("stripe-signature"));
    const parsed = JSON.parse(rawBody) as Partial<StripeEvent>;
    if (
      typeof parsed.id !== "string" ||
      typeof parsed.type !== "string" ||
      !parsed.data ||
      typeof parsed.data !== "object" ||
      !parsed.data.object ||
      typeof parsed.data.object !== "object"
    ) {
      return NextResponse.json({ error: "Invalid webhook event" }, { status: 400 });
    }
    event = parsed as StripeEvent;
  } catch {
    return NextResponse.json({ error: "Invalid webhook signature or payload" }, { status: 400 });
  }

  try {
    const db = await getD1();
    if (await hasRecordedWebhookEvent(db, event.id)) {
      return NextResponse.json({ ok: true, duplicate: true });
    }

    if (event.type === "checkout.session.completed") await handleCheckoutCompleted(event.data.object);
    if (event.type === "customer.subscription.updated") await handleSubscriptionChanged(event.data.object);
    if (event.type === "customer.subscription.deleted") await handleSubscriptionChanged(event.data.object);

    // Record only after the state update succeeds so Stripe retries failed work.
    await recordWebhookEvent(db, event);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
