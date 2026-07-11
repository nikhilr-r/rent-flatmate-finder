import { useEffect, useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { io } from "socket.io-client";
import { api, getStoredToken } from "../api";
import { useAuth } from "../context/AuthContext.jsx";
import { Send, ArrowLeft, MessageSquare } from "lucide-react";

export default function ChatPage() {
  const { interestId } = useParams();
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState("connecting");
  const [error, setError] = useState("");
  const [listingTitle, setListingTitle] = useState("");
  const [partnerName, setPartnerName] = useState("");
  const socketRef = useRef(null);
  const scrollRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    // Fetch conversation details first to know who we are chatting with
    api.listInterests()
      .then(({ interests }) => {
        const currentInterest = interests.find(i => String(i.id) === String(interestId));
        if (currentInterest && !cancelled) {
          setListingTitle(currentInterest.listing_title);
          // If current user is owner, the partner is the tenant, and vice versa
          setPartnerName(user.role === "owner" ? currentInterest.tenant_name : currentInterest.owner_name);
        }
      })
      .catch(console.error);

    api
      .getMessages(interestId)
      .then(({ messages }) => {
        if (!cancelled) setMessages(messages);
      })
      .catch((err) => setError(err.message));

    const socket = io(api.API_URL, { auth: { token: getStoredToken() } });
    socketRef.current = socket;

    socket.on("connect", () => {
      socket.emit("join_room", interestId, (res) => {
        if (res.ok) {
          setStatus("connected");
          if (res.history) setMessages(res.history);
        } else {
          setStatus("error");
          setError(res.error);
        }
      });
    });

    socket.on("new_message", (msg) => {
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    });

    socket.on("connect_error", () => setStatus("error"));

    return () => {
      cancelled = true;
      socket.disconnect();
    };
  }, [interestId, user.role]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages]);

  function send(e) {
    e.preventDefault();
    if (!draft.trim() || !socketRef.current) return;
    socketRef.current.emit("send_message", { interestId, content: draft }, (ack) => {
      if (!ack.ok) setError(ack.error);
    });
    setDraft("");
  }

  return (
    <div className="container" style={{ maxWidth: 760 }}>
      {/* Back to list Link */}
      <div style={{ marginBottom: 16 }}>
        <Link 
          to={user.role === "owner" ? "/owner/interests" : "/interests"} 
          style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 14, color: "var(--ink-soft)", fontWeight: 550 }}
        >
          <ArrowLeft size={16} />
          Back to requests
        </Link>
      </div>

      <div className="chat-wrap">
        {/* Modern Chat Header */}
        <div className="chat-header">
          <div style={{ display: "flex", width: 40, height: 40, borderRadius: 20, background: "rgba(13, 148, 136, 0.1)", color: "var(--sage)", alignItems: "center", justifyContent: "center" }}>
            <MessageSquare size={20} />
          </div>
          <div style={{ flex: 1 }}>
            <h3 style={{ fontSize: 16, margin: 0, fontWeight: 700 }}>
              {partnerName || "Chat Partner"}
            </h3>
            <span style={{ fontSize: 12, color: "var(--ink-soft)" }}>
              Room: {listingTitle || "Room listing"}
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div className={`status-dot ${status === "connected" ? "online" : "offline"}`} />
            <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ink-soft)" }}>
              {status === "connected" ? "Live" : status === "connecting" ? "Connecting…" : "Offline"}
            </span>
          </div>
        </div>

        {error && (
          <div style={{ padding: "8px 24px", background: "var(--rust-soft)", color: "var(--rust)", fontSize: 13, borderBottom: "1px solid var(--line)" }}>
            {error}
          </div>
        )}

        {/* Message Panel */}
        <div className="chat-messages" ref={scrollRef}>
          {messages.length === 0 ? (
            <div style={{ textAlign: "center", margin: "auto", color: "#94a3b8", display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
              <MessageSquare size={32} />
              <p className="muted">No messages yet — say hello to start the conversation!</p>
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className={`chat-bubble ${m.sender_id === user.id ? "mine" : "theirs"}`}>
                {m.content}
              </div>
            ))
          )}
        </div>

        {/* Messaging Input */}
        <form className="chat-input-row" onSubmit={send}>
          <input
            placeholder="Type your message here…"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={status !== "connected"}
          />
          <button 
            className="btn btn-success" 
            style={{ padding: "0 20px", height: 46 }}
            disabled={status !== "connected" || !draft.trim()}
          >
            <Send size={16} />
          </button>
        </form>
      </div>
    </div>
  );
}
