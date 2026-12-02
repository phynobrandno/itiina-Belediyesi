import { useEffect, useState } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import AdminSidebar from "./AdminSidebar";
import AdminHeader from "./AdminHeader";
import AdminFooter from "./AdminFooter";
import { fetchMyProfile, signOut } from "../lib/adminApi";
import "../page/AdminDashboard.css";
import "../page/AdminPages.css";

// Wraps every /admin/* page with the sidebar, header and footer.
// Pages render inside <Outlet /> and can read { month, profile } with useOutletContext().
export default function AdminLayout() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [profile, setProfile] = useState(null);
  const [checking, setChecking] = useState(true);

  // Send anyone who is not a signed-in admin back to the login page.
  // (This is only for convenience. Row Level Security is what really protects the data.)
  useEffect(() => {
    let active = true;
    fetchMyProfile()
      .then((p) => {
        if (!active) return;
        if (!p || p.role !== "admin") navigate("/login", { replace: true });
        else setProfile(p);
      })
      .catch(() => active && navigate("/login", { replace: true }))
      .finally(() => active && setChecking(false));
    return () => {
      active = false;
    };
  }, [navigate]);

  if (checking) return <p className="gc-boot">Loading…</p>;
  if (!profile) return null;

  return (
    <div className="gc-app">
      <AdminSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="gc-main-col">
        <AdminHeader
          adminName={profile.full_name || "Admin"}
          month={month}
          onMonthChange={setMonth}
          onMenuClick={() => setSidebarOpen(true)}
          onSignOut={async () => {
            await signOut();
            navigate("/login", { replace: true });
          }}
        />

        <main className="gc-content">
          <Outlet context={{ month, profile }} />
        </main>

        <AdminFooter />
      </div>
    </div>
  );
}