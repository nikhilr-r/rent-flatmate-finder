import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, getStoredToken } from "../api";
import { io } from "socket.io-client";
import { MessageSquare, MapPin, Heart, Sparkles } from "lucide-react";

const STATUS_TONE = { pending: "badge-brass", accepted: "badge-sage", declined: "badge-rust" };

export default function TenantInterests() {
  const [interests, setInterests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    try {
      const { interests } = await api.listInterests();
      setInterests(interests);
    } catch (err) {
      console.error("Failed to load tenant interests:", err);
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

  if (loading) return <div className="container">Loading…</div>;

  return (
    <div className="container" style={{ maxWidth: 800 }}>
      <div style={{ marginBottom: 28 }}>
        <h2>My interest requests</h2>
        <p className="muted">Track response statuses and chat with flat owners who accepted your requests</p>
      </div>

      {error && <div className="error-text" style={{ marginBottom: 20, padding: 12, background: "rgba(239, 68, 68, 0.08)", borderRadius: 6 }}>{error}</div>}

      {interests.length === 0 ? (
        <div className="empty-state">
          <Heart size={40} />
          <h3>No requests sent</h3>
          <p className="muted" style={{ marginTop: 8 }}>Browse listings and express interest to see them listed here.</p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {interests.map((i) => (
            <div className="listing-row" key={i.id} style={{ alignItems: "center", padding: "20px 24px" }}>
              <div style={{ flex: 1 }}>
                <h3 style={{ fontSize: 18, marginBottom: 4 }}>{i.listing_title}</h3>
                
                <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap", marginBottom: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 4, color: "var(--ink-soft)", fontSize: 13 }}>
                    <MapPin size={13} style={{ color: "#94a3b8" }} />
                    <span>{i.location}</span>
                  </div>
                  <span style={{ fontSize: 13, color: "var(--ink-soft)" }}>
                    Rent: <strong>₹{i.rent.toLocaleString("en-IN")}/mo</strong>
                  </span>
                  <span style={{ fontSize: 13, color: "var(--ink-soft)" }}>
                    Owner: <strong>{i.owner_name}</strong>
                  </span>
                </div>

                {i.score_at_request != null && (
                  <div style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, background: "#f1f5f9", padding: "3px 8px", borderRadius: 4, color: "var(--ink-soft)" }}>
                    <Sparkles size={11} style={{ color: "var(--sage)" }} />
                    <span>Match score at request: <strong>{i.score_at_request}%</strong></span>
                  </div>
                )}
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <span className={`badge ${STATUS_TONE[i.status]}`} style={{ textTransform: "capitalize", padding: "6px 12px" }}>
                  {i.status}
                </span>
                
                {i.status === "accepted" && (
                  <Link to={`/chat/${i.id}`} className="btn btn-success btn-sm" style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 14px" }}>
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
