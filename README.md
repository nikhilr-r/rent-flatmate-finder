# Rent & Flatmate Finder

A platform where owners list rooms and tenants create "looking for room" profiles.
An AI-powered compatibility engine scores and ranks matches, real-time chat unlocks
once interest is accepted, and email notifications fire on key events.

- **Backend**: Node.js, Express, Socket.IO, SQLite (via `better-sqlite3`), JWT auth
- **Frontend**: React (Vite), React Router, `socket.io-client`
- **LLM**: Google Gemini API for compatibility scoring, with a deterministic
  rule-based fallback when the LLM is unavailable
- **Email**: Nodemailer — any free-tier SMTP works (Gmail app password, SendGrid,
  Mailtrap), with an automatic Ethereal test-inbox fallback for local dev

---

## 1. Project structure

```
rent-flatmate-finder/
├── backend/
│   ├── src/
│   │   ├── index.js              # Express + Socket.IO server entry
│   │   ├── db/db.js              # SQLite connection + schema
│   │   ├── db/seed.js            # Seeds a default admin user
│   │   ├── middleware/auth.js    # JWT auth + role guards
│   │   ├── routes/               # auth, listings, tenantProfile, interests, chat, admin
│   │   ├── services/llmScoring.js# LLM call + rule-based fallback
│   │   ├── services/matching.js  # Cached score lookup/compute
│   │   ├── services/email.js     # Notification emails
│   │   └── socket/chatSocket.js  # Real-time chat handler
│   ├── .env.example
│   └── render.yaml                # Example Render deploy blueprint
├── frontend/
│   ├── src/
│   │   ├── pages/                # Login, Register, Browse, Profile, Interests,
│   │   │                         # OwnerListings, OwnerInterests, ChatPage, AdminDashboard
│   │   ├── components/           # Topbar, ScoreBadge
│   │   ├── context/AuthContext.jsx
│   │   └── api.js                # Typed REST client
│   ├── .env.example
│   └── vercel.json
└── SYSTEM_DESIGN.md
```

---

## 2. Local setup

### Prerequisites
Node.js 18+ (uses the built-in `fetch` API).

### Backend

```bash
cd backend
cp .env.example .env      # fill in JWT_SECRET at minimum
npm install
npm run seed               # creates admin@rentfinder.local / Admin@123
npm run dev                 # http://localhost:4000
```

If `GEMINI_API_KEY` is left blank in `.env`, every compatibility score is
computed by the rule-based fallback automatically — nothing else to configure.

If `SMTP_HOST` is left blank, the server auto-creates a free Ethereal test
inbox on first email and logs a preview URL to the console, so you can see
notification emails without any SMTP setup.

### Frontend

```bash
cd frontend
cp .env.example .env      # VITE_API_URL=http://localhost:4000
npm install
npm run dev                 # http://localhost:5173
```

Open `http://localhost:5173`, register as an **owner** in one browser tab and
a **tenant** in another (or an incognito window) to try the full flow.

---

## 3. Environment variables

### `backend/.env.example`
```
PORT=4000
CLIENT_URL=http://localhost:5173
JWT_SECRET=replace-with-a-long-random-string
JWT_EXPIRES_IN=7d
DATABASE_FILE=./data/app.db
GEMINI_API_KEY=
GEMINI_MODEL=gemini-1.5-flash
LLM_TIMEOUT_MS=8000
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
SMTP_FROM="Rent & Flatmate Finder <no-reply@rentfinder.local>"
HIGH_MATCH_THRESHOLD=80
```

### `frontend/.env.example`
```
VITE_API_URL=http://localhost:4000
```

---

## 4. Database schema

SQLite is used for zero-config local/dev deployment (single file, no server
to provision). The schema is plain relational SQL, so migrating to Postgres
means swapping `better-sqlite3` for `pg`/`Prisma` and keeping the same tables.

