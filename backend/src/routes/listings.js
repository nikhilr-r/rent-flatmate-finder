import { Router } from "express";
import { v4 as uuid } from "uuid";
import { db } from "../db/db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { getOrComputeScore, invalidateForListing } from "../services/matching.js";

const router = Router();

// Owner: create a listing
router.post("/", requireAuth, requireRole("owner"), async (req, res) => {
  const {
    title,
    location,
    rent,
    available_from,
    room_type,
    furnishing,
    photos = [],
    description = "",
  } = req.body;

  if (!title || !location || !rent || !available_from || !room_type || !furnishing) {
    return res.status(400).json({ error: "Missing required listing fields" });
  }

  const id = uuid();
  try {
    await db.prepare(
      `INSERT INTO listings (id, owner_id, title, location, rent, available_from, room_type, furnishing, photos, description)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user.id,
      title,
      location,
      rent,
      available_from,
      room_type,
      furnishing,
      JSON.stringify(photos),
      description
    );

    const listing = await db.prepare("SELECT * FROM listings WHERE id = ?").get(id);
    const io = req.app.get("io");
    if (io) io.emit("listings_changed");
    res.status(201).json({ listing: serializeListing(listing) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Owner: list own listings
router.get("/mine", requireAuth, requireRole("owner"), async (req, res) => {
  try {
    const listings = await db
      .prepare("SELECT * FROM listings WHERE owner_id = ? ORDER BY created_at DESC")
      .all(req.user.id);
    res.json({ listings: listings.map(serializeListing) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Browse + filter + rank (tenant-facing, but open to any authenticated user)
router.get("/", requireAuth, async (req, res) => {
  const { location, minBudget, maxBudget } = req.query;

  let query = "SELECT * FROM listings WHERE status = 'active'";
  const params = [];
  if (location) {
    query += " AND location LIKE ?";
    params.push(`%${location}%`);
  }
  if (minBudget) {
    query += " AND rent >= ?";
    params.push(Number(minBudget));
  }
  if (maxBudget) {
    query += " AND rent <= ?";
    params.push(Number(maxBudget));
  }
  query += " ORDER BY created_at DESC";

  try {
    const listings = await db.prepare(query).all(...params);

    // If the requester is a tenant with a saved profile, rank by AI compatibility score.
    let tenantProfile = null;
    if (req.user.role === "tenant") {
      tenantProfile = await db
        .prepare("SELECT * FROM tenant_profiles WHERE user_id = ?")
        .get(req.user.id);
    }

    const rawInterests = await db.prepare("SELECT listing_id FROM interests WHERE tenant_id = ?")
      .all(req.user.id);
    const expressedListingIds = new Set(rawInterests.map((row) => row.listing_id));

    if (!tenantProfile) {
      return res.json({
        listings: listings.map((l) => ({
          ...serializeListing(l),
          score: null,
          hasExpressedInterest: expressedListingIds.has(l.id),
        })),
      });
    }

    const withScores = await Promise.all(
      listings.map(async (listing) => {
        const scoreRow = await getOrComputeScore(tenantProfile, listing);
        return {
          ...serializeListing(listing),
          score: scoreRow.score,
          explanation: scoreRow.explanation,
          scoreSource: scoreRow.source,
          hasExpressedInterest: expressedListingIds.has(listing.id),
        };
      })
    );

    withScores.sort((a, b) => b.score - a.score);
    res.json({ listings: withScores });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/:id", requireAuth, async (req, res) => {
  try {
    const listing = await db.prepare("SELECT * FROM listings WHERE id = ?").get(req.params.id);
    if (!listing) return res.status(404).json({ error: "Listing not found" });
    res.json({ listing: serializeListing(listing) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Owner: update listing (including marking as filled)
router.patch("/:id", requireAuth, requireRole("owner"), async (req, res) => {
  try {
    const listing = await db.prepare("SELECT * FROM listings WHERE id = ?").get(req.params.id);
    if (!listing) return res.status(404).json({ error: "Listing not found" });
    if (listing.owner_id !== req.user.id) {
      return res.status(403).json({ error: "You do not own this listing" });
    }

    const allowed = [
      "title",
      "location",
      "rent",
      "available_from",
      "room_type",
      "furnishing",
      "photos",
      "description",
      "status",
    ];
    const updates = [];
    const params = [];
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        updates.push(`${key} = ?`);
        params.push(key === "photos" ? JSON.stringify(req.body[key]) : req.body[key]);
      }
    }
    if (updates.length === 0) return res.status(400).json({ error: "No valid fields to update" });

    updates.push("updated_at = datetime('now')");
    params.push(req.params.id);
    await db.prepare(`UPDATE listings SET ${updates.join(", ")} WHERE id = ?`).run(...params);

    // Any material change invalidates cached scores so they get recomputed fresh.
    await invalidateForListing(req.params.id);

    const updated = await db.prepare("SELECT * FROM listings WHERE id = ?").get(req.params.id);
    const io = req.app.get("io");
    if (io) io.emit("listings_changed");
    res.json({ listing: serializeListing(updated) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Owner: delete listing
router.delete("/:id", requireAuth, requireRole("owner"), async (req, res) => {
  try {
    const listing = await db.prepare("SELECT * FROM listings WHERE id = ?").get(req.params.id);
    if (!listing) return res.status(404).json({ error: "Listing not found" });
    if (listing.owner_id !== req.user.id) {
      return res.status(403).json({ error: "You do not own this listing" });
    }

    await db.prepare("DELETE FROM compatibility_scores WHERE listing_id = ?").run(req.params.id);
    await db.prepare("DELETE FROM interests WHERE listing_id = ?").run(req.params.id);
    await db.prepare("DELETE FROM listings WHERE id = ?").run(req.params.id);

    const io2 = req.app.get("io");
    if (io2) io2.emit("listings_changed");
    res.json({ success: true, message: "Listing deleted successfully" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function serializeListing(listing) {
  return { ...listing, photos: JSON.parse(listing.photos || "[]") };
}

export default router;
