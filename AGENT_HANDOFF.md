# AGENT_HANDOFF.md — RepairRelay

## Project purpose
RepairRelay is an AI-powered voice/text receptionist for appliance repair businesses. Customers describe an appliance problem, the system collects details, verifies service coverage, checks real availability, and books a persisted appointment. An admin dashboard lists bookings.

## Architecture
Two folders:
- `client/` — Vite + React + TypeScript + Tailwind CSS (conversation UI + admin dashboard) — COMPLETE
- `server/` — Express + TypeScript + Prisma + SQLite (persistent DB) — COMPLETE

Prisma schema in `server/prisma/schema.prisma`; SQLite file `server/dev.db` (gitignored). Vite proxies `/api` to `http://localhost:4000`.

## Current stack
- Server: express, cors, dotenv, zod, prisma, @prisma/client, tsx, typescript
- Client: vite, react, react-dom, typescript, tailwindcss, postcss, autoprefixer, lucide-react
- AI: `server/src/lib/llm.ts` adapter; optional OpenAI-compatible key, deterministic fallback
- Conversation engine: `server/src/lib/conversation.ts`
- Booking logic: `server/src/lib/booking.ts`

## Environment requirements
- Node.js 18+
- No external database (SQLite file)
- Optional: OpenAI-compatible API key (app works in demo/fallback mode without it)

## Setup and run commands
```
# server
cd server && npm install
cp server/.env.example server/.env
cd server && npx prisma migrate dev --name init
cd server && npx tsx prisma/seed.ts
cd server && npx tsx src/index.ts        # :4000

# client
cd client && npm install
cd client && npm run dev                 # :5173 (proxies /api to :4000)
```

## Database setup / migrations
- `cd server && npx prisma migrate dev --name init` creates `dev.db`.
- `cd server && npx tsx prisma/seed.ts` → 5 services, 4 service areas, 5 deterministic seed appointments.

## Environment variables required
See `server/.env.example`: PORT, DATABASE_URL, OPENAI_API_KEY (optional), ADMIN_SECRET (optional), DEMO_MODE (optional).

## Current implementation status
- Server: complete — /api/health, /api/services, /api/coverage/check, /api/appointments/availability, /api/appointments (CRUD), /api/handoffs, /api/chat. Conflict prevention, coverage validation, persistent storage verified via E2E.
- Client: complete — landing, conversation UI, booking confirmation with reference, admin dashboard with live appointment list + cancel.
- E2E verified: symptom → clarifying question → details → coverage → slots → book → reference → persisted → admin list.

## Known bugs
- Seed appointments use local time while availability is UTC; seed may not block exact UTC slots. Conflict prevention works (identical slot -> 409).
- Brand extraction can false-match substrings (e.g. "ge" inside "refrigerator"); brand is optional and cosmetic.
- Voice read-aloud/mic toggles are wired but Web Speech not fully exercised.

## Pending work
- Optional: automated test suite, browser Web Speech voice, deployment.
- Commit/push this client + docs.

## Exact next steps for a replacement agent
1. Read AGENT_HANDOFF.md, BUILD_STATUS.md, DECISIONS.md.
2. Confirm server runs (`cd server && npx tsx src/index.ts`, GET /api/health → ok).
3. Confirm client builds (`cd client && npx vite build`) and runs (`npm run dev`).
4. Run the demo: conversation → book → reference → admin list.
5. Commit and push incrementally.

## Testing instructions
- Health: GET http://localhost:4000/api/health
- Book: POST /api/appointments → returns reference; identical slot → 409
- Admin list: GET http://localhost:4000/api/appointments
- Cancel: DELETE /api/appointments/:id

## Demo instructions
1. Start server and client.
2. Customer describes appliance problem (e.g. "refrigerator not cooling").
3. Answer clarifying question, give name/phone/address/postal code, pick a date and slot.
4. Confirm → reference shown.
5. Confirm via GET /api/appointments or admin dashboard.

## Important limitations
- SQLite (no PostgreSQL in this environment).
- LLM mode needs an OpenAI-compatible key; deterministic fallback runs otherwise.
- Voice is browser Web Speech API, optional; text works without a microphone.
