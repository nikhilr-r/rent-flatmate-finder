import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, getStoredToken } from "../api";
import { io } from "socket.io-client";
import ScoreBadge from "../components/ScoreBadge.jsx";
import { Search, MapPin, IndianRupee, Calendar, SlidersHorizontal, Sparkles, AlertCircle, Home } from "lucide-react";

export default function TenantBrowse() {
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ location: "", minBudget: "", maxBudget: "" });
  const [interestState, setInterestState] = useState({}); // listingId -> 'sent' | 'error'
  const [hasProfile, setHasProfile] = useState(true);

  async function load(f = filters) {
    setLoading(true);
    const params = {};
    if (f.location) params.location = f.location;
    if (f.minBudget) params.minBudget = f.minBudget;
    if (f.maxBudget) params.maxBudget = f.maxBudget;
    const { listings } = await api.browseListings(params);
    setListings(listings);
    setHasProfile(listings.length === 0 || listings[0].score !== null);
    setLoading(false);
  }

  useEffect(() => {
    api.getTenantProfile().then(({ profile }) => setHasProfile(!!profile));
    load();

    const socket = io(api.API_URL, { auth: { token: getStoredToken() } });
    socket.on("listings_changed", () => {
      load();
    });

    return () => {
      socket.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function expressInterest(listingId) {
    try {
      await api.expressInterest(listingId);
      setInterestState((s) => ({ ...s, [listingId]: "sent" }));
    } catch (err) {
      setInterestState((s) => ({ ...s, [listingId]: err.message }));
    }
  }

  return (
    <div className="container">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
        <div>
          <h2>Browse rooms</h2>
          <p className="muted">Find your next home and check your compatibility with flat owners</p>
        </div>
      </div>

      {!hasProfile && (
        <div className="match-banner" style={{ background: "var(--brass-soft)", borderColor: "rgba(194, 65, 12, 0.2)", color: "#c2410c", display: "flex", alignItems: "center", gap: 12 }}>
          <AlertCircle size={20} />
          <span>
            Complete your <Link to="/profile" style={{ color: "#c2410c", textDecoration: "underline", fontWeight: 700 }}>search profile</Link> to unlock AI compatibility scores and see personalized flatmate matches.
          </span>
        </div>
      )}

      {/* Modern Filter Card */}
      <form
        className="card"
        style={{ 
          display: "flex", 
          gap: 16, 
          alignItems: "flex-end", 
          marginBottom: 32, 
          flexWrap: "wrap",
          background: "#ffffff",
          padding: "20px 24px"
        }}
        onSubmit={(e) => {
          e.preventDefault();
          load();
        }}
      >
        <div className="field" style={{ marginBottom: 0, flex: 2, minWidth: 200 }}>
          <label className="flex-icon-wrapper">
            <MapPin size={13} />
            Location
          </label>
          <input 
            placeholder="e.g. Bandra, Mumbai" 
            value={filters.location} 
            onChange={(e) => setFilters({ ...filters, location: e.target.value })} 
          />
        </div>
        <div className="field" style={{ marginBottom: 0, flex: 1, minWidth: 120 }}>
          <label className="flex-icon-wrapper">
            <IndianRupee size={13} />
            Min Budget
          </label>
          <input 
            type="number" 
            placeholder="0"
            value={filters.minBudget} 
            onChange={(e) => setFilters({ ...filters, minBudget: e.target.value })} 
          />
        </div>
        <div className="field" style={{ marginBottom: 0, flex: 1, minWidth: 120 }}>
          <label className="flex-icon-wrapper">
            <IndianRupee size={13} />
            Max Budget
          </label>
          <input 
            type="number" 
            placeholder="No limit"
            value={filters.maxBudget} 
            onChange={(e) => setFilters({ ...filters, maxBudget: e.target.value })} 
          />
        </div>
        <button className="btn btn-secondary" style={{ display: "flex", gap: 6, height: 46 }}>
          <SlidersHorizontal size={16} />
          Filter
        </button>
      </form>

      {/* Listings Section */}
      {loading ? (
        <div style={{ textAlign: "center", padding: "60px 0" }}>
          <p className="muted">Searching listings…</p>
        </div>
      ) : listings.length === 0 ? (
        <div className="empty-state">
          <Search size={40} />
          <h3>No matches found</h3>
          <p className="muted" style={{ marginTop: 8 }}>Try widening your search area or adjusting your budget filters.</p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {listings.map((listing) => (
            <div className="listing-row" key={listing.id} style={{ display: "flex", gap: 20, alignItems: "stretch" }}>
              {/* Score Display */}
              <div style={{ marginRight: 8 }}>
                <ScoreBadge score={listing.score} explanation={listing.explanation} source={listing.scoreSource} />
              </div>

              {/* Photo Thumbnail */}
              {listing.photos && listing.photos.length > 0 ? (
                <div style={{ width: 140, height: 110, borderRadius: 8, overflow: "hidden", flexShrink: 0, border: "1.5px solid var(--line)" }}>
                  <img src={listing.photos[0]} alt={listing.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                </div>
              ) : (
                <div style={{ width: 140, height: 110, borderRadius: 8, flexShrink: 0, border: "1.5px solid var(--line)", background: "linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)", display: "flex", alignItems: "center", justifyContent: "center", color: "#cbd5e1" }}>
                  <Home size={28} />
                </div>
              )}
              
              {/* Listing Details */}
              <div style={{ flex: 1 }}>
                <div className="listing-content-header">
                  <div>
                    <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>{listing.title}</h3>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--ink-soft)", fontSize: 13, marginBottom: 6 }}>
                      <MapPin size={14} style={{ color: "#94a3b8" }} />
                      <span>{listing.location}</span>
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: 18, fontWeight: 800, color: "var(--ink)" }}>₹{listing.rent.toLocaleString("en-IN")}</div>
                    <span style={{ fontSize: 11, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>per month</span>
                  </div>
                </div>
                
                {/* Description */}
                {listing.description && (
                  <p style={{ color: "#334155", fontSize: 14, margin: "12px 0", lineHeight: "1.5" }}>
                    {listing.description}
                  </p>
                )}

                {/* Metadata Tags & Availability */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12, flexWrap: "wrap", gap: 12 }}>
                  <div className="listing-tags">
                    <span className="badge badge-brass" style={{ textTransform: "capitalize" }}>{listing.room_type}</span>
                    <span className="badge badge-muted" style={{ textTransform: "capitalize" }}>{listing.furnishing}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--ink-soft)", fontWeight: 550 }}>
                    <Calendar size={13} style={{ color: "#94a3b8" }} />
                    <span>Available: {new Date(listing.available_from).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</span>
                  </div>
                </div>
              </div>

              {/* Express Interest Action */}
              <div style={{ marginLeft: 16, display: "flex", flexDirection: "column", alignItems: "flex-end", justifyContent: "center", height: "100%", minWidth: 140 }}>
                {listing.hasExpressedInterest || interestState[listing.id] === "sent" ? (
                  <span className="badge badge-sage" style={{ padding: "8px 16px", borderRadius: 8 }}>Already Expressed Interest</span>
                ) : (
                  <button className="btn btn-success btn-sm" style={{ padding: "10px 18px" }} onClick={() => expressInterest(listing.id)}>
                    Express Interest
                  </button>
                )}
                {interestState[listing.id] && interestState[listing.id] !== "sent" && (
                  <p className="error-text" style={{ fontSize: 11 }}>{interestState[listing.id]}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
