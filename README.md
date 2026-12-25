# BINGO — Real-Time 2-Player Game

A vibrant, turn-based, real-time two-player **BINGO** mobile and web game built with **React Native (Expo SDK 58)**, **Node.js + Express**, **Socket.IO**, **Supabase PostgreSQL + Drizzle ORM**, **Supabase Auth**, **`@ts-rest`**, and **Zod**.

## Features

### Core Gameplay
- **Multiple Game Modes:**
  - **Friend Rooms:** Create or join with a 6-character code, QR invite/scanner, or `bingo://lobby/ABC123` deep link.
  - **Quick Play Matchmaking:** Automatically pairs two players with a server-authoritative **5-second Match-Found countdown** (with cancel & auto-requeue support).
  - **Solo vs. AI Bot:** Practice against **Rookie (Easy)**, **Tactical (Medium)**, or **Master (Hard)** bots (Hard hunts intersecting rows, columns, and diagonals).
- **Custom Pre-Game Draft Board:** Reshuffle or swap any two cells before locking in your `5×5` grid (`1–25`).
- **Hidden `B-I-N-G-O` Progress & Strike Lines:** Each completed row, column, or diagonal draws a vector strike-through across the line and crosses one letter in your `B-I-N-G-O` bar. Progress stays **strictly hidden** from your opponent — enforced server-side.
- **Shot Clock (15 / 20 / 30s):** Countdown bar per turn with auto-pick on timeout so matches stay fast.
- **Caller-Wins Tie-Break & Coin Flip:** Animated coin flip picks who calls first; simultaneous 5th-line completions award the win to the caller.
- **Disconnect Auto-Forfeit & Leave Protection:** Closing the app mid-match starts a **35-second reconnect grace timer** with a live banner for the opponent before awarding a forfeit win. Tapping Leave shows a warning modal before forfeiting.
- **Post-Game Reveal:** Both players' final `5×5` boards and `B-I-N-G-O` bars are revealed side-by-side on the Result screen.

### Social, Customization & Polish
- **Custom Avatar Picker:** Choose from 13 arcade mascots (Initials, Crown, Bolt, Dice, Rocket, Flame, Star, Gem, Planet, Arcade, Skull, Shield, Magic) plus 8 avatar colors in **Settings**.
- **Pre-Game Banter & In-Game Quick Chat:** Preset zero-moderation phrases (*"Ready?"*, *"Best of 3?"*, *"No mercy!"*, *"Slow down!"*, etc.) in the lobby and in a dedicated **EMOTES | QUICK CHAT** toggle during matches, alongside floating reaction emotes.
- **Sound Effects & Haptics:** Pop clicks, chimes, timer ticks, and win/lose fanfare via `expo-audio`, plus independent Sound and Haptics toggles in Settings.
- **Auth & Guest Mode:** Initial Login / Play as Guest choice backed by **Supabase Auth** (with auto-assigned nicknames for guests and cloud-synced name, color, mascot icon, stats, and history for signed-in players).
- **Leaderboard, Streaks & Badges:** Global leaderboard (by wins, streak, or fastest win) and 8 unlockable achievements (`First Win`, `Speed Demon`, `Double Strike`, `Clutch Winner`, `On Fire`, `Unstoppable`, `Veteran`, `Bot Slayer`).
- **Match History & Move-by-Move Replay:** Persists call order and final boards in Supabase PostgreSQL so signed-in players can replay past matches step-by-step or auto-play them with both boards revealed.
- **Type-Safe Contracts:** Shared `@ts-rest/core` REST contracts and **Zod** schemas validate REST endpoints and Socket.IO payloads.

