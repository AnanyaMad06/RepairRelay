# AGENT_HANDOFF.md — RepairRelay

## Project purpose
RepairRelay is an AI-powered voice/text receptionist for appliance repair businesses. Customers describe an appliance problem, the system collects details, verifies service coverage, checks real availability, and books a persisted appointment. An admin dashboard lists bookings.

## Architecture
Two folders:
- `client/` — Vite + React + TypeScript + Tailwind CSS (landing, conversation UI, booking confirmation, admin dashboard) — COMPLETE
- `server/` — Express + TypeScript + Prisma + SQLite (persistent DB) — COMPLETE

Prisma schema in `server/prisma/schema.prisma`; SQLite file `server/prisma/dev.db` (gitignored). Vite proxies `/api` to `http://localhost:4000`.

## Current stack
- Server: express, cors, dotenv, zod, prisma, @prisma/client, tsx, typescript
- Client: vite, react, react-dom, typescript, tailwindcss, postcss, autoprefixer, lucide-react
- AI: `server/src/lib/llm.ts` adapter; optional OpenAI-compatible key, deterministic fallback
- Conversation engine: `server/src/lib/conversation.ts` (deterministic, structured state, one question at a time)
- Booking logic: `server/src/lib/booking.ts` (availability, coverage, conflict prevention, create)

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
- `cd server && npx prisma migrate dev --name init` creates `server/prisma/dev.db`.
- `cd server && npx tsx prisma/seed.ts` → 5 services, 4 service areas, 5 deterministic seed appointments (re-runnable via upsert by reference).

## Environment variables required
See `server/.env.example`: PORT, DATABASE_URL, OPENAI_API_KEY (optional), ADMIN_SECRET (optional), DEMO_MODE (optional).

## Current implementation status (MVP complete)
- Server: complete — /api/health, /api/services, /api/coverage/check, /api/appointments/availability, /api/appointments (CRUD), /api/handoffs, /api/chat. Conflict prevention, coverage validation, persistent storage verified via E2E. tsc --noEmit clean.
- Client: complete — landing page, symptom-aware conversation UI, booking confirmation with reference, admin dashboard with live appointment list + cancel. vite build clean. tsc --noEmit clean.
- E2E verified end-to-end: describe problem → clarifying question → name/phone → address/postal → coverage → real slots → select → confirm → reference → persisted → visible in admin list.
- Conflict prevention (409 on double book), cancellation, rescheduling all verified.

## Known bugs / limitations
- Seed appointments use local time while availability is UTC; a seed appointment may not block the exact UTC slot a customer sees. Conflict prevention itself works (identical slot+service -> 409).
- Brand extraction can false-match substrings (e.g. "ge" inside "refrigerator"); brand is optional/cosmetic.
- Voice read-aloud/mic toggles are wired but Web Speech not fully exercised (P2).
- No automated test suite yet (manual E2E + tsc + build only).
- SQLite (no PostgreSQL in this environment).
- LLM mode needs an OpenAI-compatible key; deterministic fallback runs otherwise.

## Pending work (optional, P2)
- Browser Web Speech voice (read-aloud + dictation).
- Automated test suite (vitest/playwright).
- Deployment automation.
- Elaborate auth (MVP uses simple ADMIN_SECRET).

## Exact next steps for a replacement agent
1. Read AGENT_HANDOFF.md, BUILD_STATUS.md, DECISIONS.md.
2. Confirm server: `cd server && npx tsx src/index.ts`, GET /api/health → ok.
3. Confirm client: `cd client && npm run dev` (or `npx vite build`).
4. Run the demo (see below).
5. Commit/push any further changes incrementally.

## Testing instructions
- Health: GET http://localhost:4000/api/health
- Book: POST /api/appointments → returns reference; identical slot+service → 409
- Admin list: GET http://localhost:4000/api/appointments
- Cancel: DELETE /api/appointments/:id ; Reschedule: PATCH /api/appointments/:id
- Type checks: `cd server && npx tsc --noEmit` ; `cd client && npx tsc --noEmit`
- Build: `cd client && npx vite build`

## Demo instructions
1. Start server and client.
2. Customer describes appliance problem (e.g. "dishwasher is leaking water").
3. Answer the clarifying symptom question, then give name/phone/address/postal code.
4. System confirms coverage, shows real available slots; customer picks one.
5. Confirm → reference shown (only after backend persistence).
6. Confirm via GET /api/appointments or the admin dashboard.

## Important limitations
- SQLite (no PostgreSQL available in this environment).
- LLM mode requires an OpenAI-compatible API key; deterministic fallback runs otherwise.
- Voice is browser Web Speech API, optional; text conversation works without a microphone.
