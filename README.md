<img width="1280" height="440" alt="Tixlo dark blueprint banner showing crossed ticket-stub X mark, tagline, and core architecture highlights" src="docs/brand/banner.svg" />

<div align="center">

[![CI](https://github.com/Raushankumar0720/tixlo/actions/workflows/ci.yml/badge.svg)](https://github.com/Raushankumar0720/tixlo/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live-tixlo.vercel.app-7c3aed?style=flat-square)](https://tixlo.vercel.app)

[Live Demo](https://tixlo.vercel.app) · [Features](#features) · [Architecture](#architecture) · [Screenshots](#live-screenshots) · [API Reference](#api-reference) · [Local Setup](#development-setup) · [Contact](#contact)

</div>

# What's Tixlo

**Tixlo** is a **zero-oversell event ticketing**, **Razorpay payment automation**, and **offline-first QR check-in** platform built as a Progressive Web App (PWA). Organizers publish a single shareable event link in seconds, while attendees book without creating an account and gate volunteers scan passes even in dead venue Wi-Fi.

Tixlo replaces manual UPI screenshot verification, oversold flash drops, and spreadsheet check-in lists with PostgreSQL row-level locking, idempotent webhook verification, signed QR tokens, IndexedDB offline scanning, real-time SSE dashboards, and 1-click `.xlsx` audit exports.

## Platform Support

Tixlo runs in any modern desktop or mobile browser as an installable **PWA** (Chrome, Safari, Edge, Firefox) with no app-store download required for attendees or gate volunteers. Camera QR scanning uses HTTPS (`getUserMedia`) with manual search and token-paste fallbacks on devices without a rear camera.

## Core Capabilities

<div align="center">

<table>
<tr>
<td align="center"><img width="210" alt="Zero-Oversell Locks feature card" src="docs/brand/card-oversell.svg" /></td>
<td align="center"><img width="210" alt="UPI and Webhooks feature card" src="docs/brand/card-payments.svg" /></td>
<td align="center"><img width="210" alt="Offline QR Gate feature card" src="docs/brand/card-offline.svg" /></td>
<td align="center"><img width="210" alt="Live Ops and Audit feature card" src="docs/brand/card-audit.svg" /></td>
</tr>
<tr>
<td align="center"><sub>Atomic <code>FOR UPDATE</code> seat locks and 10-min hold expirations.</sub></td>
<td align="center"><sub>Raw-body HMAC-SHA256 webhooks with instant QR emails.</sub></td>
<td align="center"><sub>IndexedDB manifest works offline with duplicate alerts.</sub></td>
<td align="center"><sub>SSE live stats stream and 1-click Excel audit export.</sub></td>
</tr>
</table>

</div>

## Features

### Attendee checkout & pass recovery (`/e/:slug`, `/lookup`)

- **Guest checkout (no signup):** Buyers reserve free or paid passes using only their name and email or phone number, with live upcoming event discovery (past events auto-filtered).
- **Tiers, promos & waitlists:** Supports public tiers, hidden unlock-code tiers, custom attendee questions, promo codes, and automatic waitlist alerts when held seats reopen.
- **Portable QR passes:** Confirmed passes render immediately with **Save PNG**, binary **Save PDF**, **Add to Google Calendar**, inline email delivery (`cid:tixlo-qr`), and self-service recovery, transfer (invalidates old QR immediately), and refund requests on `/lookup`.

### Organizer portal & live ops (`/dashboard`, `/events/new`)

- **Real-time SSE dashboard:** `GET /api/organizer/live-stream` pushes sales, revenue, and per-gate check-in breakdowns every 8 seconds with proxy `: keep-alive` heartbeats and automatic client reconnect.
- **Team RBAC & audits:** Create dedicated `volunteer` accounts locked strictly to `/gate`, manage refund approvals/rejections, broadcast attendee emails, inspect immutable `AuditLog` entries, and export clean **`.xlsx` reconciliation sheets** (`exceljs`).
- **Pricing transparency:** ₹0 setup fee and ₹0 for free events; paid tickets pass through standard Razorpay gateway fees (`~2% + GST`).

### Offline-first gate scanner (`/gate`)

- **Airplane-Mode scanning:** Volunteers download the confirmed event manifest once into **IndexedDB** (`idb-keyval`). Camera QR scanning (`html5-qrcode`) verifies expiration and exact token match locally with zero network dependency.
- **Zone, quantity & duplicate protection:** Enforces gate zone/tier rules, supports partial multi-ticket admissions, plays audio cues for admitted / duplicate / invalid passes, and provides offline attendee search + box-office walk-in issuance.
- **Conflict-safe batch sync:** `POST /api/gate/sync` fetches all bookings in one `id: { in: [...] }` query (eliminating N+1 lookups), ignores retry duplicates, and flags cross-device over-admissions as `syncStatus: 'conflict'`.

> [!NOTE]
> **Security boundary:** Offline verification matches scanned tokens against the device's pre-cached event manifest (`offlineGate.ts`). **No symmetric HMAC-SHA256 signing secret is shipped to frontend code.** Gate volunteers must refresh the manifest while online to pick up last-minute bookings made after their last sync.

## Key Engineering Decisions

### PostgreSQL `FOR UPDATE` + BullMQ Hold Expiry

Instead of relying on optimistic counters or in-memory locks that break across instances, seat reservations execute inside Prisma `$transaction` blocks using PostgreSQL **`SELECT ... FOR UPDATE`** row-level locks (`LOCK_MODE=on`). Unpaid holds expire after **10 minutes** via delayed BullMQ jobs, backed by a **2-minute fallback sweep** (`120_000 ms`) in case Redis restarts.

### Raw-Body Razorpay Webhooks & Production Guards

`/api/webhooks/razorpay` mounts `express.raw({ type: 'application/json' })` before `express.json()` and verifies `x-razorpay-signature` via HMAC-SHA256 + `crypto.timingSafeEqual`. Duplicate captures are ignored idempotently, paid amounts (`>= expectedPaise`) and currency (`INR`) are strictly verified, and late payments on expired holds run inside a `FOR UPDATE` transaction to flag conflicts rather than overselling. Startup fails fast in `NODE_ENV=production` if `RAZORPAY_KEY_ID` uses placeholder keys.

### Multi-Provider HTTPS Email Pipeline

To bypass outbound SMTP blocks (ports `587` / `465`) common on free-tier hosts, `backend/src/workers/email.ts` processes mail asynchronously through BullMQ in priority order: **`EMAIL_WEBHOOK_URL`** (HTTPS Apps Script webhook) → **`BREVO_API_KEY`** → **`RESEND_API_KEY`** → **Nodemailer SMTP** (with Ethereal fallback in dev).

### Network-First Service Worker (`sw.js`)

`frontend/public/sw.js` uses **network-first** for HTML navigations so fresh deploys never serve stale `index.html` referencing deleted Vite JS hashes, while immutable hashed chunks stay cache-first. `frontend/vercel.json` enforces `Cache-Control: no-cache, no-store, must-revalidate` on both `/sw.js` and `/index.html`.

## Tech Stack

<div align="center">
<img src="docs/brand/tech-ts.svg" height="48" alt="TypeScript" />
&nbsp;&nbsp;&nbsp;
<img src="docs/brand/tech-react.svg" height="48" alt="React 18" />
&nbsp;&nbsp;&nbsp;
<img src="docs/brand/tech-pg.svg" height="48" alt="PostgreSQL 16" />
&nbsp;&nbsp;&nbsp;
<img src="docs/brand/tech-redis.svg" height="48" alt="Redis + BullMQ" />
</div>

<br />

- **Frontend:** React 18, TypeScript 5.6, Vite 5, Tailwind CSS 3.4, React Router 6, Recharts 3, Motion, Lucide, Sonner, `html5-qrcode`, `idb-keyval`, `qrcode`
- **Backend:** Node.js 20, Express 4.21, TypeScript 5.6, Prisma 6, Zod, Helmet, CORS, Compression, Pino, `bcryptjs`, `jsonwebtoken`, `exceljs`
- **Data, Payments & Ops:** PostgreSQL 16, Redis 7 (`ioredis`), BullMQ 5, `@bull-board/express`, `rate-limit-redis`, Razorpay SDK, Jest 30 + Supertest, GitHub Actions

## Live Screenshots

| Landing Page | Pricing & Fee Breakdown |
| :---: | :---: |
| ![Landing Page](docs/screenshots/landing.png) | ![Pricing Page](docs/screenshots/pricing.png) |

| Organizer Portal & Auth | Ticket Lookup & Pass Recovery |
| :---: | :---: |
| ![Organizer Auth](docs/screenshots/auth.png) | ![Ticket Lookup](docs/screenshots/lookup.png) |

## Architecture

<img width="1200" height="590" alt="Tixlo dark blueprint system architecture diagram showing Part A booking and payment flow and Part B offline gate runtime and sync" src="docs/brand/architecture.svg" />

### At a Glance

- **Attendee Web (`/e/:slug`, `/lookup`)** — Zero-signup booking, promo validation, QR pass downloads, transfers, and refund requests.
- **Express + TS API** — Helmet, dynamic comma-separated CORS (`FRONTEND_URL`), Redis-backed rate limiters (`passOnStoreError: true`), Zod validation, and structured Pino logging.
- **PostgreSQL 16 (Prisma)** — 10 normalized models: `User`, `Organization`, `Event`, `TicketType`, `PromoCode`, `Booking`, `Payment`, `Checkin`, `WaitlistEntry`, and `AuditLog`.
- **Redis 7 + BullMQ** — Hosts auth-user cache (60s TTL), rate-limit counters, delayed `holdExpiry`, async `email`, and daily `settlement` workers (`drainDelay: 30`, `stalledInterval: 120000` for free-tier budgets).
- **qrSigner (Server-Only)** — Signs `<base64url(payload)>.<base64url(hmac-sha256)>` passes with timing-safe verification.
- **Volunteer Phone (`/gate`)** — IndexedDB manifest cache, offline camera scanning, duplicate/zone enforcement, and queued check-in replay.
- **Batch Sync & SSE Stream** — Reconciles offline scans in a single batched query, flags conflicts, and streams live metrics to the Organizer Dashboard.

## API Reference

All endpoints are mounted under `/api` (`backend/src/routes/index.ts`):

| Group | Endpoints | Purpose |
| :--- | :--- | :--- |
| **Health** | `GET /health` | PostgreSQL + Redis connectivity check (`200 ok` / `503 degraded`) |
| **Auth & Team** | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `POST/GET/DELETE /auth/volunteers` | Organizer JWT auth and volunteer RBAC |
| **Events & Promos** | `GET /e`, `GET /e/:slug`, `POST/GET /events`, `PATCH /events/:eventId(/status)`, `POST/PATCH/DELETE /ticket-types`, `GET/POST /events/:eventId/promos`, `PATCH /promos/:promoId/toggle` | Public upcoming directory and organizer CRUD |
| **Bookings** | `POST /bookings`, `GET /bookings/lookup`, `GET /bookings/promos/validate`, `POST /bookings/waitlist`, `POST /bookings/:bookingId/request-refund`, `POST /bookings/:bookingId/transfer` | Atomic seat holds, recovery, waitlist, transfers & refunds |
| **Payments** | `POST /payments/razorpay/order`, `POST /payments/razorpay/verify`, `POST /webhooks/razorpay` | Order creation, checkout signature check & raw-body webhook |
| **Organizer Ops** | `GET /organizer/analytics`, `GET /organizer/live-stream`, `GET /organizer/reconciliation(/export)`, `GET /organizer/settlement`, `GET /organizer/audit`, `POST /organizer/events/:eventId/broadcast`, `POST /organizer/bookings/:bookingId/(refund\|reject-refund\|transfer)` | Live SSE stream, `.xlsx` audit export, refunds & broadcasts |
| **Gate Scanner** | `GET /gate/manifest`, `POST /gate/sync`, `POST /gate/box-office`, `POST /gate/verify` | Manifest download, batched offline sync, walk-ins & verify |
| **Queues** | `GET /queues` | Bull Board UI (`owner`-protected in `production`) |

## Project Structure

```text
tixlo/
├── .github/workflows/ci.yml      # GitHub Actions (backend Jest + tsc, frontend Vite build)
├── docker-compose.yml            # PostgreSQL 16, Redis 7, API & standalone worker
├── docs/
│   ├── brand/                    # Vector banner, feature cards, tech badges & architecture SVG
│   └── screenshots/              # Live website screenshots
├── backend/                      # Express + TypeScript + Prisma API
│   ├── prisma/schema.prisma      # 10 PostgreSQL models
│   ├── scripts/stress-booking.ts # Concurrent booking stress-test runner
│   ├── tests/                    # bookingService, qrSigner, reconciliation, webhookAndGate
│   └── src/
│       ├── app.ts                # Helmet, CORS, rate limiting, raw webhook parser
│       ├── server.ts             # HTTP server, optional in-process workers, SIGTERM shutdown
│       ├── config/               # env (Zod), logger, redis, queue
│       ├── lib/                  # prisma, qrSigner (HMAC-SHA256)
│       ├── middleware/           # auth (60s Redis cache), rateLimiter, validate, errorHandler
│       ├── routes/               # health, auth, event, booking, payment, organizer, gate
│       ├── services/             # bookingService, payment, reconciliation, auditService
│       └── workers/              # email, holdExpiry, settlement, gateSync, index
└── frontend/                     # React + TypeScript + Vite PWA
    ├── public/                   # sw.js, manifest.webmanifest, favicon.svg
    ├── vercel.json               # no-cache headers for sw.js/index.html + SPA rewrites
    └── src/
        ├── routes/               # Landing, Pricing, Auth, EventCreate, Dashboard, TicketPurchase, Lookup, CheckIn, Legal
        ├── components/           # Navbar, Footer, TixloLogo
        ├── services/api.ts       # Typed API client (VITE_API_URL)
        └── utils/                # offlineGate (IndexedDB), ticketPng (PNG/PDF), theme, validation
```

## Development Setup

### Option 1: Docker Compose (Recommended)

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env

docker compose up --build

# In a separate terminal, apply Prisma migrations
cd backend && npx prisma migrate dev
```

### Option 2: Manual Setup (Node 20+, PostgreSQL 16+, Redis 7+)

```bash
# 1. Backend API
cd backend
npm install
npx prisma generate
npx prisma migrate dev
npm run dev                  # http://localhost:3000 (set RUN_WORKERS_IN_PROCESS=true for single process)

# 2. Standalone BullMQ worker (if RUN_WORKERS_IN_PROCESS=false)
cd backend && npm run worker

# 3. Frontend PWA
cd frontend
npm install
npm run dev                  # http://localhost:5173 (proxies /api -> localhost:3000)

# Optional: Concurrent booking stress test
cd backend && npm run stress
```

### Environment Variables

| Variable | Side | Required | Purpose |
| :--- | :---: | :---: | :--- |
| `DATABASE_URL` | Backend | Yes | PostgreSQL connection string |
| `REDIS_URL` | Backend | Yes | Redis connection string (supports TLS / Upstash) |
| `JWT_SECRET` | Backend | Yes | JWT signing & server-side QR HMAC-SHA256 secret |
| `JWT_EXPIRES_IN` | Backend | No | Token lifetime (default `7d`) |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Backend | Yes | Razorpay credentials (placeholders rejected in `production`) |
| `RAZORPAY_WEBHOOK_SECRET` | Backend | Yes | Verifies `x-razorpay-signature` on raw webhook body |
| `FRONTEND_URL` | Backend | No | Comma-separated CORS origin(s) (default `http://localhost:5173`) |
| `LOCK_MODE` | Backend | No | `on` (default) or `off` (benchmark oversell without locks) |
| `RUN_WORKERS_IN_PROCESS` | Backend | No | `true` to run BullMQ workers inside the web process |
| `EMAIL_WEBHOOK_URL` / `EMAIL_WEBHOOK_SECRET` | Backend | No | HTTPS email webhook (highest priority) |
| `BREVO_API_KEY` / `RESEND_API_KEY` | Backend | No | Transactional HTTPS REST API fallbacks |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | Backend | No | Nodemailer SMTP relay (Ethereal in dev) |
| `VITE_API_URL` | Frontend | No | Production API URL (default `/api`) |

## Testing, CI & Deployment

- **CI (`.github/workflows/ci.yml`):** Runs on every push/PR to `main` — Backend `npm ci` → `prisma generate` → `npm test` (Jest: `bookingService`, `qrSigner`, `reconciliation`, `webhookAndGate`) → `tsc`; Frontend `npm ci` → `tsc && vite build`.
- **Frontend Hosting (Vercel):** Root directory `frontend`, set `VITE_API_URL`. `vercel.json` handles SPA rewrites and `no-cache` headers on `/sw.js` and `/index.html`.
- **Backend Hosting (Render):** Root directory `backend`, build `npm ci && npx prisma generate && npm run build`, start `npm start`, set `NODE_ENV=production` and `RUN_WORKERS_IN_PROCESS=true` for single-container hosting.

## Contact

- **Live App:** [tixlo.vercel.app](https://tixlo.vercel.app)
- **Support Email:** [team.coreops@gmail.com](mailto:team.coreops@gmail.com)
- **Compliance Pages:** `/privacy-policy` · `/terms` · `/refund-policy` · `/contact`