```
users
  id (pk), name, email (unique), password_hash, role (tenant|owner|admin), created_at

listings
  id (pk), owner_id (fk users), title, location, rent, available_from,
  room_type, furnishing, photos (json array), description, status (active|filled),
  created_at, updated_at

tenant_profiles
  id (pk), user_id (fk users, unique), preferred_location, budget_min, budget_max,
  move_in_date, notes, created_at, updated_at

compatibility_scores            -- cached AI/rule-based score per pair
  id (pk), tenant_profile_id (fk), listing_id (fk), score (0-100), explanation,
  source (llm|rule-based), created_at
  UNIQUE(tenant_profile_id, listing_id)

interests
  id (pk), tenant_id (fk users), listing_id (fk listings),
  status (pending|accepted|declined), score_at_request, created_at, updated_at
  UNIQUE(tenant_id, listing_id)

messages
  id (pk), interest_id (fk interests), sender_id (fk users), content, created_at

email_logs
  id (pk), to_user_id (fk users), type, subject, preview_url, status (sent|failed), created_at
```

Key design choices:
- `compatibility_scores` is a **cache table**, not computed on every request.
  A row is created once per `(tenant_profile_id, listing_id)` pair, deleted
  (invalidated) when the tenant profile or listing is updated, and lazily
  recomputed on next read.
- `interests` has a unique constraint on `(tenant_id, listing_id)` so a
  tenant can't spam the same owner with duplicate requests.
- `email_logs` records every notification attempt (sent or failed) for
  auditability from the admin dashboard.

---

## 5. API documentation

Base URL: `http://localhost:4000/api`. All authenticated routes expect
`Authorization: Bearer <token>`.

### Auth
| Method | Path | Body | Notes |
|---|---|---|---|
| POST | `/auth/register` | `{ name, email, password, role: 'tenant'|'owner' }` | Returns `{ token, user }` |
| POST | `/auth/login` | `{ email, password }` | Returns `{ token, user }` |
| GET | `/auth/me` | — | Returns current user |

### Listings
| Method | Path | Role | Notes |
|---|---|---|---|
| POST | `/listings` | owner | Create a listing |
| GET | `/listings/mine` | owner | Owner's own listings |
| GET | `/listings?location=&minBudget=&maxBudget=` | any | Active listings, filtered; ranked by AI score if the caller is a tenant with a saved profile |
| GET | `/listings/:id` | any | Single listing |
| PATCH | `/listings/:id` | owner (must own it) | Update fields, including `status: 'filled'` |

### Tenant profile
| Method | Path | Role |
|---|---|---|
| GET | `/tenant-profile` | tenant |
| PUT | `/tenant-profile` | tenant — upserts, invalidates cached scores |

### Interests
| Method | Path | Role | Notes |
|---|---|---|---|
| POST | `/interests` | tenant | `{ listing_id }`. Computes/caches score, emails owner if score ≥ `HIGH_MATCH_THRESHOLD` |
| GET | `/interests` | tenant/owner | Own relevant interests |
| PATCH | `/interests/:id` | owner | `{ status: 'accepted'|'declined' }`. Emails tenant |

### Chat
| Method | Path | Notes |
|---|---|---|
| GET | `/chat/:interestId/messages` | REST history fetch (participants only, requires `accepted` status) |

**WebSocket** (Socket.IO, same origin as API):
- Handshake: `io(url, { auth: { token } })`
- `join_room(interestId, ack)` — joins the room if the caller is a participant and the interest is accepted; `ack({ ok, history })`
- `send_message({ interestId, content }, ack)` — persists then broadcasts `new_message` to the room
- `typing({ interestId, isTyping })` — broadcasts `peer_typing`

### Admin (role: admin)
| Method | Path |
|---|---|
| GET | `/admin/users` |
| DELETE | `/admin/users/:id` |
| GET | `/admin/listings` |
| DELETE | `/admin/listings/:id` |
| GET | `/admin/activity` — counts, recent interests, recent email log |

---

## 6. LLM prompt and example I/O

Prompt template (`backend/src/services/llmScoring.js`):

