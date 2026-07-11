import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { Mail, Lock, KeyRound } from "lucide-react";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const user = await login(form.email, form.password);
      navigate(user.role === "owner" ? "/owner/listings" : user.role === "admin" ? "/admin" : "/browse");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container" style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "70vh" }}>
      <div className="auth-wrap card" style={{ width: "100%", maxWidth: "420px" }}>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div style={{ display: "inline-flex", width: 48, height: 48, borderRadius: 12, background: "rgba(13, 148, 136, 0.1)", color: "var(--sage)", alignItems: "center", justifyContent: "center", marginBottom: 12 }}>
            <KeyRound size={24} />
          </div>
          <h2 style={{ fontSize: 24, marginBottom: 6 }}>Welcome back</h2>
          <p className="muted">Log in to search flatmates or manage room listings</p>
        </div>
        
        <form onSubmit={onSubmit}>
          <div className="field">
            <label className="flex-icon-wrapper">
              <Mail size={14} />
              Email Address
            </label>
            <input 
              type="email" 
              required 
              placeholder="e.g. name@example.com"
              value={form.email} 
              onChange={(e) => setForm({ ...form, email: e.target.value })} 
            />
          </div>
          <div className="field">
            <label className="flex-icon-wrapper">
              <Lock size={14} />
              Password
            </label>
            <input 
              type="password" 
              required 
              placeholder="••••••••"
              value={form.password} 
              onChange={(e) => setForm({ ...form, password: e.target.value })} 
            />
          </div>
          
          {error && <p className="error-text" style={{ width: "100%", marginBottom: 16 }}>{error}</p>}
          
          <button className="btn btn-primary" style={{ width: "100%", marginTop: 8 }} disabled={busy}>
            {busy ? "Logging in…" : "Log in to your account"}
          </button>
        </form>
        
        <div style={{ borderTop: "1px solid var(--line)", marginTop: 24, paddingTop: 16, textAlign: "center" }}>
          <p className="muted">
            New here? <Link to="/register" style={{ fontWeight: 600 }}>Create an account</Link>
          </p>
        </div>

      </div>
    </div>
  );
}
