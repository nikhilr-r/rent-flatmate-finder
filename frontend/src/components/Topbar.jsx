import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { Search, Heart, User, Shield, LogOut } from "lucide-react";

export default function Topbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="topbar">
      <div className="brand">
        <span className="mark">R</span>
        Rent &amp; Flatmate Finder
      </div>
      <div className="nav-links">
        {!user && (
          <>
            <NavLink to="/login">Log in</NavLink>
            <NavLink to="/register" className="btn btn-primary btn-sm">Get started</NavLink>
          </>
        )}
        {user?.role === "tenant" && (
          <>
            <NavLink to="/browse">
              <Search size={16} />
              Browse rooms
            </NavLink>
            <NavLink to="/interests">
              <Heart size={16} />
              My interests
            </NavLink>
            <NavLink to="/profile">
              <User size={16} />
              Profile
            </NavLink>
          </>
        )}
        {user?.role === "owner" && (
          <>
            <NavLink to="/owner/listings">
              <Search size={16} />
              My listings
            </NavLink>
            <NavLink to="/owner/interests">
              <Heart size={16} />
              Interest requests
            </NavLink>
          </>
        )}
        {user?.role === "admin" && (
          <NavLink to="/admin">
            <Shield size={16} />
            Admin
          </NavLink>
        )}
        {user && (
          <button
            className="linklike"
            onClick={() => {
              logout();
              navigate("/login");
            }}
          >
            <LogOut size={16} />
            Log out ({user.name.split(" ")[0]})
          </button>
        )}
      </div>
    </div>
  );
}
