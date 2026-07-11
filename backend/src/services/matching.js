import { v4 as uuid } from "uuid";
import { db } from "../db/db.js";
import { computeCompatibility } from "./llmScoring.js";

/**
 * Returns the cached compatibility score for a (tenant_profile, listing) pair,
 * computing and persisting it on first request. Never recomputes on every
 * request - only when no cache row exists (cache is invalidated explicitly
 * when a tenant profile or listing is updated, see invalidateForTenant /
 * invalidateForListing below).
 */
export async function getOrComputeScore(tenantProfile, listing) {
  const existing = await db
    .prepare(
      `SELECT * FROM compatibility_scores WHERE tenant_profile_id = ? AND listing_id = ?`
    )
    .get(tenantProfile.id, listing.id);

  if (existing) return existing;

  const result = await computeCompatibility(tenantProfile, listing);
  const id = uuid();

  await db.prepare(
    `INSERT INTO compatibility_scores (id, tenant_profile_id, listing_id, score, explanation, source)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, tenantProfile.id, listing.id, result.score, result.explanation, result.source);

  return db.prepare(`SELECT * FROM compatibility_scores WHERE id = ?`).get(id);
}

export async function invalidateForTenant(tenantProfileId) {
  await db.prepare(`DELETE FROM compatibility_scores WHERE tenant_profile_id = ?`).run(
    tenantProfileId
  );
}

export async function invalidateForListing(listingId) {
  await db.prepare(`DELETE FROM compatibility_scores WHERE listing_id = ?`).run(listingId);
}
