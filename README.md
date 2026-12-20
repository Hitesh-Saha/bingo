# BINGO — Real-Time 2-Player Game

A vibrant, turn-based, real-time two-player **BINGO** mobile game built with **React Native (Expo)**, **Node.js**, **Socket.IO**, **Supabase PostgreSQL**, **`@ts-rest`**, and **Zod**.

## Features
- **Random 5×5 Boards:** Each player receives an independently shuffled `1–25` grid on match start.
- **Hidden `B-I-N-G-O` Progress:** Each completed row, column, or diagonal crosses one letter in your separate `B-I-N-G-O` bar. Progress is **never** sent to your opponent during gameplay — enforced server-side.
- **Caller-Wins Tie-Break:** If one called number completes the 5th line for both players at once, the player who called that number wins.
- **Random Coin Flip:** Animated intro chooses who calls first.
- **Post-Game Reveal:** Both players' final 5×5 boards and `B-I-N-G-O` bars are revealed side-by-side on the Result screen.
- **Type-Safe Contracts:** Shared `@ts-rest/core` REST contracts and **Zod** schemas validate both REST endpoints and Socket.IO events.
- **Match History & Stats (Supabase PostgreSQL):** Stores participants, winner, match duration, total moves, and clutch simultaneous wins.

## Project Structure
```text
bingo/
├── contracts/ # @bingo/contracts — ts-rest contract, Zod schemas, Socket event types
├── server/   # @bingo/server — Express, Socket.IO, Supabase repo, pure game engine
└── mobile/   # @bingo/mobile — Expo React Native app (iOS, Android, Web)
```

## Setup

### 1. Install Dependencies
Each folder (`contracts/`, `server/`, `mobile/`) manages its own standalone `node_modules`:
```bash
npm run install:all
```
Or install individually:
```bash
npm install --prefix contracts && npm run build --prefix contracts
npm install --prefix server
npm install --prefix mobile
```

### 2. Configure Supabase PostgreSQL with Drizzle ORM (Optional for local dev)
1. Copy `server/.env.example` to `server/.env`.
2. In your Supabase Dashboard, click **Connect** → copy the **Transaction Pooler** (or **Session Pooler**) PostgreSQL URI.
3. Paste it into `server/.env` (URL-encode any special characters in your database password):
```env
PORT=4000
CORS_ORIGIN=*
DATABASE_URL=postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres
```
4. Push the Drizzle schema to Supabase:
```bash
npm run db:push --prefix server
```
> If `DATABASE_URL` is left blank, the server runs cleanly with an in-memory fallback store for instant local testing. You can also inspect data visually with `npm run db:studio --prefix server`.

### 3. Run the Server
```bash
npm run dev:server
```

### 4. Run the Mobile / Web App
```bash
# Expo dev menu (iOS Simulator / Android Emulator / Expo Go)
npm run dev:mobile

# Or launch Web (great for testing 2 players side-by-side in two tabs)
npm run dev:web
```

## Tests & Verification
```bash
# Unit tests (board generation, 12-line check, multi-line, tie-break)
npm run test:server

# End-to-end 2-player Socket.IO + REST verification (while server is running)
npm run test:e2e --prefix server

# Type-check all workspaces
npm run typecheck
```
