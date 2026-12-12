import { createVerify } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { recordKickWebhookEvent } from "@/lib/server/kick-monitor-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TARGET_CHANNEL = "whiteboymaj";
const KICK_PUBLIC_KEY_URL = "https://api.kick.com/public/v1/public-key";
const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;
const MAX_BODY_BYTES = 128 * 1024;

let cachedPublicKey: { pem: string; expiresAt: number } | null = null;

async function getKickPublicKey() {
  if (cachedPublicKey && cachedPublicKey.expiresAt > Date.now()) return cachedPublicKey.pem;

  const response = await fetch(KICK_PUBLIC_KEY_URL, { cache: "no-store" });
  if (!response.ok) throw new Error("Could not retrieve Kick's webhook verification key.");

  const payload = await response.json() as { data?: { public_key?: string } };
  const pem = payload.data?.public_key;
  if (typeof pem !== "string" || !pem.includes("BEGIN PUBLIC KEY")) {
    throw new Error("Kick returned an invalid webhook verification key.");
  }

  // Cache briefly, but always allow Kick key rotation to take effect.
  cachedPublicKey = { pem, expiresAt: Date.now() + 10 * 60 * 1000 };
  return pem;
}

async function isValidKickSignature(messageId: string, timestamp: string, rawBody: string, signature: string) {
  const publicKey = await getKickPublicKey();
  const verifier = createVerify("RSA-SHA256");
  verifier.update(`${messageId}.${timestamp}.${rawBody}`, "utf8");
  verifier.end();
  return verifier.verify(publicKey, signature, "base64");
}

export async function POST(request: NextRequest) {
  const messageId = request.headers.get("Kick-Event-Message-Id");
  const timestamp = request.headers.get("Kick-Event-Message-Timestamp");
  const signature = request.headers.get("Kick-Event-Signature");
  const eventType = request.headers.get("Kick-Event-Type");
  const eventVersion = request.headers.get("Kick-Event-Version");

  if (!messageId || !timestamp || !signature || !eventType || eventVersion !== "1") {
    return NextResponse.json({ error: "Missing or invalid Kick webhook headers." }, { status: 400 });
  }

  const timestampMs = Date.parse(timestamp);
  if (!Number.isFinite(timestampMs) || Math.abs(Date.now() - timestampMs) > MAX_CLOCK_SKEW_MS) {
    return NextResponse.json({ error: "Kick webhook timestamp is outside the allowed window." }, { status: 401 });
  }

  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Webhook payload is too large." }, { status: 413 });
  }

  let validSignature = false;
  try {
    validSignature = await isValidKickSignature(messageId, timestamp, rawBody, signature);
  } catch {
    return NextResponse.json({ error: "Could not verify Kick webhook signature." }, { status: 503 });
  }
  if (!validSignature) {
    return NextResponse.json({ error: "Invalid Kick webhook signature." }, { status: 401 });
  }

  // We only subscribe to and persist livestream status events for this one channel.
  if (eventType !== "livestream.status.updated") {
    return NextResponse.json({ received: true, ignored: true });
  }

  let payload: {
    broadcaster?: { user_id?: number; channel_slug?: string };
    is_live?: boolean;
    title?: string;
    started_at?: string | null;
    ended_at?: string | null;
  };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const channelSlug = payload.broadcaster?.channel_slug?.trim().toLowerCase();
  const broadcasterUserId = payload.broadcaster?.user_id;
  if (channelSlug !== TARGET_CHANNEL || typeof broadcasterUserId !== "number" || typeof payload.is_live !== "boolean") {
    return NextResponse.json({ received: true, ignored: true });
  }

  try {
    await recordKickWebhookEvent({
      messageId,
      eventType,
      eventAt: new Date(timestampMs).toISOString(),
      channelSlug,
      broadcasterUserId,
      isLive: payload.is_live,
      title: typeof payload.title === "string" ? payload.title : null,
      startedAt: payload.started_at ?? null,
      endedAt: payload.ended_at ?? null,
    });
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Kick webhook persistence failed:", error);
    return NextResponse.json({ error: "Could not persist webhook event." }, { status: 503 });
  }
}
