# AGENT_HANDOFF.md — RepairRelay

## Project purpose
RepairRelay is an AI-powered voice/text receptionist for appliance repair businesses. Customers describe an appliance problem, the system collects details, verifies service coverage, checks real availability, and books a persisted appointment. An admin dashboard lists bookings.

## Architecture
Monorepo-style repo with two folders:
- `client/` — Vite + React + TypeScript + Tailwind CSS (customer UI + admin dashboard) — NOT YET BUILT
- `server/` — Express + TypeScript + Prisma + SQLite (persistent DB) — COMPLETE

Prisma schema lives in `server/prisma/schema.prisma`; the SQLite database file is `server/dev.db` (gitignored).

## Current stack
- Node 22, npm
- Server: express, cors, dotenv, zod, prisma, @prisma/client, tsx, typescript
- AI: `server/src/lib/llm.ts` adapter; optional OpenAI-compatible key, deterministic fallback otherwise
- Conversation engine: `server/src/lib/conversation.ts` (deterministic, structured state, one question at a time)
- Booking logic: `server/src/lib/booking.ts` (availability, coverage, conflict prevention, create)
- Voice: browser Web Speech API (optional enhancement, P2)

## Environment requirements
- Node.js 18+
- No external database required (SQLite file)
- Optional: OpenAI-compatible API key for LLM mode; app works in demo mode without it

## Setup and run commands
```
# install deps
cd server && npm install   # (done)
# client: cd client && npm install  (not yet created)

# server (.env from example)
cp server/.env.example server/.env
cd server && npx prisma migrate dev --name init
cd server && npx tsx prisma/seed.ts
cd server && npx tsx src/index.ts        # server on PORT 4000

# health check
curl http://localhost:4000/api/health
```

## Database setup / migrations
- `cd server && npx prisma migrate dev --name init` creates `dev.db` and applies `prisma/migrations/.../migration.sql`.
- Seed data: `cd server && npx tsx prisma/seed.ts` → 5 services, 4 service areas, 5 deterministic seed appointments (re-runnable via upsert by reference).

## Environment variables required
See `server/.env.example`:
- PORT (default 4000)
- DATABASE_URL (default file:./dev.db)
- OPENAI_API_KEY / OPENAI_BASE_URL / OPENAI_MODEL (optional)
- ADMIN_SECRET (optional, default dev-admin-secret)
- DEMO_MODE (optional)

## Current implementation status
- Server: complete — GET/POST/PATCH/DELETE /api/appointments, GET /api/services, POST /api/coverage/check, POST /api/handoffs, POST /api/chat, GET /api/health. Conflict prevention, coverage validation, persistent SQLite storage all verified via manual API tests.
- Client: not yet built.

## Known bugs
- Seed appointments are created in local time but availability is computed in UTC; a seed appointment may not block the exact UTC slot a customer sees. Conflict prevention itself works (verified: identical slot returns 409).
- Conversation engine not yet wired to a UI.

## Pending work
- Build client/ (Vite + React + TS + Tailwind): conversation UI, booking flow, admin dashboard.
- Wire /api/chat into the conversation UI.
- Admin dashboard to view bookings.
- Optional: browser Web Speech voice.
- Automated tests.

## Exact next steps for a replacement agent
1. Read AGENT_HANDOFF.md, BUILD_STATUS.md, DECISIONS.md.
2. `cd server && npm install` (already done) and confirm `npx tsx src/index.ts` runs (health: ok).
3. Build `client/`: `npm create vite@latest client -- --template react-ts`, add tailwindcss.
4. Implement conversation UI calling POST /api/chat (pass `state` back and forth).
5. Implement admin dashboard calling GET /api/appointments.
6. Continue from BUILD_STATUS.md.

## Testing instructions
- Backend health: GET http://localhost:4000/api/health
- Services: GET http://localhost:4000/api/services
- Coverage: POST /api/coverage/check {postalCode}
- Availability: GET /api/appointments/availability?serviceId=svc_1&date=YYYY-MM-DD
- Book: POST /api/appointments (validated; returns reference)
- Cancel: DELETE /api/appointments/:id ; Reschedule: PATCH /api/appointments/:id

## Demo instructions
1. Start server (`cd server && npx tsx src/index.ts`).
2. (Once client is built) open client, describe appliance problem, provide location/details, pick a slot, confirm → reference shown.
3. Confirm the appointment appears via GET /api/appointments (admin list).

## Important limitations
- No PostgreSQL available in this environment; SQLite used instead.
- LLM mode requires an OpenAI-compatible API key; otherwise deterministic fallback mode runs.
- Voice is browser Web Speech API, optional; microphone permission may be denied — text still works.
