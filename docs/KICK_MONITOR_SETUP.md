# Kick monitor setup

This milestone monitors the public status of `kick.com/whiteboymaj`. It does not capture or relay media.

## Required environment variables

Set these in the Multi-Stream Vercel project (Production and Preview as appropriate):

- `SUPABASE_URL`: URL of a dedicated Supabase project for Multi-Stream.
- `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_SECRET_KEY`): server-only key. Never use a `NEXT_PUBLIC_` prefix.
- `CRON_SECRET`: long random secret used to protect maintenance endpoints.
- `KICK_CLIENT_ID`: Kick developer application client ID. Existing `NEXT_PUBLIC_KICK_CLIENT_ID` is accepted as a temporary fallback.
- `KICK_CLIENT_SECRET`: Kick developer application secret.

Do not reuse the unrelated family-location-tracking Supabase project for this application. Create a separate project and apply `supabase/migrations/202612110001_kick_monitoring.sql`.

## Configure the Kick webhook

1. In the Kick Developer application settings, enable webhooks.
2. Set the webhook URL to the public production URL ending in `/api/kick/webhook`.
3. Ensure the endpoint is reachable without Vercel SSO/Deployment Protection. Kick's webhook sender cannot complete an interactive SSO login. If the production project is protected, use an unprotected custom domain or adjust the protection policy for the webhook endpoint before subscribing.
4. After the webhook URL is saved and the database migration and Vercel environment variables are in place, call the protected subscription endpoint:

```bash
curl -X POST "https://multi-stream-plum.vercel.app/api/kick/subscribe" \
  -H "Authorization: Bearer $CRON_SECRET"
```

The route resolves the channel's broadcaster user ID through Kick's documented Channels API and subscribes the Kick app to `livestream.status.updated` for `whiteboymaj`. Kick's Events API permits app access tokens to subscribe for a supplied broadcaster user ID.

## Endpoints

- `POST /api/kick/webhook`: validates Kick's RSA-SHA256 signature, enforces a five-minute timestamp window, and persists only status metadata.
- `GET /api/kick/monitor-state?channel=whiteboymaj`: returns the stored state for the monitor UI.
- `GET /api/kick/monitor-sync`: protected fallback poll; requires `Authorization: Bearer <CRON_SECRET>`.
- `POST /api/kick/subscribe`: protected one-time webhook subscription setup; requires `Authorization: Bearer <CRON_SECRET>`.

The fallback sync endpoint is ready for a Vercel Cron schedule once the project's Vercel plan and public endpoint protection are confirmed. The browser monitor's existing status check remains available as a temporary fallback.

## Security

- The Kick public key is fetched from Kick at runtime and cached for ten minutes to allow key rotation.
- Webhook signatures are verified over the exact raw request body.
- Message timestamps older/newer than five minutes are rejected.
- Kick message IDs are stored with a primary-key constraint to prevent duplicate event history.
- Database tables have RLS enabled and no anon/authenticated grants. Only the server-side service key can access them.
- No video, audio, stream keys, or private playback URLs are stored.
