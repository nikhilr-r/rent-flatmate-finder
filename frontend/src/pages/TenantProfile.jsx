import { useEffect, useState } from "react";
import { api } from "../api";
import { MapPin, IndianRupee, Calendar, ClipboardList, CheckCircle2, Sparkles } from "lucide-react";

export default function TenantProfile() {
  const [form, setForm] = useState({
    preferred_location: "",
    budget_min: "",
    budget_max: "",
    move_in_date: "",
    notes: "",
  });
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .getTenantProfile()
      .then(({ profile }) => {
        if (profile) setForm(profile);
      })
      .finally(() => setLoading(false));
  }, []);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    setSaved(false);
    try {
      await api.saveTenantProfile({
        ...form,
        budget_min: Number(form.budget_min),
        budget_max: Number(form.budget_max),
      });
      setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="container">Loading…</div>;

  return (
    <div className="container" style={{ maxWidth: 620 }}>
      <div style={{ marginBottom: 28 }}>
        <h2>Search profile</h2>
        <p className="muted">
          Your search preferences are compared with owners' listings to calculate AI-based compatibility scores.
        </p>
      </div>

      <form className="card" onSubmit={onSubmit} style={{ background: "#ffffff", padding: 32 }}>
        <div className="field">
          <label className="flex-icon-wrapper">
            <MapPin size={14} />
            Preferred Location
          </label>
          <input 
            required 
            placeholder="e.g. Bandra, Mumbai" 
            value={form.preferred_location} 
            onChange={(e) => setForm({ ...form, preferred_location: e.target.value })} 
          />
        </div>

        <div className="grid grid-2" style={{ gap: 16 }}>
          <div className="field">
            <label className="flex-icon-wrapper">
              <IndianRupee size={14} />
              Min Budget (₹/month)
            </label>
            <input 
              type="number" 
              required 
              min={0} 
              value={form.budget_min} 
              onChange={(e) => setForm({ ...form, budget_min: e.target.value })} 
            />
          </div>
          <div className="field">
            <label className="flex-icon-wrapper">
              <IndianRupee size={14} />
              Max Budget (₹/month)
            </label>
            <input 
              type="number" 
              required 
              min={0} 
              value={form.budget_max} 
              onChange={(e) => setForm({ ...form, budget_max: e.target.value })} 
            />
          </div>
        </div>

        <div className="field">
          <label className="flex-icon-wrapper">
            <Calendar size={14} />
            Target Move-in Date
          </label>
          <input 
            type="date" 
            required 
            value={form.move_in_date?.slice(0, 10) || ""} 
            onChange={(e) => setForm({ ...form, move_in_date: e.target.value })} 
          />
        </div>

        <div className="field">
          <label className="flex-icon-wrapper">
            <ClipboardList size={14} />
            Lifestyle Notes / Flatmate Preferences
          </label>
          <textarea 
            rows={4} 
            placeholder="e.g. Non-smoker, quiet environment preferred, fine with pets, working professional." 
            value={form.notes} 
            onChange={(e) => setForm({ ...form, notes: e.target.value })} 
          />
          <span style={{ fontSize: 11, color: "var(--ink-soft)", marginTop: 2, display: "flex", gap: 4, alignItems: "center" }}>
            <Sparkles size={11} style={{ color: "var(--sage)" }} />
            This information will be analyzed by the AI compatibility matching model.
          </span>
        </div>

        {error && <p className="error-text" style={{ width: "100%", marginBottom: 16 }}>{error}</p>}
        
        {saved && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, background: "rgba(16, 185, 129, 0.08)", color: "#047857", padding: "10px 14px", borderRadius: 8, fontSize: 13, fontWeight: 550, marginBottom: 16 }}>
            <CheckCircle2 size={16} />
            <span>Profile saved successfully! Your match scores will update shortly.</span>
          </div>
        )}

        <button className="btn btn-primary" style={{ width: "100%", marginTop: 8 }} disabled={busy}>
          {busy ? "Saving…" : "Save and Calculate Matches"}
        </button>
      </form>
    </div>
  );
}
