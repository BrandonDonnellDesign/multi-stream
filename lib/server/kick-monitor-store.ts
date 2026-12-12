type KickMonitorSnapshot = {
  channelSlug: string;
  broadcasterUserId: number;
  isLive: boolean;
  title?: string | null;
  startedAt?: string | null;
  endedAt?: string | null;
  checkedAt?: string;
  source: "webhook" | "poll";
};

function getSupabaseConfig() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  return { url: url.replace(/\/$/, ""), key };
}

function supabaseHeaders(key: string, prefer?: string): HeadersInit {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    ...(prefer ? { Prefer: prefer } : {}),
  };
}

export function isMonitorStoreConfigured() {
  return Boolean(getSupabaseConfig());
}

export async function recordKickWebhookEvent(input: {
  messageId: string;
  eventType: string;
  eventAt: string;
  channelSlug: string;
  broadcasterUserId: number;
  isLive: boolean;
  title: string | null;
  startedAt: string | null;
  endedAt: string | null;
}) {
  const config = getSupabaseConfig();
  if (!config) throw new Error("Kick monitor database is not configured.");

  const response = await fetch(`${config.url}/rest/v1/rpc/record_kick_stream_event`, {
    method: "POST",
    headers: supabaseHeaders(config.key),
    body: JSON.stringify({
      p_message_id: input.messageId,
      p_event_type: input.eventType,
      p_channel_slug: input.channelSlug,
      p_broadcaster_user_id: input.broadcasterUserId,
      p_is_live: input.isLive,
      p_title: input.title,
      p_started_at: input.startedAt,
      p_ended_at: input.endedAt,
      p_event_at: input.eventAt,
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Could not persist Kick event (${response.status}): ${detail.slice(0, 300)}`);
  }
}

export async function saveKickMonitorSnapshot(input: KickMonitorSnapshot) {
  const config = getSupabaseConfig();
  if (!config) throw new Error("Kick monitor database is not configured.");

  const checkedAt = input.checkedAt ?? new Date().toISOString();
  const response = await fetch(
    `${config.url}/rest/v1/kick_monitors?on_conflict=channel_slug`,
    {
      method: "POST",
      headers: supabaseHeaders(config.key, "resolution=merge-duplicates,return=minimal"),
      body: JSON.stringify({
        channel_slug: input.channelSlug,
        broadcaster_user_id: input.broadcasterUserId,
        is_live: input.isLive,
        stream_title: input.title ?? null,
        started_at: input.startedAt ?? null,
        ended_at: input.endedAt ?? null,
        last_event_at: checkedAt,
        last_checked_at: checkedAt,
        last_source: input.source,
      }),
      cache: "no-store",
    },
  );

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Could not save Kick monitor state (${response.status}): ${detail.slice(0, 300)}`);
  }
}

export async function getKickMonitorSnapshot(channelSlug: string) {
  const config = getSupabaseConfig();
  if (!config) throw new Error("Kick monitor database is not configured.");

  const params = new URLSearchParams({
    select: "channel_slug,broadcaster_user_id,is_live,stream_title,started_at,ended_at,last_event_at,last_checked_at,last_source,updated_at",
    channel_slug: `eq.${channelSlug}`,
    limit: "1",
  });
  const response = await fetch(`${config.url}/rest/v1/kick_monitors?${params}`, {
    headers: supabaseHeaders(config.key),
    cache: "no-store",
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Could not read Kick monitor state (${response.status}): ${detail.slice(0, 300)}`);
  }
  const rows = await response.json() as Array<Record<string, unknown>>;
  return rows[0] ?? null;
}
