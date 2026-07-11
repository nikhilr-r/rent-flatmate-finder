import pg from "pg";
const { Pool } = pg;

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error("FATAL: DATABASE_URL environment variable is not set!");
  process.exit(1);
}

export const pool = new Pool({
  connectionString,
  ssl: connectionString.includes("localhost") || connectionString.includes("127.0.0.1")
    ? false
    : { rejectUnauthorized: false }
});

// Helper to convert SQLite '?' to PostgreSQL '$1, $2, ...' and replace datetime('now')
function translateSql(sql) {
  let index = 1;
  return sql
    .replace(/datetime\('now'\)/gi, 'CURRENT_TIMESTAMP')
    .replace(/\?/g, () => `$${index++}`);
}

export const db = {
  // Compatibility with SQLite prepare
  prepare(sql) {
    const translated = translateSql(sql);
    return {
      async get(...params) {
        // Flatten params in case they are passed as an array inside another array
        const args = params.length === 1 && Array.isArray(params[0]) ? params[0] : params;
        const res = await pool.query(translated, args);
        return res.rows[0];
      },
      async all(...params) {
        const args = params.length === 1 && Array.isArray(params[0]) ? params[0] : params;
        const res = await pool.query(translated, args);
        return res.rows;
      },
      async run(...params) {
        const args = params.length === 1 && Array.isArray(params[0]) ? params[0] : params;
        const res = await pool.query(translated, args);
        return { changes: res.rowCount };
      }
    };
  },
  async exec(sql) {
    return pool.query(sql);
  }
};

// PostgreSQL Schema Definition
const schema = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('tenant','owner','admin')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS listings (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  location TEXT NOT NULL,
  rent INTEGER NOT NULL,
  available_from TEXT NOT NULL,
  room_type TEXT NOT NULL CHECK (room_type IN ('private','shared','studio','1bhk','2bhk','other')),
  furnishing TEXT NOT NULL CHECK (furnishing IN ('furnished','semi-furnished','unfurnished')),
  photos TEXT NOT NULL DEFAULT '[]',
  description TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','filled')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tenant_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  preferred_location TEXT NOT NULL,
  budget_min INTEGER NOT NULL,
  budget_max INTEGER NOT NULL,
  move_in_date TEXT NOT NULL,
  notes TEXT DEFAULT '',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS compatibility_scores (
  id TEXT PRIMARY KEY,
  tenant_profile_id TEXT NOT NULL REFERENCES tenant_profiles(id) ON DELETE CASCADE,
  listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  score INTEGER NOT NULL,
  explanation TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('llm','rule-based')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(tenant_profile_id, listing_id)
);

CREATE TABLE IF NOT EXISTS interests (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined')),
  score_at_request INTEGER,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(tenant_id, listing_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  interest_id TEXT NOT NULL REFERENCES interests(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS email_logs (
  id TEXT PRIMARY KEY,
  to_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  type TEXT NOT NULL,
  subject TEXT NOT NULL,
  preview_url TEXT,
  status TEXT NOT NULL DEFAULT 'sent',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_listings_status ON listings(status);
CREATE INDEX IF NOT EXISTS idx_listings_owner ON listings(owner_id);
CREATE INDEX IF NOT EXISTS idx_interests_listing ON interests(listing_id);
CREATE INDEX IF NOT EXISTS idx_interests_tenant ON interests(tenant_id);
CREATE INDEX IF NOT EXISTS idx_messages_interest ON messages(interest_id);
`;

// Initialize database schema (runs asynchronously on boot, errors will crash server to highlight issues)
pool.query(schema)
  .then(() => console.log("[db] PostgreSQL schema initialized successfully."))
  .catch((err) => {
    console.error("[db] Failed to initialize PostgreSQL schema:", err.message);
    process.exit(1);
  });

export default db;
