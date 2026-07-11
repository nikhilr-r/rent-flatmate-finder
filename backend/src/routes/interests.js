import { Router } from "express";
import { v4 as uuid } from "uuid";
import { db } from "../db/db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { getOrComputeScore } from "../services/matching.js";
import { notifyOwnerHighMatchInterest, notifyTenantInterestDecision } from "../services/email.js";

const router = Router();
const HIGH_MATCH_THRESHOLD = Number(process.env.HIGH_MATCH_THRESHOLD || 80);

// Tenant expresses interest in a listing
router.post("/", requireAuth, requireRole("tenant"), async (req, res) => {
  const { listing_id } = req.body;
  if (!listing_id) return res.status(400).json({ error: "listing_id is required" });

  try {
    const listing = await db.prepare("SELECT * FROM listings WHERE id = ?").get(listing_id);
    if (!listing || listing.status !== "active") {
      return res.status(404).json({ error: "Listing not available" });
    }

    const existing = await db
      .prepare("SELECT * FROM interests WHERE tenant_id = ? AND listing_id = ?")
      .get(req.user.id, listing_id);
    if (existing) return res.status(409).json({ error: "You already expressed interest in this listing" });

    const tenantProfile = await db
      .prepare("SELECT * FROM tenant_profiles WHERE user_id = ?")
      .get(req.user.id);
    if (!tenantProfile) {
      return res.status(400).json({ error: "Complete your tenant profile before expressing interest" });
    }

    const scoreRow = await getOrComputeScore(tenantProfile, listing);

    const id = uuid();
    await db.prepare(
      `INSERT INTO interests (id, tenant_id, listing_id, status, score_at_request) VALUES (?, ?, ?, 'pending', ?)`
    ).run(id, req.user.id, listing_id, scoreRow.score);

    // Notify the owner immediately; escalate subject/content when it's a strong match.
    const owner = await db.prepare("SELECT * FROM users WHERE id = ?").get(listing.owner_id);
    const tenant = await db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
    if (scoreRow.score >= HIGH_MATCH_THRESHOLD) {
      await notifyOwnerHighMatchInterest({
        owner,
        tenant,
        listing,
        score: scoreRow.score,
        explanation: scoreRow.explanation,
      });
    }

    const interest = await db.prepare("SELECT * FROM interests WHERE id = ?").get(id);
    const io = req.app.get("io");
    if (io) io.emit("interests_changed");
    res.status(201).json({ interest, score: scoreRow.score, explanation: scoreRow.explanation });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// List interests relevant to the current user (tenant sees their own; owner sees interests in their listings)
router.get("/", requireAuth, async (req, res) => {
  try {
    let rows;
    if (req.user.role === "tenant") {
      rows = await db
        .prepare(
          `SELECT i.*, l.title AS listing_title, l.location, l.rent, u.name AS owner_name
           FROM interests i
           JOIN listings l ON l.id = i.listing_id
           JOIN users u ON u.id = l.owner_id
           WHERE i.tenant_id = ? ORDER BY i.created_at DESC`
        )
        .all(req.user.id);
    } else if (req.user.role === "owner") {
      rows = await db
        .prepare(
          `SELECT i.*, l.title AS listing_title, l.location, l.rent, u.name AS tenant_name
           FROM interests i
           JOIN listings l ON l.id = i.listing_id
           JOIN users u ON u.id = i.tenant_id
           WHERE l.owner_id = ? ORDER BY i.created_at DESC`
        )
        .all(req.user.id);
    } else {
      rows = await db
        .prepare(
          `SELECT i.*, l.title AS listing_title FROM interests i JOIN listings l ON l.id = i.listing_id ORDER BY i.created_at DESC`
        )
        .all();
    }
    res.json({ interests: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Owner accepts/declines an interest request
router.patch("/:id", requireAuth, requireRole("owner"), async (req, res) => {
  const { status } = req.body;
  if (!["accepted", "declined"].includes(status)) {
    return res.status(400).json({ error: "status must be 'accepted' or 'declined'" });
  }

  try {
    const interest = await db.prepare("SELECT * FROM interests WHERE id = ?").get(req.params.id);
    if (!interest) return res.status(404).json({ error: "Interest not found" });

    const listing = await db.prepare("SELECT * FROM listings WHERE id = ?").get(interest.listing_id);
    if (listing.owner_id !== req.user.id) {
      return res.status(403).json({ error: "You do not own this listing" });
    }

    await db.prepare(`UPDATE interests SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
      status,
      req.params.id
    );

    const tenant = await db.prepare("SELECT * FROM users WHERE id = ?").get(interest.tenant_id);
    const owner = await db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
    await notifyTenantInterestDecision({ tenant, owner, listing, status });

    const updated = await db.prepare("SELECT * FROM interests WHERE id = ?").get(req.params.id);
    const io = req.app.get("io");
    if (io) io.emit("interests_changed");
    res.json({ interest: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
