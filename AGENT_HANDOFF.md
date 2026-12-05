# AGENT_HANDOFF.md — RepairRelay

## Project purpose
RepairRelay is an AI-powered voice/text receptionist for appliance repair businesses. Customers describe an appliance problem, the system collects details, verifies service coverage, checks real availability, and books a persisted appointment. An admin dashboard lists bookings. Extended to support customer/repairman/auth, repairman dispatch, and role-specific dashboards.

## Architecture
Two folders:
- `client/` — Vite + React + TypeScript + Tailwind CSS (login/register, customer/repairman/admin dashboards, conversation UI with voice) — COMPLETE
- `server/` — Express + TypeScript + Prisma + SQLite (persistent DB) — COMPLETE

Prisma schema in `server/prisma/schema.prisma`; SQLite file `server/prisma/dev.db` (gitignored). Vite proxies `/api` to `http://localhost:4000`.

## Current stack
- Server: express, cors, dotenv, zod, prisma, @prisma/client, tsx, typescript, bcryptjs, jsonwebtoken
- Client: vite, react, react-dom, typescript, tailwindcss, postcss, autoprefixer, lucide-react, react-router-dom
- AI: deterministic conversation engine (`server/src/lib/conversation.ts`)
- Booking logic: `server/src/lib/booking.ts` (availability, coverage, conflict prevention, create)
- Dispatch: `server/src/lib/dispatch.ts` (deterministic specialty/locality/availability matching)
- Auth: `server/src/lib/auth.ts` (bcrypt + JWT + requireAuth/requireRole middleware)
- Speech: `client/src/lib/speech.ts` (Web Speech recognition + synthesis adapter)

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
- `cd server && npx prisma migrate dev --name init` creates `server/prisma/dev.db` and applies migrations including `20261205105110_add_users_and_requests`.
- `cd server && npx tsx prisma/seed.ts` → 5 services, 4 service areas, 5 deterministic seed appointments.
- To approve a repairman for dispatch testing: `UPDATE repairmanprofile SET isApproved=1` in dev.db (or via Prisma).

## Environment variables required
See `server/.env.example`: PORT, DATABASE_URL, OPENAI_API_KEY (optional), ADMIN_SECRET (optional), DEMO_MODE (optional), JWT_SECRET (optional, defaults to dev secret).

## Current implementation status (MVP + phase 2 complete)
- Auth: register/login/me, JWT, bcrypt hashing, role-based access control on backend
- Profiles: CustomerProfile, RepairmanProfile (specialties, localities, availability, isApproved)
- Service requests: create/list/get/cancel (customer), available requests (repairman), admin list + manual assign
- Dispatch: deterministic matching (specialty + locality + availability + conflict prevention + approved/active), offer→accept/reject, next-candidate fallback
- Notifications: in-app notifications for request submission, assignment acceptance, status updates
- Dashboards: customer (create requests, track status, view repairman), repairman (view/accept/reject assignments, notifications), admin (manage requests, assign repairmen)
- Conversation UI: symptom-aware booking with voice input (transcript preview/editable, mic permission handling, read-aloud), text fallback
- E2E verified: customer request → matching repairman → accept → customer sees assignment → notifications

## Known bugs / limitations
- Repairman `isApproved` must be set directly in the DB (no admin UI for approving repairmen yet).
- Admin repairman selector is a free-text input (repairman list not fetched).
- Seed appointments use local time while availability is UTC; seed may not block exact UTC slots. Conflict prevention works (identical slot+service -> 409).
- Voice uses browser Web Speech; may not be supported in all browsers — text fallback works.
- No automated test suite yet (manual E2E + tsc + build only).

## Pending work (optional, P2)
- Admin UI to approve repairman accounts
- Repairman availability management UI
- Job status update (in_progress/completed) from repairman dashboard
- Automated test suite
- Deployment automation

## Exact next steps for a replacement agent
1. Read AGENT_HANDOFF.md, BUILD_STATUS.md, DECISIONS.md.
2. Confirm server: `cd server && npx tsx src/index.ts`, GET /api/health → ok.
3. Confirm client: `cd client && npm run dev` (or `npx vite build`).
4. Run the demo: register customer + repairman (approve repairman in DB), customer creates request, repairman accepts, customer sees assignment.
5. Commit/push any further changes incrementally.

## Testing instructions
- Health: GET http://localhost:4000/api/health
- Auth: POST /api/auth/register, POST /api/auth/login, GET /api/auth/me (with Bearer token)
- Book: POST /api/appointments → returns reference; identical slot+service -> 409
- Service request: POST /api/service-requests (customer) → auto-dispatch
- Repairman accept: PATCH /api/repairman/assignments/:id {status: accepted}
- Admin list: GET /api/admin/service-requests ; admin assign: POST /api/admin/service-requests/:id/assign
- Notifications: GET /api/notifications
- Type checks: `cd client && npx tsc --noEmit` ; server via live run
- Build: `cd client && npx vite build`

## Demo instructions
1. Start server and client.
2. Register a customer and a repairman; approve repairman in DB (isApproved=true) with specialty 'appliance repair' and locality matching customer's postal code.
3. Customer creates a service request (appliance, symptoms, specialty, postal code, address, preferred slot).
4. System auto-dispatches to the eligible repairman (offered).
5. Repairman accepts → customer sees status ACCEPTED + assigned repairman + notification.
6. (Optional) Admin manually assigns via admin dashboard.

## Important limitations
- SQLite (no PostgreSQL available in this environment).
- LLM mode requires an OpenAI-compatible API key; deterministic fallback runs otherwise.
- Voice is browser Web Speech API, optional; text works without a microphone.
