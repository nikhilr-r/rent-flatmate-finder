/**
 * Compatibility scoring service using Google Gemini API.
 *
 * Primary path: call the Gemini generateContent API with the tenant profile and
 * listing details, asking for a JSON { score, explanation } object.
 *
 * Fallback path: if the API key is missing, the request times out, the API
 * errors, or the response isn't parseable JSON in the expected shape, we
 * fall back to a deterministic rule-based scorer so the product never breaks.
 *
 * The caller is responsible for persisting the result (see routes that use
 * getOrComputeScore in services/matching.js) so this function is never
 * invoked more than once per tenant-profile/listing pair unless the cache
 * is explicitly invalidated.
 */

function buildPrompt(tenant, listing) {
  return `Given this room listing: ${JSON.stringify({
    title: listing.title,
    location: listing.location,
    rent: listing.rent,
    room_type: listing.room_type,
    furnishing: listing.furnishing,
    available_from: listing.available_from,
    description: listing.description,
  })} and this tenant profile: ${JSON.stringify({
    preferred_location: tenant.preferred_location,
    budget_min: tenant.budget_min,
    budget_max: tenant.budget_max,
    move_in_date: tenant.move_in_date,
    notes: tenant.notes,
  })}, compute a compatibility score from 0 to 100 based on budget and location match. Also factor in move-in date proximity and room type/furnishing fit as secondary signals. Return ONLY valid JSON in exactly this shape: { "score": number, "explanation": string }. The explanation must be 1-2 concise sentences.`;
}

async function callGemini(prompt) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("NO_API_KEY");

  const model = process.env.GEMINI_MODEL || "gemini-flash-latest";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    Number(process.env.LLM_TIMEOUT_MS || 20000)
  );

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: prompt
              }
            ]
          }
        ],
        generationConfig: {
          responseMimeType: "application/json"
        }
      }),
      signal: controller.signal,
    });

    if (!res.ok) throw new Error(`GEMINI_HTTP_${res.status}`);
    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error("EMPTY_GEMINI_RESPONSE");

    const cleaned = text.replace(/^```json\s*|```$/g, "").trim();
    const parsed = JSON.parse(cleaned);

    if (
      typeof parsed.score !== "number" ||
      parsed.score < 0 ||
      parsed.score > 100 ||
      typeof parsed.explanation !== "string"
    ) {
      throw new Error("MALFORMED_LLM_RESPONSE");
    }

    return {
      score: Math.round(parsed.score),
      explanation: parsed.explanation.trim(),
      source: "llm",
    };
  } finally {
    clearTimeout(timeout);
  }
}

/** Deterministic rule-based fallback. Weighted: 50% location, 40% budget, 10% move-in date. */
function ruleBasedScore(tenant, listing) {
  const reasons = [];
  let score = 0;

  // Location: exact/substring case-insensitive match scores full marks;
  // otherwise partial credit if either string shares a token (e.g. city/area name).
  const tenantLoc = tenant.preferred_location.trim().toLowerCase();
  const listingLoc = listing.location.trim().toLowerCase();
  let locationScore = 0;
  if (tenantLoc === listingLoc) {
    locationScore = 50;
    reasons.push("location matches exactly");
  } else if (listingLoc.includes(tenantLoc) || tenantLoc.includes(listingLoc)) {
    locationScore = 40;
    reasons.push("location is a close match");
  } else {
    const tenantTokens = new Set(tenantLoc.split(/[\s,]+/).filter(Boolean));
    const listingTokens = listingLoc.split(/[\s,]+/).filter(Boolean);
    const overlap = listingTokens.some((t) => tenantTokens.has(t));
    if (overlap) {
      locationScore = 25;
      reasons.push("location partially overlaps");
    } else {
      reasons.push("location does not match preference");
    }
  }
  score += locationScore;

  // Budget: rent within [min, max] is full marks; within 15% over max is partial credit.
  let budgetScore = 0;
  if (listing.rent >= tenant.budget_min && listing.rent <= tenant.budget_max) {
    budgetScore = 40;
    reasons.push("rent is within budget");
  } else if (listing.rent > tenant.budget_max && listing.rent <= tenant.budget_max * 1.15) {
    budgetScore = 20;
    reasons.push("rent is slightly above budget");
  } else if (listing.rent < tenant.budget_min) {
    budgetScore = 30;
    reasons.push("rent is below budget (good value)");
  } else {
    reasons.push("rent is well outside budget");
  }
  score += budgetScore;

  // Move-in date proximity (within 30 days = full marks, within 90 days = partial).
  let dateScore = 0;
  const days = Math.abs(
    (new Date(listing.available_from) - new Date(tenant.move_in_date)) / 86400000
  );
  if (Number.isFinite(days)) {
    if (days <= 30) {
      dateScore = 10;
      reasons.push("move-in dates align closely");
    } else if (days <= 90) {
      dateScore = 5;
      reasons.push("move-in dates are reasonably close");
    }
  }
  score += dateScore;

  return {
    score: Math.round(Math.min(100, score)),
    explanation:
      `Rule-based estimate: ${reasons.join("; ")}.`,
    source: "rule-based",
  };
}

export async function computeCompatibility(tenant, listing) {
  const prompt = buildPrompt(tenant, listing);
  const tenantId = tenant.id || tenant.user_id || "unknown";
  const listingId = listing.id || "unknown";

  console.log(`[llmScoring] Requesting Gemini AI compatibility score for Tenant Profile #${tenantId} and Listing #${listingId}...`);

  try {
    const result = await callGemini(prompt);
    console.log(`[llmScoring] Gemini AI scoring completed successfully. Score: ${result.score}/100. Explanation: "${result.explanation}"`);
    return result;
  } catch (err) {
    console.warn(`[llmScoring] Gemini AI request failed (reason: ${err.message}). Falling back to rule-based scoring...`);
    const fallback = ruleBasedScore(tenant, listing);
    console.log(`[llmScoring] Fallback rule-based score computed: ${fallback.score}/100. Explanation: "${fallback.explanation}"`);
    return fallback;
  }
}
