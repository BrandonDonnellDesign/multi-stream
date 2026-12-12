import { NextRequest, NextResponse } from "next/server";
import { saveKickMonitorSnapshot } from "@/lib/server/kick-monitor-store";

export const dynamic = "force-dynamic";

const CHANNEL = "whiteboymaj";
const KICK_TOKEN_URL = "https://id.kick.com/oauth/token";
const KICK_CHANNELS_URL = "https://api.kick.com/public/v1/channels";

function isAuthorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  return Boolean(secret && request.headers.get("authorization") === `Bearer ${secret}`);
}

async function getKickAppToken() {
  const clientId = process.env.KICK_CLIENT_ID ?? process.env.NEXT_PUBLIC_KICK_CLIENT_ID;
  const clientSecret = process.env.KICK_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("Kick API credentials are not configured.");

  const response = await fetch(KICK_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: clientId,
      client_secret: clientSecret,
    }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Kick token request failed (${response.status}).`);
  const payload = await response.json() as { access_token?: string };
  if (!payload.access_token) throw new Error("Kick did not return an app access token.");
  return payload.access_token;
}

async function syncStatus() {
  const token = await getKickAppToken();
  const params = new URLSearchParams({ slug: CHANNEL });
  const response = await fetch(`${KICK_CHANNELS_URL}?${params}`, {
    headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Kick channel lookup failed (${response.status}).`);

  const payload = await response.json() as {
    data?: Array<{
      broadcaster_user_id?: number;
      slug?: string;
      stream?: { is_live?: boolean; start_time?: string; thumbnail?: string };
      stream_title?: string;
    }>;
  };
  const channel = payload.data?.[0];
  if (!channel || typeof channel.broadcaster_user_id !== "number") {
    throw new Error("Kick did not return the configured channel.");
  }

  const isLive = channel.stream?.is_live === true;
  await saveKickMonitorSnapshot({
    channelSlug: CHANNEL,
    broadcasterUserId: channel.broadcaster_user_id,
    isLive,
    title: channel.stream_title ?? null,
    startedAt: isLive ? channel.stream?.start_time ?? null : null,
    endedAt: null,
    source: "poll",
  });

  return { channel: CHANNEL, isLive, checkedAt: new Date().toISOString() };
}

export async function GET(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  try {
    return NextResponse.json(await syncStatus(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Kick monitor fallback sync failed:", error);
    return NextResponse.json({ error: "Kick monitor fallback sync failed." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  return GET(request);
}
