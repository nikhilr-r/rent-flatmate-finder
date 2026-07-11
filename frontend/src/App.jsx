import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "./context/AuthContext.jsx";
import Topbar from "./components/Topbar.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import TenantBrowse from "./pages/TenantBrowse.jsx";
import TenantProfile from "./pages/TenantProfile.jsx";
import TenantInterests from "./pages/TenantInterests.jsx";
import OwnerListings from "./pages/OwnerListings.jsx";
import OwnerInterests from "./pages/OwnerInterests.jsx";
import ChatPage from "./pages/ChatPage.jsx";
import AdminDashboard from "./pages/AdminDashboard.jsx";

function Protected({ role, children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="container">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (role && user.role !== role) return <Navigate to="/" replace />;
  return children;
}

function Home() {
  const { user, loading } = useAuth();
  if (loading) return <div className="container">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === "owner") return <Navigate to="/owner/listings" replace />;
  if (user.role === "admin") return <Navigate to="/admin" replace />;
  return <Navigate to="/browse" replace />;
}

export default function App() {
  return (
    <div className="app-shell">
      <Topbar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        <Route path="/browse" element={<Protected role="tenant"><TenantBrowse /></Protected>} />
        <Route path="/profile" element={<Protected role="tenant"><TenantProfile /></Protected>} />
        <Route path="/interests" element={<Protected role="tenant"><TenantInterests /></Protected>} />

        <Route path="/owner/listings" element={<Protected role="owner"><OwnerListings /></Protected>} />
        <Route path="/owner/interests" element={<Protected role="owner"><OwnerInterests /></Protected>} />

        <Route path="/chat/:interestId" element={<Protected><ChatPage /></Protected>} />

        <Route path="/admin" element={<Protected role="admin"><AdminDashboard /></Protected>} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}
