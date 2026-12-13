import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  clearSession,
  getStoredUser,
  isApiEnabled,
} from "../../services/authApi";
import "./DashboardLayout.css";

const tenants = ["Acme Corp", "Globex Ltd", "Initech"];

const navItems = [
  { to: "/dashboard", label: "Overview" },
  { to: "/transactions", label: "Transactions" },
  { to: "/billing", label: "Billing" },
  { to: "/analytics", label: "Analytics" },
  { to: "/settings", label: "Settings" },
];

export default function DashboardLayout() {
  const user = getStoredUser();
  const [menuOpen, setMenuOpen] = useState(false);
  const [tenant, setTenant] = useState(user?.tenantId ?? tenants[0]);
  const navigate = useNavigate();

  const handleLogout = () => {
    clearSession();
    navigate("/login");
  };

  return (
    <div className="dl">
      {menuOpen && (
        <div className="dl-overlay" onClick={() => setMenuOpen(false)} />
      )}

      <aside className={`dl-sidebar ${menuOpen ? "open" : ""}`}>
        <div className="dl-brand">
          <div className="dl-logo">LG</div>
          <span>LedgerGuard</span>
        </div>

        <nav className="dl-nav">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) =>
                isActive ? "dl-link active" : "dl-link"
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <button className="dl-logout" onClick={handleLogout}>
          Log out
        </button>
      </aside>

      <div className="dl-main">
        <header className="dl-topbar">
          <button
            className="dl-menu-btn"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
          >
            ☰
          </button>

          <div className="dl-tenant">
            <label htmlFor="tenant">Organisation</label>
            {isApiEnabled ? (
              <strong id="tenant">{tenant}</strong>
            ) : (
              <select
                id="tenant"
                value={tenant}
                onChange={(e) => setTenant(e.target.value)}
              >
                {tenants.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="dl-user">
            <div className="dl-avatar">
              {(user?.name ?? "U").charAt(0).toUpperCase()}
            </div>
            <span className="dl-username">{user?.name ?? "User"}</span>
          </div>
        </header>

        <main className="dl-content">
          <Outlet context={{ tenant }} />
        </main>
      </div>
    </div>
  );
}