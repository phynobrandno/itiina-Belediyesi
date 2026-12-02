import { Link } from "react-router-dom";
import { adminHref } from "./AdminUI";
import { Sprout, Home, UserCog, Users, ClipboardCheck, Settings } from "lucide-react";

// Bottom tab bar shown on phones (the sidebar takes over on laptops)
const TABS = [
  { key: "dashboard", label: "Home", icon: Home },
  { key: "supervisors", label: "Supervisors", icon: UserCog },
  { key: "groups", label: "Groups", icon: Users },
  { key: "approvals", label: "Approvals", icon: ClipboardCheck },
  { key: "settings", label: "Settings", icon: Settings },
];

export default function AdminFooter({ page = "dashboard" }) {
  return (
    <>
      {/* Laptop footer */}
      <footer className="gc-footer">
        <div className="gc-footer-brand">
          <Sprout />
          GrassCut Pro
        </div>
        <p>© {new Date().getFullYear()} GrassCut Pro. All rights reserved.</p>
        <p className="gc-footer-small">Admin panel</p>
      </footer>

      {/* Phone tab bar */}
      <nav className="gc-tabbar" aria-label="Admin quick navigation">
        {TABS.map(({ key, label, icon: Icon }) => (
          <Link
            key={key}
            to={adminHref(key)}
            aria-current={page === key ? "page" : undefined}
            className={`gc-tab ${page === key ? "active" : ""}`}
          >
            <Icon />
            {label}
          </Link>
        ))}
      </nav>
    </>
  );
}