import { v4 as uuid } from "uuid";
import { db } from "../db/db.js";
import { verifyToken } from "../middleware/auth.js";

/**
 * Chat rooms are keyed by interest_id. A user may only join a room if they
 * are the tenant or owner on that interest AND the interest status is
 * 'accepted'. Messages are persisted to the `messages` table before being
 * broadcast, so history survives reconnects and page reloads.
 */
export function attachChatSocket(io) {
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    const payload = token && verifyToken(token);
    if (!payload) return next(new Error("Unauthorized"));
    socket.user = payload;
    next();
  });

  io.on("connection", (socket) => {
    socket.on("join_room", async (interestId, ack) => {
      try {
        const interest = await db.prepare("SELECT * FROM interests WHERE id = ?").get(interestId);
        if (!interest) return ack?.({ ok: false, error: "Conversation not found" });
        if (interest.status !== "accepted") {
          return ack?.({ ok: false, error: "Chat unlocks once the interest is accepted" });
        }

        const listing = await db.prepare("SELECT * FROM listings WHERE id = ?").get(interest.listing_id);
        const isParticipant =
          socket.user.id === interest.tenant_id || socket.user.id === listing.owner_id;
        if (!isParticipant) return ack?.({ ok: false, error: "Not a participant" });

        socket.join(interestId);
        const history = await db
          .prepare("SELECT * FROM messages WHERE interest_id = ? ORDER BY created_at ASC")
          .all(interestId);
        ack?.({ ok: true, history });
      } catch (err) {
        ack?.({ ok: false, error: err.message });
      }
    });

    socket.on("send_message", async (payload, ack) => {
      const { interestId, content } = payload || {};
      if (!interestId || !content?.trim()) {
        return ack?.({ ok: false, error: "interestId and content are required" });
      }

      try {
        const interest = await db.prepare("SELECT * FROM interests WHERE id = ?").get(interestId);
        if (!interest || interest.status !== "accepted") {
          return ack?.({ ok: false, error: "Chat is not available for this conversation" });
        }
        const listing = await db.prepare("SELECT * FROM listings WHERE id = ?").get(interest.listing_id);
        const isParticipant =
          socket.user.id === interest.tenant_id || socket.user.id === listing.owner_id;
        if (!isParticipant) return ack?.({ ok: false, error: "Not a participant" });

        const id = uuid();
        await db.prepare(
          `INSERT INTO messages (id, interest_id, sender_id, content) VALUES (?, ?, ?, ?)`
        ).run(id, interestId, socket.user.id, content.trim());

        const message = await db.prepare("SELECT * FROM messages WHERE id = ?").get(id);
        io.to(interestId).emit("new_message", message);
        ack?.({ ok: true, message });
      } catch (err) {
        ack?.({ ok: false, error: err.message });
      }
    });

    socket.on("typing", ({ interestId, isTyping }) => {
      if (!interestId) return;
      socket.to(interestId).emit("peer_typing", { userId: socket.user.id, isTyping });
    });
  });
}
