import { useEffect, useRef, useState } from "react";
import { Menu, CalendarDays, ChevronDown, LogOut, UserCircle } from "lucide-react";

export default function AdminHeader({
  adminName = "Admin",
  month = "2026-11", // YYYY-MM
  onMonthChange = () => {},
  onMenuClick = () => {},
  onSignOut = () => {},
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  // Close the user menu when clicking outside it
  useEffect(() => {
    const handler = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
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
          <h1 className="gc-header-title">Welcome, {adminName}!</h1>
          <p className="gc-header-sub">
            Manage supervisors, groups and salary approvals
          </p>
        </div>
      </div>

      <div className="gc-header-right">
        <label className="gc-month">
          <CalendarDays />
          <span style={{ position: "absolute", left: -9999 }}>Select month</span>
          <input
            type="month"
            value={month}
            onChange={(e) => onMonthChange(e.target.value)}
          />
        </label>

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
            <span className="gc-user-name">{adminName}</span>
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