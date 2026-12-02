import { useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
import AdminSidebar from "./AdminSidebar";
import AdminHeader from "./AdminHeader";
import AdminFooter from "./AdminFooter";
import { fetchMyProfile } from "../lib/adminApi";
import "../page/AdminDashboard.css";
import "../page/AdminPages.css";

// Wraps every /admin/* page with the sidebar, header and footer.
// App.jsx already checks the role (RequireRole) before this renders.
// Pages can read { month, profile } with useOutletContext().
export default function AdminLayout({ user, onLogout }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    let active = true;
    const fallback = { id: user.id, email: user.email, role: "admin", full_name: "Admin" };
    fetchMyProfile()
      .then((p) => active && setProfile(p ?? fallback))
      .catch(() => active && setProfile(fallback));
    return () => {
      active = false;
    };
  }, [user.id, user.email]);

  if (!profile) return <p className="gc-boot">Loading…</p>;

  return (
    <div className="gc-app">
      <AdminSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="gc-main-col">
        <AdminHeader
          adminName={profile.full_name || "Admin"}
          month={month}
          onMonthChange={setMonth}
          onMenuClick={() => setSidebarOpen(true)}
          onSignOut={onLogout}
        />

        <main className="gc-content">
          <Outlet context={{ month, profile }} />
        </main>

        <AdminFooter />
      </div>
    </div>
  );
}