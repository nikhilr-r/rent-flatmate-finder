import "dotenv/config";
import express from "express";
import cors from "cors";
import http from "http";
import { Server } from "socket.io";

import authRoutes from "./routes/auth.js";
import listingsRoutes from "./routes/listings.js";
import tenantProfileRoutes from "./routes/tenantProfile.js";
import interestsRoutes from "./routes/interests.js";
import chatRoutes from "./routes/chat.js";
import adminRoutes from "./routes/admin.js";
import { attachChatSocket } from "./socket/chatSocket.js";
import "./db/db.js"; // ensure schema is created on boot

const app = express();
const clientUrl = process.env.CLIENT_URL || "http://localhost:5173";

app.use(cors({ origin: clientUrl, credentials: true }));
app.use(express.json({ limit: "10mb" }));

app.get("/api/health", (req, res) => res.json({ ok: true, service: "rent-flatmate-finder-api" }));

app.use("/api/auth", authRoutes);
app.use("/api/listings", listingsRoutes);
app.use("/api/tenant-profile", tenantProfileRoutes);
app.use("/api/interests", interestsRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/admin", adminRoutes);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: clientUrl, credentials: true } });
app.set("io", io);
attachChatSocket(io);

const port = process.env.PORT || 4000;
server.listen(port, () => {
  console.log(`API + WebSocket server listening on http://localhost:${port}`);
});
