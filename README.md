# Voice Chess

A voice-controlled chess app. Click, tap, or speak your move — Stockfish plays the other side. Completed games are saved to Netlify DB and browsable from a monthly calendar.

## Stack

- **Vite** — dev server and build
- **React** — mounts the DOM scaffold
- **chess.js** — move generation, legality, game-state checks
- **stockfish** — engine worker (npm, pure-JS v11, bundled via Vite)
- **Web Speech API** — voice recognition (browser-native)
- **Netlify Functions** + **Netlify DB** (Neon Postgres) — persists games, analysis, per-move times

## Getting started (frontend only)

```bash
npm install
npm run dev
```

The game works, but persistence and history won't — `/api/games` has no backend to answer.

## Getting started (with Netlify DB)

1. Install the Netlify CLI (already a dev dep): `npx netlify login`
2. Link the site: `npx netlify link` (or `init` for a new site)
3. Provision the database: `npx netlify db init`
   This adds `NETLIFY_DATABASE_URL` to your site's environment automatically.
4. Run everything together:

   ```bash
   npm start          # runs `netlify dev`
   ```

   This spawns Vite and the Functions runtime, injects env vars, and proxies `/api/*` to the functions.

The schema (`games` table) is created on first request — no migrations to run.

## Build & deploy

```bash
npm run build
```

Netlify picks up `netlify.toml`, builds the frontend to `dist/`, and deploys `netlify/functions/games.js` as a serverless function routed at `/api/games`.

## Data model

One row per finished game. `moves` is a JSONB array of:

```jsonc
{
  "san": "e4",
  "color": "w",
  "from": "e2",
  "to": "e4",
  "promotion": null,
  "timeMs": 2400,   // thinking time (per side, per move)
  "cpLoss": 12,     // populated after Game Review runs
  "score": 4.7      // 0–5, decimal; same
}
```

## How to play

- Click or drag a piece to move it.
- Click **🎤 Voice** and say the squares, e.g. `e2 e4`.
- For promotion, add the piece: `e7 e8 queen` (or pick from the modal).
- Supported voice languages: English, Spanish, French, German, Italian, Portuguese (BR).
- After a game, click **Review Game** to get per-move scores. Stockfish re-analyzes every position and stores the results on the saved game.
- Click **History** to browse past games by month. Days with games get a dot; tap one to see the games played that day ordered by start time.

## Notes

- Speech recognition requires a Chromium-based browser (Chrome, Edge). Firefox and Safari are not fully supported.
- Stockfish is bundled as a Web Worker via Vite. If worker instantiation fails for any reason, the app falls back to a capture-preferring random mover.
- The `/api/games` endpoint has no auth — fine for a personal/demo site, not for anything public-facing.
