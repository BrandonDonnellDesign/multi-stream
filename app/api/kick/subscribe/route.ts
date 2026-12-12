import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const CHANNEL = "whiteboymaj";
const KICK_TOKEN_URL = "https://id.kick.com/oauth/token";
const KICK_API = "https://api.kick.com/public/v1";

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

export async function POST(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const token = await getKickAppToken();
    const channelParams = new URLSearchParams({ slug: CHANNEL });
    const channelResponse = await fetch(`${KICK_API}/channels?${channelParams}`, {
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!channelResponse.ok) throw new Error(`Kick channel lookup failed (${channelResponse.status}).`);

    const channelPayload = await channelResponse.json() as {
      data?: Array<{ broadcaster_user_id?: number; slug?: string }>;
    };
    const broadcasterUserId = channelPayload.data?.[0]?.broadcaster_user_id;
    if (typeof broadcasterUserId !== "number") throw new Error("Kick did not return a broadcaster user ID.");

    const subscriptionResponse = await fetch(`${KICK_API}/events/subscriptions`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        broadcaster_user_id: broadcasterUserId,
        events: [{ name: "livestream.status.updated", version: 1 }],
        method: "webhook",
      }),
      cache: "no-store",
    });
    const subscriptionPayload = await subscriptionResponse.json().catch(() => null);
    if (!subscriptionResponse.ok) {
      console.error("Kick subscription request failed:", subscriptionPayload);
      return NextResponse.json({ error: "Kick rejected the webhook subscription.", details: subscriptionPayload }, { status: 502 });
    }

    return NextResponse.json({
      channel: CHANNEL,
      broadcasterUserId,
      subscription: subscriptionPayload,
      note: "Kick must have webhooks enabled and the public webhook URL saved in the Kick Developer application settings before this subscription can deliver events.",
    });
  } catch (error) {
    console.error("Kick webhook subscription setup failed:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Subscription setup failed." }, { status: 503 });
  }
}
