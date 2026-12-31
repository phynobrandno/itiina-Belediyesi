import { Link } from "react-router-dom";
import { adminHref } from "./AdminUI";
import {
  LayoutDashboard,
  UserCog,
  Users,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  BarChart3,
  Settings,
  Sprout,
  X,
} from "lucide-react";

// Supervisors enter attendance; admins can review attendance records.
const NAV_ITEMS = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { key: "supervisors", label: "Supervisors", icon: UserCog },
  { key: "groups", label: "Groups", icon: Users },
  { key: "attendance", label: "Attendance", icon: CalendarDays },
  { key: "attendance-history", label: "Attendance History", icon: CalendarRange },
  { key: "approvals", label: "Approvals", icon: ClipboardCheck },
  { key: "reports", label: "Reports", icon: BarChart3 },
  { key: "settings", label: "Settings", icon: Settings },
];

function GrassDecoration() {
  return (
    <svg viewBox="0 0 256 120" className="gc-grass" aria-hidden="true">
      <g fill="#2E9E4F" opacity="0.55">
        <path d="M10 120 C14 80 8 50 0 20 C22 50 30 85 32 120Z" />
        <path d="M28 120 C36 70 52 40 70 10 C68 50 60 90 54 120Z" />
        <path d="M60 120 C60 90 72 62 96 44 C90 70 88 96 88 120Z" />
      </g>
      <g fill="#7BC043" opacity="0.8">
        <path d="M120 120 C118 84 130 56 150 36 C148 66 150 94 152 120Z" />
        <path d="M150 120 C160 86 182 62 214 52 C196 72 188 98 188 120Z" />
        <path d="M196 120 C204 94 224 76 256 70 L256 120Z" />
      </g>
    </svg>
  );
}

export default function AdminSidebar({ page = "dashboard", open = false, onClose = () => {} }) {
  return (
    <>
      {open && <div className="gc-backdrop" onClick={onClose} aria-hidden="true" />}

      <aside
        className={`gc-sidebar ${open ? "is-open" : ""}`}
        aria-label="Admin navigation"
      >
        <div className="gc-brand">
          <div className="gc-brand-inner">
            <Sprout className="gc-brand-icon" strokeWidth={1.75} />
            <span className="gc-brand-name">ITina Belediyesi</span>
            <span className="gc-brand-tag">Itina Spaces. Better Living.</span>
          </div>
          <button
            type="button"
            className="gc-close"
            onClick={onClose}
            aria-label="Close menu"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="gc-nav">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => (
            <Link
              key={key}
              to={adminHref(key)}
              onClick={onClose}
              aria-current={page === key ? "page" : undefined}
              className={`gc-nav-link ${page === key ? "active" : ""}`}
            >
              <Icon />
              {label}
            </Link>
          ))}
        </nav>

        <GrassDecoration />
      </aside>
    </>
  );
}