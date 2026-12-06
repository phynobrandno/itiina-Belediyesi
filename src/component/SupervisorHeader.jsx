
import { useState } from "react";
import {
  Menu,
  LogOut,
  UserCircle,
  ChevronDown,
} from "lucide-react";

import LanguageSwitcher from "./LanguageSwitcher.jsx";
import "./SupervisorLayout.css";

function SupervisorHeader({
  profile,
  onMenuToggle,
  onSignOut,
  sidebarOpen = false,
}) {
  const [profileOpen, setProfileOpen] = useState(false);

  const supervisorName =
    profile?.full_name ||
    profile?.name ||
    profile?.email ||
    "Supervisor";

  const initials = supervisorName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase() || "S";

  function handleSignOut() {
    setProfileOpen(false);
    onSignOut?.();
  }

  function handleMenuClick() {
    setProfileOpen(false);
    onMenuToggle?.();
  }

  return (
    <header className="supervisor-header">
      <div className="supervisor-header-left">
        <button
          type="button"
          className="supervisor-menu-button"
          onClick={handleMenuClick}
          aria-label={
            sidebarOpen
              ? "Close navigation menu"
              : "Open navigation menu"
          }
          aria-controls="supervisor-sidebar"
          aria-expanded={sidebarOpen}
        >
          <Menu size={23} />
        </button>

        <div className="supervisor-header-brand">
          <div className="supervisor-brand-icon">
            <span>G</span>
          </div>

          <div className="supervisor-brand-text">
            <h2 className="notranslate" translate="no">
              ITina Belediyesi
            </h2>
            <p>Supervisor Portal</p>
          </div>
        </div>
      </div>

      <div className="supervisor-header-right">
        {/* CUSTOM LANGUAGE SWITCHER */}
        <LanguageSwitcher compact />

        {/* SUPERVISOR PROFILE */}
        <div className="supervisor-profile-wrapper">
          <button
            type="button"
            className="supervisor-profile-button"
            onClick={() =>
              setProfileOpen((previous) => !previous)
            }
            aria-expanded={profileOpen}
            aria-label="Open supervisor profile menu"
          >
            <div
              className="supervisor-profile-avatar notranslate"
              translate="no"
            >
              {initials}
            </div>

            <div className="supervisor-profile-details">
              <strong className="notranslate" translate="no">
                {supervisorName}
              </strong>

              <span>Supervisor</span>
            </div>

            <ChevronDown
              size={17}
              className={
                profileOpen
                  ? "profile-chevron open"
                  : "profile-chevron"
              }
            />
          </button>

          {profileOpen && (
            <>
              <button
                type="button"
                className="supervisor-dropdown-backdrop"
                aria-label="Close profile menu"
                onClick={() => setProfileOpen(false)}
              />

              <div className="supervisor-profile-dropdown">
                <div className="supervisor-dropdown-user">
                  <UserCircle size={19} />

                  <span className="notranslate" translate="no">
                    {supervisorName}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleSignOut}
                >
                  <LogOut size={17} />
                  Sign out
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export default SupervisorHeader;
