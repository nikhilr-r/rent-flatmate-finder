import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, getStoredToken } from "../api";
import { io } from "socket.io-client";
import { Users, Check, X, MessageSquare, Sparkles, MapPin } from "lucide-react";

const STATUS_TONE = { pending: "badge-brass", accepted: "badge-sage", declined: "badge-rust" };

export default function OwnerInterests() {
  const [interests, setInterests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    try {
      const { interests } = await api.listInterests();
      setInterests(interests);
    } catch (err) {
      console.error("Failed to load owner interests:", err);
      setError(err.message || "Failed to load interests.");
    }
  }

  useEffect(() => {
    load().finally(() => setLoading(false));

    const socket = io(api.API_URL, { auth: { token: getStoredToken() } });
    socket.on("interests_changed", () => {
      load();
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  async function decide(id, status) {
    try {
      setError("");
      await api.decideInterest(id, status);
      await load();
    } catch (err) {
      console.error("Failed to decide on interest:", err);
      setError(err.message || "Failed to update request status.");
    }
  }

  if (loading) return <div className="container">Loading…</div>;

  return (
    <div className="container" style={{ maxWidth: 840 }}>
      <div style={{ marginBottom: 28 }}>
        <h2>Interest requests</h2>
        <p className="muted">Review incoming requests from tenants, check matching compatibility, and accept to start chatting</p>
      </div>

      {error && <div className="error-text" style={{ marginBottom: 20, padding: 12, background: "rgba(239, 68, 68, 0.08)", borderRadius: 6 }}>{error}</div>}

      {interests.length === 0 ? (
        <div className="empty-state">
          <Users size={40} />
          <h3>No interest requests yet</h3>
          <p className="muted" style={{ marginTop: 8 }}>When tenants express interest in your rooms, they will appear here.</p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {interests.map((i) => (
            <div className="listing-row" key={i.id} style={{ alignItems: "center", padding: "20px 24px" }}>
              <div style={{ flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
                  <h3 style={{ fontSize: 18, margin: 0 }}>{i.tenant_name}</h3>
                  {i.score_at_request != null && i.score_at_request >= 80 && (
                    <span className="badge badge-sage" style={{ display: "inline-flex", gap: 4, padding: "2px 8px", fontSize: 10 }}>
                      <Sparkles size={10} />
                      Strong Match
                    </span>
                  )}
                </div>
                
                <p className="muted" style={{ marginBottom: 6 }}>
                  Interested in: <strong>{i.listing_title}</strong>
                </p>

                <div style={{ display: "flex", alignItems: "center", gap: 16, color: "var(--ink-soft)", fontSize: 13 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <MapPin size={13} style={{ color: "#94a3b8" }} />
                    <span>{i.location}</span>
                  </div>
                  {i.score_at_request != null && (
                    <span>
                      Compatibility score: <strong>{i.score_at_request}/100</strong>
                    </span>
                  )}
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span className={`badge ${STATUS_TONE[i.status]}`} style={{ textTransform: "capitalize", padding: "6px 12px" }}>
                  {i.status}
                </span>

                {i.status === "pending" && (
                  <div style={{ display: "flex", gap: 8 }}>
                    <button 
                      className="btn btn-success btn-sm" 
                      style={{ display: "inline-flex", gap: 4, padding: "8px 12px" }}
                      onClick={() => decide(i.id, "accepted")}
                    >
                      <Check size={14} />
                      Accept
                    </button>
                    <button 
                      className="btn btn-danger btn-sm" 
                      style={{ display: "inline-flex", gap: 4, padding: "8px 12px", background: "none", border: "1.5px solid var(--line)", color: "var(--rust)" }}
                      onClick={() => decide(i.id, "declined")}
                    >
                      <X size={14} />
                      Decline
                    </button>
                  </div>
                )}

                {i.status === "accepted" && (
                  <Link to={`/chat/${i.id}`} className="btn btn-primary btn-sm" style={{ display: "inline-flex", gap: 4, padding: "8px 14px" }}>
                    <MessageSquare size={14} />
                    Open Chat
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
