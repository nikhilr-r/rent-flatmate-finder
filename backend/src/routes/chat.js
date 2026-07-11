import { Router } from "express";
import { db } from "../db/db.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

function assertParticipant(req, res, interest) {
  const listing = db.prepare("SELECT * FROM listings WHERE id = ?").get(interest.listing_id);
  const isTenant = req.user.id === interest.tenant_id;
  const isOwner = req.user.id === listing.owner_id;
  if (!isTenant && !isOwner && req.user.role !== "admin") {
    res.status(403).json({ error: "You are not part of this conversation" });
    return null;
  }
  return listing;
}

router.get("/:interestId/messages", requireAuth, (req, res) => {
  const interest = db.prepare("SELECT * FROM interests WHERE id = ?").get(req.params.interestId);
  if (!interest) return res.status(404).json({ error: "Conversation not found" });
  if (interest.status !== "accepted" && req.user.role !== "admin") {
    return res.status(403).json({ error: "Chat unlocks once the interest is accepted" });
  }
  if (!assertParticipant(req, res, interest)) return;

  const messages = db
    .prepare("SELECT * FROM messages WHERE interest_id = ? ORDER BY created_at ASC")
    .all(req.params.interestId);
  res.json({ messages, interest });
});

export default router;
