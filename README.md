# Multi-Stream

A browser-based live-stream viewing workspace for **Twitch, Kick, and YouTube**. Add channels or video IDs, arrange the players, choose which chats to show, and share a URL that recreates the visible stream layout.

## Features

- Embed Twitch, Kick, and YouTube streams in one responsive workspace.
- Add, remove, hide, refresh, and reorder streams.
- Change the maximum number of player columns.
- Open a chat panel for Twitch or Kick streams; YouTube chat is not integrated in the current chat panel.
- Check live status for visible streams in a batched request every two minutes.
- Share the current visible stream configuration through a URL.
- Save the local stream list in browser `localStorage`.

## Requirements

- Node.js **24.0.2 or newer** (as specified in `package.json`).
- npm.
- Developer credentials for live-status checks:
  - Twitch client ID and client secret.
  - Kick client ID and client secret.
  - YouTube Data API key.

The embedded players are supplied by their respective platforms. Browser and platform restrictions, channel settings, and embed policies can affect playback.

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` in the repository root, then fill in the values:

   ```dotenv
   TWITCH_CLIENT_ID=your_twitch_client_id
   TWITCH_CLIENT_SECRET=your_twitch_client_secret
   NEXT_PUBLIC_KICK_CLIENT_ID=your_kick_client_id
   KICK_CLIENT_SECRET=your_kick_client_secret
   YOUTUBE_API_KEY=your_youtube_data_api_key
   KICK_HLS_PROXY_SECRET=your_random_server_secret
   ```

   The status route also accepts `NEXT_PUBLIC_TWITCH_CLIENT_ID` as a client-ID fallback. YouTube API keys and all client secrets stay server-side; never use a `NEXT_PUBLIC_` prefix for a secret.

3. Start the development server:

   ```bash
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000).

Live-status checks return an unavailable state when the corresponding credentials are missing or a platform API cannot be reached. Embedded playback may still work independently.

## Commands

```bash
npm run dev       # Start the development server
npm run build     # Create a production build
npm run start     # Serve the production build
npm run lint      # Run ESLint
npm test          # Run the Vitest suite
npm run typecheck # Run TypeScript without emitting files
```

## How it works

- `components/stream/platform-player.tsx` embeds the official Twitch, Kick, and YouTube players.
- `app/api/streams/status` checks platform live status using the platform APIs. The client batches visible streams and refreshes status every 120 seconds, preserving the last known result during transient failures.
- `hooks/use-streams.ts` manages the stream list and persists it in the current browser's local storage.
- `lib/stream-utils.ts` encodes visible streams into a shareable URL and restores streams from that URL.
- The chat panel uses Twitch's embedded chat and the app's Kick chat components.

The app embeds streams directly; it does not relay, record, or transcode video.

## Project structure

```text
multi-stream/
├── app/                 # Next.js routes and API endpoints
├── components/          # Stream players, chat, sidebar, and dialogs
├── hooks/               # Stream state and live-status polling
├── lib/                 # Platform and URL helpers
├── types/               # Shared TypeScript types
├── public/              # Static assets
├── package.json
└── README.md
```

## Security and deployment notes

- Keep Twitch and Kick client secrets on the server.
- Set a separate random `KICK_HLS_PROXY_SECRET` for signing encrypted Kick playback proxy tokens; do not reuse or expose the OAuth client secret.
- Restrict API credentials to the APIs and environments that need them.
- Stream configurations are stored in browser local storage unless shared through the URL. A shared URL contains the visible platform/channel identifiers; only share it with people who should see that lineup.
- Third-party embeds and chats load content from the streaming platforms and are subject to their privacy, availability, and content policies.
