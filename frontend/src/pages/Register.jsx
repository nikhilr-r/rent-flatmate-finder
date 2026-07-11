import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { Mail, Lock, User, UserPlus, Users } from "lucide-react";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "tenant" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const user = await register(form);
      navigate(user.role === "owner" ? "/owner/listings" : "/browse");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container" style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "75vh" }}>
      <div className="auth-wrap card" style={{ width: "100%", maxWidth: "440px" }}>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div style={{ display: "inline-flex", width: 48, height: 48, borderRadius: 12, background: "rgba(13, 148, 136, 0.1)", color: "var(--sage)", alignItems: "center", justifyContent: "center", marginBottom: 12 }}>
            <UserPlus size={24} />
          </div>
          <h2 style={{ fontSize: 24, marginBottom: 6 }}>Create your account</h2>
          <p className="muted">Get matches and start browsing rooms or listing them</p>
        </div>

        <form onSubmit={onSubmit}>
          <div className="field">
            <label className="flex-icon-wrapper">
              <Users size={14} />
              I am registering as a…
            </label>
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              <option value="tenant">Tenant — looking for a room</option>
              <option value="owner">Owner — listing a room</option>
            </select>
          </div>
          <div className="field">
            <label className="flex-icon-wrapper">
              <User size={14} />
              Full Name
            </label>
            <input 
              type="text"
              required 
              placeholder="e.g. John Doe"
              value={form.name} 
              onChange={(e) => setForm({ ...form, name: e.target.value })} 
            />
          </div>
          <div className="field">
            <label className="flex-icon-wrapper">
              <Mail size={14} />
              Email Address
            </label>
            <input 
              type="email" 
              required 
              placeholder="e.g. john@example.com"
              value={form.email} 
              onChange={(e) => setForm({ ...form, email: e.target.value })} 
            />
          </div>
          <div className="field">
            <label className="flex-icon-wrapper">
              <Lock size={14} />
              Password (min 6 characters)
            </label>
            <input 
              type="password" 
              required 
              minLength={6} 
              placeholder="••••••••"
              value={form.password} 
              onChange={(e) => setForm({ ...form, password: e.target.value })} 
            />
          </div>
          
          {error && <p className="error-text" style={{ width: "100%", marginBottom: 16 }}>{error}</p>}
          
          <button className="btn btn-primary" style={{ width: "100%", marginTop: 8 }} disabled={busy}>
            {busy ? "Creating account…" : "Create your account"}
          </button>
        </form>
        
        <div style={{ borderTop: "1px solid var(--line)", marginTop: 24, paddingTop: 16, textAlign: "center" }}>
          <p className="muted">
            Already registered? <Link to="/login" style={{ fontWeight: 600 }}>Log in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