## Project Structure
```text
bingo/
├── contracts/   # @bingo/contracts — ts-rest contract, Zod schemas, constants, Socket events
│   ├── src/
│   └── tests/   # Contract, constant, utility, and schema unit tests
├── server/      # @bingo/server — Express, Socket.IO, Drizzle ORM (Supabase), game engine
│   ├── drizzle/ # SQL migrations
│   └── src/
│       ├── config/
│       ├── controllers/
│       ├── db/
│       ├── middleware/
│       ├── repositories/
│       ├── routes/
│       ├── services/
│       ├── sockets/
│       ├── utils/
│       └── __tests__/
├── app/         # @bingo/app — Expo SDK 58 app (iOS, Android, Web) using @/* aliases
│   ├── src/
│   │   ├── app/         # Expo Router screens (home, lobby, game, result, replay, history, leaderboard, settings)
│   │   ├── components/
│   │   ├── config/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── store/
│   │   ├── theme/
│   │   └── utils/
│   └── tests/   # Store, env, haptics, and sound unit tests
└── start.sh     # Helper script to launch server + app together
```

## Setup

### 1. Install Dependencies
Each package (`contracts/`, `server/`, `app/`) manages its own standalone `node_modules`:
```bash
npm run install:all
```
Or install individually:
```bash
npm install --prefix contracts && npm run build --prefix contracts
npm install --prefix server
npm install --prefix app
```

### 2. Configure Environment Variables

#### Server (`server/.env`)
Copy `server/.env.example` to `server/.env`:
```env
PORT=4000
CORS_ORIGIN=*
DATABASE_URL=postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres
```
Push the Drizzle schema to Supabase:
```bash
npm run db:push --prefix server
```
> If `DATABASE_URL` is left blank, the server runs cleanly with an in-memory fallback store for instant local testing. You can inspect database tables visually with `npm run db:studio --prefix server`.

#### App (`app/.env`)
Copy `app/.env.example` to `app/.env`:
```env
# Leave blank for automatic local detection (web / emulator / Expo Go LAN)
EXPO_PUBLIC_SERVER_URL=

# Optional: leave blank to run in Guest Mode only
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
```
> On physical devices, any `localhost` / `127.0.0.1` server URL is automatically rewritten to Expo's LAN host (or `10.0.2.2` on Android emulator).

### 3. Run the App
```bash
# Start both server and app together
./start.sh

# Or run separately:
npm run dev:server
npm run dev:app      # Expo dev menu (iOS / Android / Expo Go)
npm run dev:web      # Launch Web (great for testing 2 players in two tabs)
```

## Tests & Verification
All unit and integration tests run with Node.js's built-in `node:test` runner (70 tests across 19 suites):
```bash
# Run all unit & integration test suites (contracts + server + app)
npm test

# Run individual packages
npm run test:contracts
npm run test:server
npm run test:app

# End-to-end 2-player Socket.IO + REST verification (while server is running)
npm run test:e2e --prefix server

# Type-check all packages
npm run typecheck
```

## Publishing `@hitesh-saha/bingo-contracts` (GitHub Packages)
`contracts/` is configured for **GitHub Packages** (`https://npm.pkg.github.com`).

### Option A — Automated via GitHub Actions (Recommended)
Push your changes and create a `contracts-v*` tag (matching `contracts/package.json` version):
```bash
git tag contracts-v1.0.0
git push origin contracts-v1.0.0
```
Or run **Actions → Publish Contracts Package → Run workflow** manually in GitHub.

### Option B — Publish Manually
1. Create a GitHub Personal Access Token (classic) with `write:packages` and `read:packages`.
2. Add to `~/.npmrc`:
   ```ini
   @hitesh-saha:registry=https://npm.pkg.github.com
   //npm.pkg.github.com/:_authToken=<YOUR_GITHUB_PAT>
   ```
3. Publish:
   ```bash
   cd contracts
   npm publish
   ```

### Consuming the Published Package
Once published, add `.npmrc` (see `.npmrc.example`) with `NODE_AUTH_TOKEN` set to a token with `read:packages` in your local machine / Render / Railway / Vercel / EAS env, and switch `server/` and `app/` dependencies from `"@bingo/contracts": "file:../contracts"` to `"@hitesh-saha/bingo-contracts": "^1.0.0"`.

