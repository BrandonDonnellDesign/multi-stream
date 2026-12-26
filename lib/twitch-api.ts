/**
 * Client-side Twitch status helper.
 *
 * OAuth credentials stay in the server API route; this module never reads or
 * bundles a Twitch client secret into browser code.
 */
export async function checkStreamStatus(channelName: string): Promise<boolean> {
  const channel = channelName.trim();
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(channel)) return false;

  try {
    const params = new URLSearchParams({ platform: "twitch", channel });
    const response = await fetch(`/api/streams/status?${params.toString()}`, {
      cache: "no-store",
    });
    if (!response.ok) return false;

    const data = await response.json() as { isLive?: boolean };
    return data.isLive === true;
  } catch {
    return false;
  }
}
