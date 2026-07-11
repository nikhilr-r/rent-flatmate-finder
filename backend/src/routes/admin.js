import { Router } from "express";
import { db } from "../db/db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth, requireRole("admin"));

router.get("/users", (req, res) => {
  const users = db
    .prepare("SELECT id, name, email, role, created_at FROM users ORDER BY created_at DESC")
    .all();
  res.json({ users });
});

router.delete("/users/:id", (req, res) => {
  db.prepare("DELETE FROM users WHERE id = ?").run(req.params.id);
  res.json({ ok: true });
});

router.get("/listings", (req, res) => {
  const listings = db
    .prepare(
      `SELECT l.*, u.name AS owner_name, u.email AS owner_email
       FROM listings l JOIN users u ON u.id = l.owner_id ORDER BY l.created_at DESC`
    )
    .all();
  res.json({ listings: listings.map((l) => ({ ...l, photos: JSON.parse(l.photos || "[]") })) });
});

router.delete("/listings/:id", (req, res) => {
  db.prepare("DELETE FROM listings WHERE id = ?").run(req.params.id);
  const io = req.app.get("io");
  if (io) io.emit("listings_changed");
  res.json({ ok: true });
});

router.get("/activity", (req, res) => {
  const counts = {
    users: db.prepare("SELECT COUNT(*) c FROM users").get().c,
    tenants: db.prepare("SELECT COUNT(*) c FROM users WHERE role='tenant'").get().c,
    owners: db.prepare("SELECT COUNT(*) c FROM users WHERE role='owner'").get().c,
    listings: db.prepare("SELECT COUNT(*) c FROM listings").get().c,
    activeListings: db.prepare("SELECT COUNT(*) c FROM listings WHERE status='active'").get().c,
    filledListings: db.prepare("SELECT COUNT(*) c FROM listings WHERE status='filled'").get().c,
    interests: db.prepare("SELECT COUNT(*) c FROM interests").get().c,
    acceptedInterests: db.prepare("SELECT COUNT(*) c FROM interests WHERE status='accepted'").get().c,
    messages: db.prepare("SELECT COUNT(*) c FROM messages").get().c,
    emailsSent: db.prepare("SELECT COUNT(*) c FROM email_logs WHERE status='sent'").get().c,
  };

  const recentInterests = db
    .prepare(
      `SELECT i.id, i.status, i.score_at_request, i.created_at, l.title AS listing_title, t.name AS tenant_name
       FROM interests i
       JOIN listings l ON l.id = i.listing_id
       JOIN users t ON t.id = i.tenant_id
       ORDER BY i.created_at DESC LIMIT 20`
    )
    .all();

  const recentEmails = db
    .prepare("SELECT type, subject, status, created_at FROM email_logs ORDER BY created_at DESC LIMIT 20")
    .all();

  res.json({ counts, recentInterests, recentEmails });
});

export default router;
