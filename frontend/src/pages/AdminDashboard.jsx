import { useEffect, useState } from "react";
import { api, getStoredToken } from "../api";
import { io } from "socket.io-client";
import { Shield, Users, Home, Heart, Mail, Trash2 } from "lucide-react";

export default function AdminDashboard() {
  const [tab, setTab] = useState("activity");
  const [activity, setActivity] = useState(null);
  const [users, setUsers] = useState([]);
  const [listings, setListings] = useState([]);

  useEffect(() => {
    function load() {
      api.adminActivity().then(setActivity);
      api.adminUsers().then(({ users }) => setUsers(users));
      api.adminListings().then(({ listings }) => setListings(listings));
    }
    load();

    const socket = io(api.API_URL, { auth: { token: getStoredToken() } });
    socket.on("listings_changed", () => {
      load();
    });
    socket.on("interests_changed", () => {
      load();
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  async function deleteUser(id) {
    if (!confirm("Remove this user and all their data?")) return;
    await api.adminDeleteUser(id);
    setUsers((u) => u.filter((x) => x.id !== id));
  }

  async function deleteListing(id) {
    if (!confirm("Remove this listing?")) return;
    await api.adminDeleteListing(id);
    setListings((l) => l.filter((x) => x.id !== id));
  }

  // Get specific icons for KPI metrics
  const getKpiIcon = (key) => {
    switch(key) {
      case "totalUsers": return <Users size={22} style={{ color: "var(--sage)" }} />;
      case "totalListings": return <Home size={22} style={{ color: "var(--brass)" }} />;
      case "totalInterests": return <Heart size={22} style={{ color: "var(--rust)" }} />;
      case "emailsSent": return <Mail size={22} style={{ color: "#3b82f6" }} />;
      default: return <Shield size={22} />;
    }
  };

  const formatKpiLabel = (key) => {
    switch(key) {
      case "totalUsers": return "Total Users";
      case "totalListings": return "Total Listings";
      case "totalInterests": return "Match Requests";
      case "emailsSent": return "Emails Sent";
      default: return key.replace(/([A-Z])/g, " $1");
    }
  };

  return (
    <div className="container">
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 28 }}>
        <div style={{ display: "flex", width: 44, height: 44, borderRadius: 12, background: "rgba(15, 23, 42, 0.08)", color: "var(--ink)", alignItems: "center", justifyItems: "center", justifyContent: "center" }}>
          <Shield size={24} />
        </div>
        <div>
          <h2 style={{ margin: 0 }}>Admin Control Panel</h2>
          <p className="muted">Monitor platform performance, user registrations, and listings</p>
        </div>
      </div>

      <div className="tabbar">
        {["activity", "users", "listings"].map((t) => (
          <button key={t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>
            {t[0].toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      {tab === "activity" && activity && (
        <>
          {/* Key Metric KPIs */}
          <div className="stat-grid">
            {Object.entries(activity.counts).map(([k, v]) => (
              <div className="stat-card" key={k} style={{ display: "flex", flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <div>
                  <div className="num">{v}</div>
                  <div className="label" style={{ marginTop: 4 }}>{formatKpiLabel(k)}</div>
                </div>
                <div style={{ width: 44, height: 44, borderRadius: 8, background: "#f8fafc", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {getKpiIcon(k)}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-2" style={{ gap: 24 }}>
            {/* Recent Match Requests table */}
            <div className="card" style={{ padding: 24 }}>
              <h3 style={{ marginBottom: 16, fontSize: 18 }}>Recent Match Requests</h3>
              <div className="table-responsive">
                <table>
                  <thead>
                    <tr>
                      <th>Tenant</th>
                      <th>Listing</th>
                      <th>Score</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activity.recentInterests.map((i) => (
                      <tr key={i.id}>
                        <td><strong>{i.tenant_name}</strong></td>
                        <td>{i.listing_title}</td>
                        <td>
                          <span className={`badge ${i.score_at_request >= 80 ? 'badge-sage' : i.score_at_request >= 50 ? 'badge-brass' : 'badge-rust'}`}>
                            {i.score_at_request}%
                          </span>
                        </td>
                        <td>
                          <span style={{ textTransform: "capitalize", fontWeight: 600, fontSize: 13, color: i.status === 'accepted' ? 'var(--sage)' : i.status === 'declined' ? 'var(--rust)' : 'var(--brass)' }}>
                            {i.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Recent System Emails table */}
            <div className="card" style={{ padding: 24 }}>
              <h3 style={{ marginBottom: 16, fontSize: 18 }}>System Emails</h3>
              <div className="table-responsive">
                <table>
                  <thead>
                    <tr>
                      <th>Type</th>
                      <th>Subject</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activity.recentEmails.map((e, idx) => (
                      <tr key={idx}>
                        <td style={{ textTransform: "capitalize", fontWeight: 600 }}>{e.type}</td>
                        <td>{e.subject}</td>
                        <td>
                          <span className="badge badge-sage">{e.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}

      {tab === "users" && (
        <div className="card" style={{ padding: 24 }}>
          <h3 style={{ marginBottom: 16, fontSize: 18 }}>User Accounts</h3>
          <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Joined Date</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td><strong>{u.name}</strong></td>
                    <td style={{ fontFamily: "monospace" }}>{u.email}</td>
                    <td>
                      <span className={`badge ${u.role === 'admin' ? 'badge-rust' : u.role === 'owner' ? 'badge-brass' : 'badge-sage'}`}>
                        {u.role}
                      </span>
                    </td>
                    <td>{new Date(u.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</td>
                    <td style={{ textAlign: "right" }}>
                      {u.role !== "admin" && (
                        <button 
                          className="btn btn-danger btn-sm" 
                          style={{ display: "inline-flex", gap: 4, padding: "6px 10px", fontSize: 12 }} 
                          onClick={() => deleteUser(u.id)}
                        >
                          <Trash2 size={12} />
                          Remove
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "listings" && (
        <div className="card" style={{ padding: 24 }}>
          <h3 style={{ marginBottom: 16, fontSize: 18 }}>Active Room Listings</h3>
          <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Room Title</th>
                  <th>Owner</th>
                  <th>Location</th>
                  <th>Monthly Rent</th>
                  <th>Status</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {listings.map((l) => (
                  <tr key={l.id}>
                    <td><strong>{l.title}</strong></td>
                    <td>{l.owner_name}</td>
                    <td>{l.location}</td>
                    <td><strong>₹{l.rent.toLocaleString("en-IN")}</strong></td>
                    <td>
                      <span className={`badge ${l.status === 'active' ? 'badge-sage' : 'badge-muted'}`}>
                        {l.status}
                      </span>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <button 
                        className="btn btn-danger btn-sm" 
                        style={{ display: "inline-flex", gap: 4, padding: "6px 10px", fontSize: 12 }} 
                        onClick={() => deleteListing(l.id)}
                      >
                        <Trash2 size={12} />
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
