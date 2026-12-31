
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  CalendarCheck,
  BarChart3,
  X,
  Sprout,
} from "lucide-react";

import "./SupervisorLayout.css";

function GrassDecoration() {
  return (
    <svg
      viewBox="0 0 256 120"
      className="gc-grass"
      aria-hidden="true"
      preserveAspectRatio="none"
    >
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

function SupervisorSidebar({ open = false, onClose = () => {} }) {
  const navigation = [
    {
      name: "Dashboard",
      path: "/supervisor",
      icon: LayoutDashboard,
      end: true,
    },
    {
      name: "Personnel",
      path: "/supervisor/personel",
      icon: Users,
    },
    {
      name: "Attendance",
      path: "/supervisor/attendance",
      icon: CalendarCheck,
    },
    {
      name: "Attendance Records",
      path: "/supervisor/attendance-records",
      icon: BarChart3,
    },
  ];

  return (
    <>
      {open && (
        <button
          type="button"
          className="supervisor-sidebar-overlay"
          onClick={onClose}
          aria-label="Close navigation menu"
          tabIndex={0}
        />
      )}

      <aside
        id="supervisor-sidebar"
        className={`supervisor-sidebar ${
          open ? "sidebar-open" : ""
        }`}
        aria-label="Supervisor navigation"
        aria-hidden={!open && window.innerWidth <= 900}
      >
        <div className="supervisor-sidebar-top">
          <div className="supervisor-sidebar-heading">
            <div className="supervisor-sidebar-logo">
              <Sprout size={43} strokeWidth={1.8} />
            </div>

            <h3>I'Tina Belediyesi</h3>
            <p>Itina Spaces. Better Living.</p>
          </div>

          <button
            type="button"
            className="supervisor-sidebar-close"
            onClick={onClose}
            aria-label="Close sidebar"
          >
            <X size={21} />
          </button>
        </div>

        <nav className="supervisor-navigation">
          {navigation.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.end}
                onClick={onClose}
                className={({ isActive }) =>
                  `supervisor-nav-link ${
                    isActive ? "active" : ""
                  }`
                }
              >
                <span className="supervisor-nav-icon">
                  <Icon size={20} strokeWidth={1.9} />
                </span>

                <span>{item.name}</span>
              </NavLink>
            );
          })}
        </nav>

        <GrassDecoration />
      </aside>
    </>
  );
}

export default SupervisorSidebar;
