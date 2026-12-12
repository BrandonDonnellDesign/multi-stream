-- Kick livestream monitor for the Multi-Stream project.
-- This migration stores only channel status metadata and webhook event IDs.
-- Do not store video, audio, playback URLs, or complete webhook payloads.

create table if not exists public.kick_monitors (
  channel_slug text primary key,
  broadcaster_user_id bigint not null,
  is_live boolean not null default false,
  stream_title text,
  started_at timestamptz,
  ended_at timestamptz,
  last_event_at timestamptz,
  last_checked_at timestamptz,
  last_source text not null default 'poll' check (last_source in ('webhook', 'poll')),
  updated_at timestamptz not null default now()
);

create table if not exists public.kick_stream_events (
  message_id text primary key,
  event_type text not null,
  channel_slug text not null,
  broadcaster_user_id bigint not null,
  is_live boolean not null,
  stream_title text,
  started_at timestamptz,
  ended_at timestamptz,
  event_at timestamptz not null,
  received_at timestamptz not null default now()
);

create index if not exists kick_stream_events_channel_event_at_idx
  on public.kick_stream_events (channel_slug, event_at desc);

alter table public.kick_monitors enable row level security;
alter table public.kick_stream_events enable row level security;

revoke all on public.kick_monitors from anon, authenticated;
revoke all on public.kick_stream_events from anon, authenticated;
grant all on public.kick_monitors to service_role;
grant all on public.kick_stream_events to service_role;

create or replace function public.record_kick_stream_event(
  p_message_id text,
  p_event_type text,
  p_channel_slug text,
  p_broadcaster_user_id bigint,
  p_is_live boolean,
  p_title text,
  p_started_at timestamptz,
  p_ended_at timestamptz,
  p_event_at timestamptz
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  inserted_count integer;
begin
  insert into public.kick_stream_events (
    message_id, event_type, channel_slug, broadcaster_user_id,
    is_live, stream_title, started_at, ended_at, event_at
  ) values (
    p_message_id, p_event_type, p_channel_slug, p_broadcaster_user_id,
    p_is_live, p_title, p_started_at, p_ended_at, p_event_at
  )
  on conflict (message_id) do nothing;

  get diagnostics inserted_count = row_count;
  if inserted_count = 0 then
    return false;
  end if;

  insert into public.kick_monitors (
    channel_slug, broadcaster_user_id, is_live, stream_title,
    started_at, ended_at, last_event_at, last_checked_at, last_source, updated_at
  ) values (
    p_channel_slug, p_broadcaster_user_id, p_is_live, p_title,
    p_started_at, p_ended_at, p_event_at, now(), 'webhook', now()
  )
  on conflict (channel_slug) do update set
    broadcaster_user_id = excluded.broadcaster_user_id,
    is_live = excluded.is_live,
    stream_title = excluded.stream_title,
    started_at = excluded.started_at,
    ended_at = excluded.ended_at,
    last_event_at = excluded.last_event_at,
    last_checked_at = now(),
    last_source = 'webhook',
    updated_at = now()
  where public.kick_monitors.last_event_at is null
     or excluded.last_event_at >= public.kick_monitors.last_event_at;

  return true;
end;
$$;

revoke all on function public.record_kick_stream_event(text, text, text, bigint, boolean, text, timestamptz, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.record_kick_stream_event(text, text, text, bigint, boolean, text, timestamptz, timestamptz, timestamptz) to service_role;
