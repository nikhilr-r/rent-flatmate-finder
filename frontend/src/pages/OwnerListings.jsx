import { useEffect, useState, useRef } from "react";
import { api, getStoredToken } from "../api";
import { io } from "socket.io-client";
import { Plus, X, MapPin, IndianRupee, Calendar, Home, CheckCircle, RefreshCw, Upload, Trash2, Pencil } from "lucide-react";

const empty = {
  title: "",
  location: "",
  rent: "",
  available_from: "",
  room_type: "private",
  furnishing: "furnished",
  description: "",
  photos: [],
};

export default function OwnerListings() {
  const [listings, setListings] = useState([]);
  const [form, setForm] = useState(empty);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef(null);

  async function load() {
    const { listings } = await api.myListings();
    setListings(listings);
  }

  useEffect(() => {
    load();

    const socket = io(api.API_URL, { auth: { token: getStoredToken() } });
    socket.on("listings_changed", () => {
      load();
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (editId) {
        await api.updateListing(editId, { ...form, rent: Number(form.rent) });
      } else {
        await api.createListing({ ...form, rent: Number(form.rent) });
      }
      setForm(empty);
      setShowForm(false);
      setEditId(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function markFilled(id) {
    await api.updateListing(id, { status: "filled" });
    await load();
  }

  async function markActive(id) {
    await api.updateListing(id, { status: "active" });
    await load();
  }

  function handlePhotoUpload(e) {
    const files = Array.from(e.target.files);
    Promise.all(files.map(file => {
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.readAsDataURL(file);
      });
    })).then(base64s => {
      setForm(prev => ({ ...prev, photos: [...(prev.photos || []), ...base64s] }));
    });
  }

  function removePhoto(index) {
    setForm(prev => ({
      ...prev,
      photos: (prev.photos || []).filter((_, idx) => idx !== index)
    }));
  }

  function startEdit(l) {
    setForm({
      title: l.title,
      location: l.location,
      rent: l.rent,
      available_from: l.available_from?.slice(0, 10) || "",
      room_type: l.room_type,
      furnishing: l.furnishing,
      description: l.description || "",
      photos: l.photos || [],
    });
    setEditId(l.id);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleCancel() {
    setForm(empty);
    setShowForm(false);
    setEditId(null);
    setError("");
  }

  async function handleDelete(id) {
    if (!window.confirm("Are you sure you want to delete this listing? This action cannot be undone.")) return;
    try {
      await api.deleteListing(id);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="container">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 28 }}>
        <div>
          <h2>My listings</h2>
          <p className="muted">Manage, edit, and track your active and filled room listings</p>
        </div>
        <button 
          className={`btn ${showForm ? 'btn-secondary' : 'btn-primary'}`} 
          style={{ display: "inline-flex", gap: 6 }}
          onClick={() => {
            if (showForm) {
              handleCancel();
            } else {
              setShowForm(true);
            }
          }}
        >
          {showForm ? (
            <>
              <X size={16} />
              Cancel
            </>
          ) : (
            <>
              <Plus size={16} />
              Post a room
            </>
          )}
        </button>
      </div>

      {showForm && (
        <form className="card" style={{ marginBottom: 32, background: "#ffffff", padding: 32 }} onSubmit={onSubmit}>
          <h3 style={{ marginBottom: 20 }}>{editId ? "Edit room listing" : "Post a new room listing"}</h3>
          
          <div className="field">
            <label>Listing Title</label>
            <input 
              required 
              value={form.title} 
              onChange={(e) => setForm({ ...form, title: e.target.value })} 
              placeholder="e.g. Spacious private room near metro station" 
            />
          </div>
          
          <div className="grid grid-2" style={{ gap: 16 }}>
            <div className="field">
              <label className="flex-icon-wrapper">
                <MapPin size={13} />
                Location
              </label>
              <input 
                required 
                value={form.location} 
                onChange={(e) => setForm({ ...form, location: e.target.value })} 
                placeholder="e.g. Andheri East, Mumbai" 
              />
            </div>
            <div className="field">
              <label className="flex-icon-wrapper">
                <IndianRupee size={13} />
                Rent (₹/month)
              </label>
              <input 
                type="number" 
                required 
                min={0} 
                value={form.rent} 
                onChange={(e) => setForm({ ...form, rent: e.target.value })} 
                placeholder="e.g. 15000"
              />
            </div>
          </div>
          
          <div className="grid grid-2" style={{ gap: 16 }}>
            <div className="field">
              <label className="flex-icon-wrapper">
                <Calendar size={13} />
                Available From
              </label>
              <input 
                type="date" 
                required 
                value={form.available_from} 
                onChange={(e) => setForm({ ...form, available_from: e.target.value })} 
              />
            </div>
            <div className="field">
              <label>Room Type</label>
              <select value={form.room_type} onChange={(e) => setForm({ ...form, room_type: e.target.value })}>
                <option value="private">Private room</option>
                <option value="shared">Shared room</option>
                <option value="studio">Studio</option>
                <option value="1bhk">1 BHK</option>
                <option value="2bhk">2 BHK</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>
          
          <div className="field">
            <label>Furnishing Status</label>
            <select value={form.furnishing} onChange={(e) => setForm({ ...form, furnishing: e.target.value })}>
              <option value="furnished">Furnished</option>
              <option value="semi-furnished">Semi-furnished</option>
              <option value="unfurnished">Unfurnished</option>
            </select>
          </div>

          {/* Photo Uploader field */}
          <div className="field">
            <label>Photos / Room Images</label>
            <input 
              type="file" 
              multiple 
              accept="image/*" 
              ref={fileInputRef}
              onChange={handlePhotoUpload} 
              style={{ display: "none" }}
            />
            <button 
              type="button" 
              className="btn btn-secondary" 
              style={{ display: "inline-flex", gap: 6, width: "auto" }}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={14} />
              Upload Photos
            </button>
            
            {form.photos && form.photos.length > 0 && (
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
                {form.photos.map((p, idx) => (
                  <div key={idx} style={{ position: "relative", width: 80, height: 80, borderRadius: 6, overflow: "hidden", border: "1px solid var(--line)" }}>
                    <img src={p} alt={`preview-${idx}`} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    <button 
                      type="button"
                      onClick={() => removePhoto(idx)} 
                      style={{ position: "absolute", top: 2, right: 2, background: "rgba(0,0,0,0.6)", color: "#fff", border: "none", borderRadius: "50%", width: 18, height: 18, fontSize: 10, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          
          <div className="field">
            <label>Description / Rules</label>
            <textarea 
              rows={4} 
              value={form.description} 
              onChange={(e) => setForm({ ...form, description: e.target.value })} 
              placeholder="Describe the room, building facilities, rules, and flatmate preferences."
            />
          </div>
          
          {error && <p className="error-text" style={{ width: "100%", marginBottom: 16 }}>{error}</p>}
          
          <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
            <button className="btn btn-primary" style={{ flex: 1 }} disabled={busy}>
              {busy ? "Saving…" : editId ? "Save changes" : "Post listing"}
            </button>
            {editId && (
              <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={handleCancel}>
                Cancel Edit
              </button>
            )}
          </div>
        </form>
      )}

      {listings.length === 0 ? (
        <div className="empty-state">
          <Home size={40} />
          <h3>No listings posted</h3>
          <p className="muted" style={{ marginTop: 8 }}>Click "+ Post a room" above to publish your first room listing.</p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {listings.map((l) => (
            <div className="listing-row" key={l.id} style={{ display: "flex", gap: 20, alignItems: "stretch", padding: "20px 24px" }}>
              {/* Photo Thumbnail */}
              {l.photos && l.photos.length > 0 ? (
                <div style={{ width: 120, height: 90, borderRadius: 8, overflow: "hidden", flexShrink: 0, border: "1.5px solid var(--line)" }}>
                  <img src={l.photos[0]} alt={l.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                </div>
              ) : (
                <div style={{ width: 120, height: 90, borderRadius: 8, flexShrink: 0, border: "1.5px solid var(--line)", background: "linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)", display: "flex", alignItems: "center", justifyContent: "center", color: "#cbd5e1" }}>
                  <Home size={24} />
                </div>
              )}

              <div style={{ flex: 1 }}>
                <h3 style={{ fontSize: 18, marginBottom: 4 }}>{l.title}</h3>
                
                <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap", marginBottom: 6 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 4, color: "var(--ink-soft)", fontSize: 13 }}>
                    <MapPin size={13} style={{ color: "#94a3b8" }} />
                    <span>{l.location}</span>
                  </div>
                  <span style={{ fontSize: 13, color: "var(--ink-soft)" }}>
                    Rent: <strong>₹{l.rent.toLocaleString("en-IN")}/mo</strong>
                  </span>
                </div>

                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                  <span className="badge badge-brass" style={{ textTransform: "capitalize", fontSize: 10 }}>{l.room_type}</span>
                  <span className="badge badge-muted" style={{ textTransform: "capitalize", fontSize: 10 }}>{l.furnishing}</span>
                  <span style={{ fontSize: 12, color: "var(--ink-soft)", marginLeft: 8 }}>
                    Available: {new Date(l.available_from).toLocaleDateString()}
                  </span>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span className={`badge ${l.status === "active" ? "badge-sage" : "badge-muted"}`} style={{ textTransform: "capitalize", padding: "6px 12px" }}>
                  {l.status}
                </span>

                <button 
                  className="btn btn-secondary btn-sm" 
                  style={{ display: "inline-flex", gap: 6 }} 
                  onClick={() => startEdit(l)}
                >
                  <Pencil size={14} />
                  Edit
                </button>
                
                {l.status === "active" ? (
                  <button 
                    className="btn btn-secondary btn-sm" 
                    style={{ display: "inline-flex", gap: 6 }} 
                    onClick={() => markFilled(l.id)}
                  >
                    <CheckCircle size={14} />
                    Mark Filled
                  </button>
                ) : (
                  <button 
                    className="btn btn-secondary btn-sm" 
                    style={{ display: "inline-flex", gap: 6 }} 
                    onClick={() => markActive(l.id)}
                  >
                    <RefreshCw size={14} />
                    Reactivate
                  </button>
                )}

                <button 
                  className="btn btn-secondary btn-sm" 
                  style={{ display: "inline-flex", gap: 6, color: "var(--rust)" }} 
                  onClick={() => handleDelete(l.id)}
                >
                  <Trash2 size={14} />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
