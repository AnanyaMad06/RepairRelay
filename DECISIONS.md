# DECISIONS

## Stack
- Frontend: Vite + React + TypeScript + Tailwind CSS
- Backend: Express + TypeScript + Prisma + SQLite (file:./dev.db)
- Validation: zod
- AI: isolated adapter (`server/src/lib/llm.ts`) with optional OpenAI-compatible key; deterministic rule-based fallback when no key
- Voice: browser Web Speech API as progressive enhancement (optional, clearly disclosed)
- Persistence: SQLite via Prisma; deterministic seed data

## Why SQLite
PostgreSQL is not installed in this environment. SQLite + Prisma gives persistent storage, migrations, and reproducible seed data with zero server setup, keeping the MVP demoable anywhere.

## AI boundaries
The LLM never touches the database and never invents availability/coverage/confirmations/prices. All booking mutations go through validated Express routes. Tool-like actions route through the same REST API the frontend uses.

## Voice
Genuine live voice is P2. Browser Web Speech recognition/synthesis is used as a fallback enhancement; text conversation is the primary path and works without any microphone.