```
Given this room listing: {listing JSON} and this tenant profile: {tenant JSON},
compute a compatibility score from 0 to 100 based on budget and location match.
Also factor in move-in date proximity and room type/furnishing fit as secondary
signals. Return ONLY valid JSON with no markdown fences and no preamble, in
exactly this shape: { "score": number, "explanation": string }. The explanation
must be 1-2 concise sentences.
```

**Example input:**
```json
{
  "listing": { "title": "Sunny room in Bandra", "location": "Bandra, Mumbai", "rent": 25000, "room_type": "private", "furnishing": "furnished", "available_from": "2026-08-01" },
  "tenant":  { "preferred_location": "Bandra, Mumbai", "budget_min": 20000, "budget_max": 28000, "move_in_date": "2026-08-10" }
}
```

**Example LLM output:**
```json
{ "score": 92, "explanation": "Rent and location match the tenant's stated preferences closely, and the move-in dates are only 9 days apart." }
```

**Fallback (rule-based) output for the same pair** (when the LLM is
unavailable), for comparison — same shape, different `source`:
```json
{ "score": 100, "explanation": "Rule-based estimate: location matches exactly; rent is within budget; move-in dates align closely.", "source": "rule-based" }
```

The score/explanation pair is written once to `compatibility_scores` and
reused for all future reads of that tenant-listing pair.

### Example Console / Server Logs:
When a compatibility score is computed via the Gemini API, the backend logs the process details:
```text
API + WebSocket server listening on http://localhost:4000
[llmScoring] Requesting Gemini AI compatibility score for Tenant Profile #3a7549a6-940b-47e9-9b2d-515a58a6ecc4 and Listing #23605d86-fd0a-4af9-adc8-969f3c5a08da...
[llmScoring] Gemini AI scoring completed successfully. Score: 97/100. Explanation: "The room highly matches the tenant's preferred location in Pune and is perfectly within their budget. The move-in date is only two days after the tenant's preference, making it a very strong fit."
```

---

## 7. Deployment

This repo is deploy-ready for Render/Railway (backend) + Vercel (frontend);
`render.yaml` and `vercel.json` are included as starting points. Because
Claude's sandbox used to build this project has no outbound access to
Render/Vercel/Gemini/SMTP hosts, the app was fully built and
smoke-tested locally (API + WebSocket + fallback scoring all verified — see
below) but **not deployed to a public URL** in this environment. To deploy:

1. **Backend → Render**: push `backend/` to a GitHub repo, "New Web Service"
   from that repo, Render will pick up `render.yaml`. Set `GEMINI_API_KEY`
   and SMTP secrets in the dashboard. Note: Render's free tier disk is
   ephemeral, so for a persistent SQLite file use a Render Disk, or swap to a
   managed Postgres instance for production.
2. **Frontend → Vercel**: import `frontend/` as a Vite project, set
   `VITE_API_URL` to the deployed backend URL.
3. Update `CLIENT_URL` on the backend to the deployed frontend URL (for CORS
   and Socket.IO).

### What was actually verified locally
- Full auth flow (register/login for tenant + owner + seeded admin)
- Listing creation, filtering, and AI-ranked browsing
- Tenant profile save → cache invalidation → rescoring
- Compatibility scoring **fallback path** (no `GEMINI_API_KEY` set) end to end
- Interest request → owner accept → real-time WebSocket chat with message
  persistence (join_room, send_message, history replay all confirmed via a
  scripted Socket.IO client)
- Admin activity/users/listings endpoints
- Graceful email failure handling: when the outbound SMTP/Ethereal call
  cannot reach the network, `email_logs` records a `failed` row and the
  triggering request (accept/decline, high-match interest) still succeeds —
  demonstrating the "notifications should never break the core flow"
  requirement.

---

## 8. Admin Credentials

### Local Development
For local testing, running `npm run seed` creates a default admin account:
- **Email**: `admin@rentfinder.local`
- **Password**: `Admin@123`

### Production Deployment
> [!WARNING]
> Never use the default admin credentials in production.

When deploying, set the following environment variables on your hosting provider (e.g. Render) to configure your secure admin account:
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD`

Register your own tenant/owner accounts through the UI.
