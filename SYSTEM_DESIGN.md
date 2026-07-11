# System Design Write-Up

## System Architecture & Flow

### 1. Compatibility Scoring Flow
```mermaid
graph TD
    classDef primary fill:#f8fafc,stroke:#475569,stroke-width:2px;
    classDef accent fill:#f0fdf4,stroke:#16a34a,stroke-width:2px;
    classDef fallback fill:#fef2f2,stroke:#dc2626,stroke-width:2px;

    A["Browse Listings / Express Interest"]:::primary --> B{"Cache Hit?"}:::primary
    B -- "Yes (Cache Hit)" --> C["Return Cached Score & Explanation"]:::accent
    B -- "No (Cache Miss)" --> D{"Call Gemini API"}:::primary
    D -- "Success (< LLM_TIMEOUT)" --> E["Parse JSON {score, explanation}"]:::accent
    D -- "Error / Timeout / Invalid JSON" --> F["Deterministic Rule-Based Fallback"]:::fallback
    E --> G["Write to compatibility_scores (source: 'llm')"]:::accent
    F --> H["Write to compatibility_scores (source: 'rule-based')"]:::fallback
    G --> C
    H --> C
```

### 2. Interest Expression & Notification Gating
```mermaid
graph TD
    classDef primary fill:#f8fafc,stroke:#475569,stroke-width:2px;
    classDef accent fill:#f0fdf4,stroke:#16a34a,stroke-width:2px;
    classDef warn fill:#fff7ed,stroke:#ea580c,stroke-width:2px;

    I["Tenant Expresses Interest"]:::primary --> J["Snapshot compatibility score to interests.score_at_request"]:::primary
    J --> K{"Is score >= HIGH_MATCH_THRESHOLD (80)?"}:::primary
    K -- "No (< 80)" --> L["Silent creation (Pending status)"]:::accent
    K -- "Yes (>= 80)" --> M["Queue Email to Owner"]:::primary
    M --> N{"SMTP / Brevo Configured?"}:::primary
    N -- "Yes" --> O["Send Real Email via Brevo"]:::accent
    N -- "No" --> P["Generate local Ethereal preview link"]:::warn
    O --> Q["Log status to email_logs"]:::primary
    P --> Q
```

### 3. Owner Decision & Chat Activation
```mermaid
graph TD
    classDef primary fill:#f8fafc,stroke:#475569,stroke-width:2px;
    classDef accent fill:#f0fdf4,stroke:#16a34a,stroke-width:2px;
    classDef warn fill:#fff7ed,stroke:#ea580c,stroke-width:2px;

    R["Owner Decides (Accept/Decline)"]:::primary --> S["Update interest.status to accepted/declined"]:::primary
    S --> T["Send Notification Email to Tenant"]:::primary
    S --> U{"Is Status Accepted?"}:::primary
    U -- "Yes" --> V["Unlock Socket.IO Chat Room for ChatPage"]:::accent
    U -- "No" --> W["Keep Chat Locked"]:::warn
```

## Compatibility scoring design

Each tenant-listing pair gets exactly one cached row in `compatibility_scores`
(`UNIQUE(tenant_profile_id, listing_id)`). The score is computed lazily: the
first time a tenant browses a listing, or expresses interest in one, the
backend checks the cache; on a miss it calls the scoring service, writes the
result, and returns it. Every subsequent read — including re-ranking the
browse list, or an owner viewing the interest later — reads the cached row
instead of re-invoking the LLM. This keeps latency predictable (browse is one
SQLite query plus at most N cache-misses on first view) and keeps LLM spend
bounded to roughly one call per unique pair rather than per page view.

Because preferences change, the cache is explicitly invalidated rather than
time-expired: saving a tenant profile deletes all cached rows for that
`tenant_profile_id`; updating a listing deletes all rows for that
`listing_id`. Both invalidations are synchronous with the write that caused
them, so the next read always recomputes against current data — there is no
background job or TTL to reason about, and no risk of serving a stale score
silently.

The score is also snapshotted onto the `interests` row (`score_at_request`)
at the moment interest is expressed. This intentionally decouples "why did
the owner get notified" from "what is the score right now" — if the tenant
later edits their profile and their score for that listing changes, the
historical interest record and the email that was already sent stay
accurate to the moment the decision was made, which matters for an owner
auditing why they were contacted.

## LLM integration and fallback

`llmScoring.js` builds the exact prompt specified in the brief, sends it to
the Google Gemini API with a hard timeout (`LLM_TIMEOUT_MS`, default
8s via `AbortController`), and parses the response as strict JSON
(`{ score, explanation }`), rejecting anything that isn't a 0–100 number
plus a string. Any failure mode — missing API key, network error, non-2xx
response, timeout, or malformed/unparseable JSON — is caught by a single
try/catch in `computeCompatibility()` and falls through to a deterministic
rule-based scorer. This is a hard boundary: the caller (`matching.js`) never
sees an LLM error, only a `{ score, explanation, source }` object, and the
`source` field ("llm" vs "rule-based") is persisted so the discrepancy is
visible to anyone inspecting the data, without ever blocking the user flow.

The rule-based fallback is weighted 50% location (exact match, substring
match, or token overlap, in descending credit), 40% budget (within range,
below range as "good value", or up to 15% over range for partial credit),
and 10% move-in-date proximity (≤30 days full credit, ≤90 days partial).
This mirrors the two signals the brief calls out as primary (budget,
location) while remaining fully deterministic and explainable — the
generated explanation string enumerates exactly which sub-scores fired, so
it reads similarly to an LLM explanation without ever calling out to a
network.

## Chat implementation

Chat is Socket.IO rooms keyed by `interest_id`, gated on `interests.status
= 'accepted'`. The socket handshake carries the same JWT used for REST
calls (`socket.handshake.auth.token`), verified once via a `io.use()`
middleware so every event handler can trust `socket.user`. `join_room` and
`send_message` both re-check that the interest is accepted and that the
caller is either the tenant or the listing's owner before allowing the
action — authorization is enforced per-event, not just at connection time,
since a stale socket could otherwise outlive a status change.

Every message is written to the `messages` table *before* being broadcast
(`io.to(interestId).emit(...)`), so persistence never depends on delivery
succeeding, and a REST endpoint (`GET /chat/:interestId/messages`) serves
the same history for page reloads or clients that haven't opened a socket
yet. On `join_room`, the server replays full history via the ack callback,
so a newly connected client is caught up without a separate fetch race.

## Notification flow

Two email triggers, both fire-and-persist regardless of outcome:

1. **Owner, on interest creation** — only sent if
   `score_at_request >= HIGH_MATCH_THRESHOLD` (default 80), so owners aren't
   spammed for every low-quality lead; the email includes the score and
   explanation directly.
2. **Tenant, on owner decision** — sent for both `accepted` and `declined`
   so the tenant always hears back rather than being left in `pending` limbo.

`email.js` wraps every send in a try/catch and writes a row to `email_logs`
either way (`status: 'sent'|'failed'`), with the Ethereal preview URL
captured when using the dev fallback transport. Because the send is awaited
but its failure is swallowed, an SMTP outage degrades to "the notification
didn't go out" rather than "the accept/decline/interest API call itself
fails" — the core state transition (interest accepted, listing filled,
profile saved) always completes independently of the mail server, and the
admin dashboard's `email_logs` view gives operators visibility into any
delivery failures after the fact.
