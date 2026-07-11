import { Router } from "express";
import { v4 as uuid } from "uuid";
import { db } from "../db/db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { invalidateForTenant } from "../services/matching.js";

const router = Router();

router.get("/", requireAuth, requireRole("tenant"), (req, res) => {
  const profile = db
    .prepare("SELECT * FROM tenant_profiles WHERE user_id = ?")
    .get(req.user.id);
  res.json({ profile: profile || null });
});

router.put("/", requireAuth, requireRole("tenant"), (req, res) => {
  const { preferred_location, budget_min, budget_max, move_in_date, notes = "" } = req.body;
  if (!preferred_location || budget_min == null || budget_max == null || !move_in_date) {
    return res.status(400).json({ error: "Missing required profile fields" });
  }
  if (Number(budget_min) > Number(budget_max)) {
    return res.status(400).json({ error: "budget_min cannot exceed budget_max" });
  }

  const existing = db
    .prepare("SELECT * FROM tenant_profiles WHERE user_id = ?")
    .get(req.user.id);

  if (existing) {
    db.prepare(
      `UPDATE tenant_profiles SET preferred_location = ?, budget_min = ?, budget_max = ?, move_in_date = ?, notes = ?, updated_at = datetime('now')
       WHERE user_id = ?`
    ).run(preferred_location, budget_min, budget_max, move_in_date, notes, req.user.id);
    // Preferences changed -> stale cached scores must be recomputed.
    invalidateForTenant(existing.id);
  } else {
    db.prepare(
      `INSERT INTO tenant_profiles (id, user_id, preferred_location, budget_min, budget_max, move_in_date, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(uuid(), req.user.id, preferred_location, budget_min, budget_max, move_in_date, notes);
  }

  const profile = db.prepare("SELECT * FROM tenant_profiles WHERE user_id = ?").get(req.user.id);
  res.json({ profile });
});

export default router;
