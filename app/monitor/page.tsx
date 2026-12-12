"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ArrowLeft,
  ExternalLink,
  Radio,
  RefreshCw,
  ShieldCheck,
  Youtube,
} from "lucide-react";

type MonitorState = "checking" | "live" | "offline" | "unavailable";
type StoredMonitor = {
  is_live?: boolean;
  last_checked_at?: string | null;
  last_source?: "webhook" | "poll";
  stream_title?: string | null;
  started_at?: string | null;
};

const CHANNEL = "whiteboymaj";
const STORED_STATUS_URL = `/api/kick/monitor-state?channel=${CHANNEL}`;
const FALLBACK_STATUS_URL = `/api/streams/status?platform=kick&channel=${CHANNEL}`;
const REFRESH_INTERVAL_MS = 30_000;

export default function KickMonitorPage() {
  const [status, setStatus] = useState<MonitorState>("checking");
  const [lastChecked, setLastChecked] = useState<Date | null>(null);
  const [lastSource, setLastSource] = useState<string>("Waiting for backend setup");
  const [streamTitle, setStreamTitle] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);

  const checkStatus = useCallback(async () => {
    setRefreshing(true);
    try {
      const storedResponse = await fetch(STORED_STATUS_URL, { cache: "no-store" });
      if (storedResponse.ok) {
        const storedPayload = await storedResponse.json() as { monitor?: StoredMonitor | null };
        const monitor = storedPayload.monitor;
        if (monitor && typeof monitor.is_live === "boolean") {
          setStatus(monitor.is_live ? "live" : "offline");
          setLastChecked(monitor.last_checked_at ? new Date(monitor.last_checked_at) : new Date());
          setLastSource(monitor.last_source === "webhook" ? "Kick webhook" : "Scheduled fallback");
          setStreamTitle(monitor.stream_title ?? null);
          setStorageNotice(null);
          setError(null);
          return;
        }
      } else {
        setStorageNotice("Persistent storage is not configured yet. Showing a direct Kick API check until the monitoring database is connected.");
      }

      const response = await fetch(FALLBACK_STATUS_URL, { cache: "no-store" });
      const payload = await response.json() as { isLive?: unknown; error?: string };
      if (!response.ok || typeof payload.isLive !== "boolean") {
        throw new Error(payload.error || "Kick status could not be verified.");
      }

      setStatus(payload.isLive ? "live" : "offline");
      setLastChecked(new Date());
      setLastSource("Direct Kick API check");
      setStreamTitle(null);
      setError(null);
    } catch (cause) {
      setStatus("unavailable");
      setError(cause instanceof Error ? cause.message : "Kick status could not be verified.");
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void checkStatus();
    const interval = window.setInterval(() => void checkStatus(), REFRESH_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [checkStatus]);

  const statusLabel = {
    checking: "Checking Kick",
    live: "LIVE NOW",
    offline: "OFFLINE",
    unavailable: "STATUS UNAVAILABLE",
  }[status];

  const statusStyle = {
    checking: "border-sky-400/20 bg-sky-400/10 text-sky-300",
    live: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300",
    offline: "border-white/10 bg-white/[.04] text-muted-foreground",
    unavailable: "border-amber-400/25 bg-amber-400/10 text-amber-300",
  }[status];

  return (
    <main className="app-shell min-h-dvh px-4 py-6 text-foreground sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground transition hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Back to workspace
          </Link>
          <a
            href={`https://kick.com/${CHANNEL}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[.04] px-3 py-2 text-sm transition hover:bg-white/[.08]"
          >
            Open Kick channel <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        <div className="mb-6 flex items-start gap-3">
          <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/10 p-3 text-emerald-300">
            <Activity className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[.2em] text-muted-foreground">Relay control center</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">Kick channel monitor</h1>
            <p className="mt-2 text-sm text-muted-foreground">Watching <span className="font-medium text-foreground">@{CHANNEL}</span> for live status changes.</p>
          </div>
        </div>

        <section className="rounded-3xl border border-white/10 bg-card/80 p-5 shadow-[0_20px_70px_rgba(0,0,0,.25)] backdrop-blur-xl sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${status === "live" ? "bg-emerald-400/10 text-emerald-300" : "bg-white/[.05] text-muted-foreground"}`}>
                <Radio className="h-6 w-6" />
              </div>
              <div>
                <p className="text-sm font-medium">Kick · {CHANNEL}</p>
                <p className="text-xs text-muted-foreground">{lastSource}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold tracking-wide ${statusStyle}`}>
                <span className={`h-2 w-2 rounded-full ${status === "live" ? "animate-pulse bg-emerald-300" : status === "unavailable" ? "bg-amber-300" : "bg-current opacity-60"}`} />
                {statusLabel}
              </span>
              <button
                type="button"
                onClick={() => void checkStatus()}
                disabled={refreshing}
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/10 bg-white/[.04] px-3 text-xs font-medium transition hover:bg-white/[.08] disabled:cursor-wait disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
                Refresh
              </button>
            </div>
          </div>

          {streamTitle && status === "live" && (
            <div className="mt-5 rounded-2xl border border-emerald-400/15 bg-emerald-400/[.05] p-4">
              <p className="text-xs text-emerald-200/70">Current stream title</p>
              <p className="mt-1 text-sm font-medium text-emerald-100">{streamTitle}</p>
            </div>
          )}

          <div className="mt-7 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-white/[.07] bg-black/20 p-4">
              <p className="text-xs text-muted-foreground">Browser refresh</p>
              <p className="mt-2 text-2xl font-semibold tabular-nums">30 sec</p>
              <p className="mt-1 text-xs text-muted-foreground">While this page is open</p>
            </div>
            <div className="rounded-2xl border border-white/[.07] bg-black/20 p-4">
              <p className="text-xs text-muted-foreground">Last successful check</p>
              <p className="mt-2 text-lg font-semibold tabular-nums">{lastChecked ? lastChecked.toLocaleTimeString() : "—"}</p>
              <p className="mt-1 text-xs text-muted-foreground">{lastChecked ? lastChecked.toLocaleDateString() : "Waiting for first response"}</p>
            </div>
            <div className="rounded-2xl border border-white/[.07] bg-black/20 p-4">
              <p className="text-xs text-muted-foreground">Broadcast relay</p>
              <p className="mt-2 text-lg font-semibold">Not connected</p>
              <p className="mt-1 text-xs text-muted-foreground">Monitoring only in this milestone</p>
            </div>
          </div>

          {storageNotice && (
            <div className="mt-5 rounded-2xl border border-sky-400/20 bg-sky-400/[.06] p-4 text-sm text-sky-100">
              {storageNotice}
            </div>
          )}
          {error && (
            <div role="alert" className="mt-5 rounded-2xl border border-amber-400/20 bg-amber-400/[.07] p-4 text-sm text-amber-200">
              <p className="font-semibold">Could not verify Kick status</p>
              <p className="mt-1 text-amber-100/80">{error}</p>
              <p className="mt-2 text-xs text-amber-100/70">Check the Kick API credentials and the monitoring database configuration in Vercel.</p>
            </div>
          )}
        </section>

        <section className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="rounded-3xl border border-white/10 bg-card/60 p-5">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck className="h-4 w-4 text-emerald-300" /> Safe monitoring
            </div>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Kick's signed status webhooks are verified before being saved. Only channel status metadata is stored; this component does not capture, proxy, download, or rebroadcast video.</p>
          </div>
          <div className="rounded-3xl border border-white/10 bg-card/60 p-5">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Youtube className="h-4 w-4 text-red-400" /> Next relay milestone
            </div>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">The webhook receiver and subscription setup route are ready. A creator-authorized video input is still required before any video can be sent to YouTube.</p>
          </div>
        </section>
      </div>
    </main>
  );
}
