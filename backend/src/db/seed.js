import "dotenv/config";
import { v4 as uuid } from "uuid";
import bcrypt from "bcryptjs";
import { db, pool } from "./db.js";

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@rentfinder.local";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "Admin@123";

async function runSeed() {
  try {
    // Await briefly to ensure schema query has finished initializing
    await new Promise((resolve) => setTimeout(resolve, 500));

    const existing = await db.prepare("SELECT id FROM users WHERE email = ?").get(ADMIN_EMAIL);

    if (!existing) {
      const hash = bcrypt.hashSync(ADMIN_PASSWORD, 10);
      await db.prepare(
        `INSERT INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, 'admin')`
      ).run(uuid(), "Platform Admin", ADMIN_EMAIL, hash);
      console.log(`Seeded admin user -> email: ${ADMIN_EMAIL}  password: ${ADMIN_PASSWORD}`);
    } else {
      console.log("Admin user already exists, skipping seed.");
    }
  } catch (err) {
    console.error("Seeding failed:", err.message);
  } finally {
    await pool.end();
  }
}

runSeed();
