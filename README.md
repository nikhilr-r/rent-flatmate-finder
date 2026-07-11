# Rent & Flatmate Finder 🏠✨

A premium, production-ready flatmate and room finder platform where property owners list rooms and tenants create profiles to search for them. The platform features an AI-powered compatibility scoring system, real-time WebSocket chat for accepted matches, robust SMTP email notifications, and an administrative control panel.

### 🔗 Live Deployments
* **Live Frontend App**: [https://rent-flatmate-finder-nlci.onrender.com](https://rent-flatmate-finder-nlci.onrender.com)
* **Live Backend API**: [https://rent-flatmate-finder-api.onrender.com](https://rent-flatmate-finder-api.onrender.com)

---

## 🛠️ Architecture & Tech Stack

The application follows a modern client-server architecture built on a performant, non-blocking stack:

* **Frontend**: React (Vite), Tailwind CSS (for styling), React Router, and Socket.IO Client for real-time channels.
* **Backend**: Node.js, Express, Socket.IO Server, JWT Authentication, and a pg Connection Pool.
* **Database**: PostgreSQL (Cloud-hosted with connection pooling and schema initialization on boot).
* **LLM Engine**: Google Gemini Pro (via REST API) for compatibility scoring, with a deterministic rule-based fallback.
* **Email Service**: Nodemailer integration with support for Brevo, SMTP Relays, or Ethereal test inbox generators.

---

## 📦 Project Structure

```
rent-flatmate-finder/
├── backend/
│   ├── src/
│   │   ├── index.js              # Express + Socket.IO server entry
│   │   ├── db/db.js              # PostgreSQL client connection & schema migration
│   │   ├── db/seed.js            # Asynchronous seed script for system admin
│   │   ├── middleware/auth.js    # JWT verification & role validation guards
│   │   ├── routes/               # API Router modules (auth, listings, profiles, chat, admin)
│   │   ├── services/llmScoring.js# Gemini API engine with rule-based fallback matching
│   │   ├── services/matching.js  # Async cached score database checks and invalidations
│   │   ├── services/email.js     # Transporter setup and email notifications
│   │   └── socket/chatSocket.js  # Socket.IO handlers for real-time messaging
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── pages/                # Browse, Login, Register, Profile, Chat, Admin dashboard
│   │   ├── components/           # Topbar, ScoreBadge, Alert modules
│   │   ├── context/AuthContext.jsx
│   │   └── api.js                # API request wrapper with JWT headers
│   ├── .env.example
│   └── package.json
├── SYSTEM_DESIGN.md              # Flowcharts mapping matching, interest, and chat gates
└── README.md                     # Main project guide
```

---

## 💾 Database Schema (PostgreSQL)

The database schema is optimized for relational integrity, automated deletes on references, and performance indexes.

```
                  ┌──────────────┐
                  │    users     │◄──────────────────┐
                  └──────┬───────┘                   │
                         │ (1:1)                     │ (1:N)
                         ▼                           │
              ┌───────────────────┐                  │
              │  tenant_profiles  │◄────────┐        │
              └───────────────────┘         │        │
                         │ (1:N)            │ (1:N)  │
                         ▼                  │        │
            ┌──────────────────────────┐    │        │
            │   compatibility_scores   │    │        │
            └────────────┬─────────────┘    │        │
                         │ (1:N)            │        │
                         ▼                  │        │
                  ┌──────────────┐          │        │
                  │   listings   │◄─────────┼────────┼────────┐
                  └──────┬───────┘          │        │        │
                         │ (1:N)            │        │        │
                         ▼                  │        │        │
                  ┌──────────────┐          │        │        │
                  │  interests   │──────────┘        │        │
                  └──────┬───────┘                   │        │
                         │ (1:N)                     │        │
                         ▼                           │        │
                  ┌──────────────┐                   │        │
                  │   messages   │───────────────────┘        │
                  └──────────────┘                            │
                                                              │
                  ┌──────────────┐                            │
                  │  email_logs  │────────────────────────────┘
                  └──────────────┘
```

### Table Definitions
1. **`users`**: Platform accounts
   * `id` (TEXT PRIMARY KEY), `name` (TEXT), `email` (TEXT UNIQUE), `password_hash` (TEXT), `role` ('tenant' | 'owner' | 'admin'), `created_at` (TIMESTAMP)
2. **`listings`**: Rooms posted by owners
   * `id` (TEXT PRIMARY KEY), `owner_id` (TEXT REFERENCES users.id ON DELETE CASCADE), `title` (TEXT), `location` (TEXT), `rent` (INTEGER), `available_from` (TEXT), `room_type` (TEXT), `furnishing` (TEXT), `photos` (TEXT JSON array), `description` (TEXT), `status` ('active' | 'filled'), `created_at` (TIMESTAMP), `updated_at` (TIMESTAMP)
3. **`tenant_profiles`**: Search preferences filled by tenants
   * `id` (TEXT PRIMARY KEY), `user_id` (TEXT UNIQUE REFERENCES users.id ON DELETE CASCADE), `preferred_location` (TEXT), `budget_min` (INTEGER), `budget_max` (INTEGER), `move_in_date` (TEXT), `notes` (TEXT), `created_at` (TIMESTAMP), `updated_at` (TIMESTAMP)
4. **`compatibility_scores`**: Cached matching scores between a tenant profile and a listing
   * `id` (TEXT PRIMARY KEY), `tenant_profile_id` (TEXT REFERENCES tenant_profiles.id ON DELETE CASCADE), `listing_id` (TEXT REFERENCES listings.id ON DELETE CASCADE), `score` (INTEGER), `explanation` (TEXT), `source` ('llm' | 'rule-based'), `created_at` (TIMESTAMP)
   * *Constraints*: `UNIQUE(tenant_profile_id, listing_id)`
5. **`interests`**: Requests sent by tenants to owners
   * `id` (TEXT PRIMARY KEY), `tenant_id` (TEXT REFERENCES users.id ON DELETE CASCADE), `listing_id` (TEXT REFERENCES listings.id ON DELETE CASCADE), `status` ('pending' | 'accepted' | 'declined'), `score_at_request` (INTEGER), `created_at` (TIMESTAMP), `updated_at` (TIMESTAMP)
   * *Constraints*: `UNIQUE(tenant_id, listing_id)`
6. **`messages`**: Chat messages inside accepted matches
   * `id` (TEXT PRIMARY KEY), `interest_id` (TEXT REFERENCES interests.id ON DELETE CASCADE), `sender_id` (TEXT REFERENCES users.id ON DELETE CASCADE), `content` (TEXT), `created_at` (TIMESTAMP)
7. **`email_logs`**: Logs of sent and failed notification attempts
   * `id` (TEXT PRIMARY KEY), `to_user_id` (TEXT REFERENCES users.id ON DELETE SET NULL), `type` (TEXT), `subject` (TEXT), `preview_url` (TEXT), `status` ('sent' | 'failed'), `created_at` (TIMESTAMP)

### Optimized Performance Indexes
* `idx_listings_status` on `listings(status)`
* `idx_listings_owner` on `listings(owner_id)`
* `idx_interests_listing` on `interests(listing_id)`
* `idx_interests_tenant` on `interests(tenant_id)`
* `idx_messages_interest` on `messages(interest_id)`

---

## ⚡ Setup & Installation

### Prerequisites
* Node.js v18 or later
* A PostgreSQL Database (e.g. from [Neon.tech](https://neon.tech/))

### 1. Database Setup (Neon/Supabase)
1. Register a free PostgreSQL instance on Neon or Supabase.
2. Create a project and retrieve the Database connection URL.
3. Replace the placeholder credentials in your connection string.

### 2. Backend Setup
```bash
cd backend
npm install
```
Create a `.env` file in the `backend` folder:
```env
PORT=4000
CLIENT_URL=http://localhost:5173
JWT_SECRET=your-extremely-long-secure-random-jwt-secret-string
JWT_EXPIRES_IN=7d
DATABASE_URL=postgresql://neondb_owner:xxxxxx@ep-xxxxxx.us-east-2.aws.neon.tech/neondb?sslmode=require

# Gemini AI Engine (optional - falls back to rules if empty)
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-1.5-flash
LLM_TIMEOUT_MS=8000

# Brevo SMTP Settings (optional - falls back to Ethereal logs if empty)
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=587
SMTP_USER=your_brevo_username
SMTP_PASS=your_brevo_password
SMTP_FROM="Rent & Flatmate Finder <no-reply@rentfinder.local>"

# Application Gates
HIGH_MATCH_THRESHOLD=80
```
Seed the database (runs migrations and creates the administrator account):
```bash
npm run seed
```
Start the development server:
```bash
npm run dev
```

### 3. Frontend Setup
```bash
cd ../frontend
npm install
```
Create a `.env` file in the `frontend` folder:
```env
VITE_API_URL=http://localhost:4000
```
Start the client application:
```bash
npm run dev
```
Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## 🚀 Production Deployment (Render)

### 1. Deploy the Backend (Web Service)
1. Create a **Web Service** on Render and connect your repository.
2. Set **Root Directory** to `backend`.
3. Set **Build Command** to `npm install`.
4. Set **Start Command** to `node src/index.js`.
5. Under **Environment**, add:
   * `DATABASE_URL` (PostgreSQL Connection String)
   * `JWT_SECRET` (A strong random string)
   * `CLIENT_URL` (The deployed frontend URL from step 2)
   * `ADMIN_EMAIL` & `ADMIN_PASSWORD` (Your production admin credentials)
   * Any optional keys (`GEMINI_API_KEY`, Brevo SMTP keys, etc.)

### 2. Deploy the Frontend (Static Site)
1. Create a **Static Site** on Render and connect your repository.
2. Set **Root Directory** to `frontend`.
3. Set **Build Command** to `npm run build`.
4. Set **Publish Directory** to `dist`.
5. Under **Environment**, add:
   * `VITE_API_URL` (The deployed backend URL from step 1)

---

## 🔑 Default Credentials

### Local Development
Running `npm run seed` sets up the following developer admin credentials:
* **Admin Login**: `admin@rentfinder.local` / `Admin@123`

### Production
For live services, customize your administrative credentials using Render environment settings:
* Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` to avoid default account exposure.

---

## 📡 API Reference

Base Endpoint: `/api`

### 1. Authentication
* `POST /auth/register` (Public): Create a user. Body: `{ name, email, password, role: 'tenant'|'owner' }`
* `POST /auth/login` (Public): Authenticate. Body: `{ email, password }`
* `GET /auth/me` (Auth): Fetch details of current session token.

### 2. Room Listings
* `POST /listings` (Auth, Owner): Create a listing. Body: `{ title, location, rent, available_from, room_type, furnishing, photos, description }`
* `GET /listings/mine` (Auth, Owner): List owned rooms.
* `GET /listings` (Auth): Fetch active rooms. Filters supported: `?location=x&minBudget=y&maxBudget=z`. Ranked dynamically by compatibility score if the user is a tenant with a profile.
* `GET /listings/:id` (Auth): Single room details.
* `PATCH /listings/:id` (Auth, Owner): Update room details (can set `status: 'filled'`).
* `DELETE /listings/:id` (Auth, Owner): Remove room listing.

### 3. Tenant Profiles
* `GET /tenant-profile` (Auth, Tenant): Fetch profile details.
* `PUT /tenant-profile` (Auth, Tenant): Save/update profile details. Invalidates cached matching scores.

### 4. Match Interests
* `POST /interests` (Auth, Tenant): Express interest in a listing. Body: `{ listing_id }`.
* `GET /interests` (Auth): List interest history (tenants see sent; owners see received).
* `PATCH /interests/:id` (Auth, Owner): Accept or decline an interest. Body: `{ status: 'accepted'|'declined' }`. Unlocks chat if accepted.

### 5. Chat History
* `GET /chat/:interestId/messages` (Auth): Fetch chat history. Available to matching participants once interest is marked `accepted`.

### 6. Admin Panel (Auth, Admin role)
* `GET /admin/users` / `DELETE /admin/users/:id`
* `GET /admin/listings` / `DELETE /admin/listings/:id`
* `GET /admin/activity` (Metrics, active user counts, listings status, and recent email logs).

---

## 🤖 AI Matching Prompt & I/O

The Gemini AI compatibility matching template is configured in `backend/src/services/llmScoring.js`:

### Prompt Template
```
Given this room listing: {listing_json} and this tenant profile: {tenant_profile_json},
compute a compatibility score from 0 to 100 based on budget and location match.
Also factor in move-in date proximity and room type/furnishing fit as secondary
signals. Return ONLY valid JSON with no markdown fences and no preamble, in
exactly this shape: { "score": number, "explanation": string }. The explanation
must be 1-2 concise sentences.
```

### Input Example
```json
{
  "listing": {
    "title": "Cosy studio flat in Bandra",
    "location": "Bandra, Mumbai",
    "rent": 25000,
    "room_type": "studio",
    "furnishing": "furnished",
    "available_from": "2026-08-01"
  },
  "tenant": {
    "preferred_location": "Bandra, Mumbai",
    "budget_min": 20000,
    "budget_max": 28000,
    "move_in_date": "2026-08-05"
  }
}
```

### Output Example (Gemini Engine)
```json
{
  "score": 94,
  "explanation": "Rent matches perfectly within the tenant's range. Location is identical and move-in dates align with only a 4-day gap."
}
```

### Output Example (Deterministic Rule-Based Fallback)
```json
{
  "score": 100,
  "explanation": "Rule-based estimate: location matches exactly; rent is within budget; move-in dates align closely."
}
```
