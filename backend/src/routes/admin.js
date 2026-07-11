import { Router } from "express";
import { db } from "../db/db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth, requireRole("admin"));

router.get("/users", async (req, res) => {
  try {
    const users = await db
      .prepare("SELECT id, name, email, role, created_at FROM users ORDER BY created_at DESC")
      .all();
    res.json({ users });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/users/:id", async (req, res) => {
  try {
    await db.prepare("DELETE FROM users WHERE id = ?").run(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/listings", async (req, res) => {
  try {
    const listings = await db
      .prepare(
        `SELECT l.*, u.name AS owner_name, u.email AS owner_email
         FROM listings l JOIN users u ON u.id = l.owner_id ORDER BY l.created_at DESC`
      )
      .all();
    res.json({ listings: listings.map((l) => ({ ...l, photos: JSON.parse(l.photos || "[]") })) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/listings/:id", async (req, res) => {
  try {
    await db.prepare("DELETE FROM listings WHERE id = ?").run(req.params.id);
    const io = req.app.get("io");
    if (io) io.emit("listings_changed");
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/activity", async (req, res) => {
  try {
    const [
      users, tenants, owners, listings, activeListings, filledListings,
      interests, acceptedInterests, messages, emailsSent
    ] = await Promise.all([
      db.prepare("SELECT COUNT(*) c FROM users").get(),
      db.prepare("SELECT COUNT(*) c FROM users WHERE role='tenant'").get(),
      db.prepare("SELECT COUNT(*) c FROM users WHERE role='owner'").get(),
      db.prepare("SELECT COUNT(*) c FROM listings").get(),
      db.prepare("SELECT COUNT(*) c FROM listings WHERE status='active'").get(),
      db.prepare("SELECT COUNT(*) c FROM listings WHERE status='filled'").get(),
      db.prepare("SELECT COUNT(*) c FROM interests").get(),
      db.prepare("SELECT COUNT(*) c FROM interests WHERE status='accepted'").get(),
      db.prepare("SELECT COUNT(*) c FROM messages").get(),
      db.prepare("SELECT COUNT(*) c FROM email_logs WHERE status='sent'").get(),
    ]);

    const counts = {
      users: Number(users?.c || 0),
      tenants: Number(tenants?.c || 0),
      owners: Number(owners?.c || 0),
      listings: Number(listings?.c || 0),
      activeListings: Number(activeListings?.c || 0),
      filledListings: Number(filledListings?.c || 0),
      interests: Number(interests?.c || 0),
      acceptedInterests: Number(acceptedInterests?.c || 0),
      messages: Number(messages?.c || 0),
      emailsSent: Number(emailsSent?.c || 0),
    };

    const recentInterests = await db
      .prepare(
        `SELECT i.id, i.status, i.score_at_request, i.created_at, l.title AS listing_title, t.name AS tenant_name
         FROM interests i
         JOIN listings l ON l.id = i.listing_id
         JOIN users t ON t.id = i.tenant_id
         ORDER BY i.created_at DESC LIMIT 20`
      )
      .all();

    const recentEmails = await db
      .prepare("SELECT type, subject, status, created_at FROM email_logs ORDER BY created_at DESC LIMIT 20")
      .all();

    res.json({ counts, recentInterests, recentEmails });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
