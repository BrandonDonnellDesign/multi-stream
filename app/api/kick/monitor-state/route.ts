import { NextRequest, NextResponse } from "next/server";
import { getKickMonitorSnapshot } from "@/lib/server/kick-monitor-store";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const channel = (request.nextUrl.searchParams.get("channel") ?? "whiteboymaj").trim().toLowerCase();
  if (channel !== "whiteboymaj") {
    return NextResponse.json({ error: "Channel is not configured for this monitor." }, { status: 400 });
  }

  try {
    const monitor = await getKickMonitorSnapshot(channel);
    return NextResponse.json({ monitor }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Kick monitor state lookup failed:", error);
    return NextResponse.json(
      { error: "Persistent monitor storage is not configured or unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
