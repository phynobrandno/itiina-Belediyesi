
import { useEffect, useRef, useState } from "react";
import {
  Menu,
  CalendarDays,
  ChevronDown,
  LogOut,
  UserCircle,
} from "lucide-react";

import LanguageSwitcher from "./LanguageSwitcher.jsx";

export default function AdminHeader({
  adminName = "Admin",
  month = "2026-11",
  onMonthChange = () => {},
  onMenuClick = () => {},
  onSignOut = () => {},
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handler);

    return () => {
      document.removeEventListener("mousedown", handler);
    };
  }, []);

  return (
    <header className="gc-header">
      <div className="gc-header-left">
        <button
          type="button"
          className="gc-menu-btn"
          onClick={onMenuClick}
          aria-label="Open menu"
        >
          <Menu />
        </button>

        <div className="gc-header-text">
          <h1 className="gc-header-title">
            Welcome,{" "}
            <span className="notranslate" translate="no">
              {adminName}
            </span>
            !
          </h1>

          <p className="gc-header-sub">
            Manage supervisors, groups and salary approvals
          </p>
        </div>
      </div>

      <div className="gc-header-right">
        {/* CUSTOM LANGUAGE SWITCHER */}
        <LanguageSwitcher compact />

        {/* MONTH SELECTOR */}
        <label className="gc-month">
          <CalendarDays />

          <span
            style={{
              position: "absolute",
              left: -9999,
            }}
          >
            Select month
          </span>

          <input
            type="month"
            value={month}
            onChange={(e) => onMonthChange(e.target.value)}
          />
        </label>

        {/* ADMIN PROFILE */}
        <div className="gc-user" ref={menuRef}>
          <button
            type="button"
            className="gc-user-btn"
            onClick={() => setMenuOpen((o) => !o)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
          >
            <span className="gc-avatar">
              <UserCircle strokeWidth={1.5} />
              <span className="gc-online" />
            </span>

            <span
              className="gc-user-name notranslate"
              translate="no"
            >
              {adminName}
            </span>

            <ChevronDown className="gc-chevron" />
          </button>

          {menuOpen && (
            <div className="gc-user-menu" role="menu">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onSignOut();
                }}
              >
                <LogOut />
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
