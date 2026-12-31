
import { useEffect, useState } from "react";
import {
  UserRound,
  LockKeyhole,
  Building2,
  Users,
  ClipboardList,
  Settings,
  ShieldCheck,
  Save,
  Eye,
  EyeOff,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Mail,
  Phone,
  MapPin,
  BriefcaseBusiness,
  Clock,
  KeyRound,
} from "lucide-react";

import { supabase } from "../lib/supabaseClient";
import "./AdminSettings.css";

const COMPANY_STORAGE_KEY = "itina-belediyesi-company-settings";

const DEFAULT_COMPANY = {
  name: "ITina Belediyesi",
  email: "",
  phone: "",
  address: "",
  website: "",
};

const NAVIGATION = [
  {
    id: "profile",
    label: "Admin Profile",
    description: "Personal account details",
    icon: UserRound,
  },
  {
    id: "security",
    label: "Security",
    description: "Password and account security",
    icon: LockKeyhole,
  },
  {
    id: "company",
    label: "Company Information",
    description: "Organisation details",
    icon: Building2,
  },
  {
    id: "users",
    label: "User Management",
    description: "Manage system access",
    icon: Users,
  },
  {
    id: "activity",
    label: "Activity Log",
    description: "System activity history",
    icon: ClipboardList,
  },
  {
    id: "system",
    label: "System Information",
    description: "Application information",
    icon: Settings,
  },
];

export default function AdminSettings() {
  const [activeSection, setActiveSection] = useState("profile");

  const [admin, setAdmin] = useState({
    name: "",
    email: "",
  });

  const [passwords, setPasswords] = useState({
    newPassword: "",
    confirmPassword: "",
  });

  const [company, setCompany] = useState(DEFAULT_COMPANY);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({
    type: "",
    text: "",
  });

  useEffect(() => {
    loadSettings();
  }, []);

  const showMessage = (type, text) => {
    setMessage({ type, text });

    window.setTimeout(() => {
      setMessage({ type: "", text: "" });
    }, 4500);
  };

  const loadSettings = async () => {
    setLoading(true);

    try {
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();

      if (error) throw error;

      if (user) {
        setAdmin({
          name:
            user.user_metadata?.full_name ||
            user.user_metadata?.name ||
            "",
          email: user.email || "",
        });
      }

      const savedCompany = localStorage.getItem(COMPANY_STORAGE_KEY);

      if (savedCompany) {
        try {
          setCompany({
            ...DEFAULT_COMPANY,
            ...JSON.parse(savedCompany),
          });
        } catch {
          setCompany(DEFAULT_COMPANY);
        }
      }
    } catch (error) {
      showMessage(
        "error",
        error.message || "Unable to load settings."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleProfileSave = async (event) => {
    event.preventDefault();

    if (!admin.name.trim()) {
      showMessage("error", "Please enter your full name.");
      return;
    }

    setSaving(true);

    try {
      const { error } = await supabase.auth.updateUser({
        data: {
          full_name: admin.name.trim(),
        },
      });

      if (error) throw error;

      showMessage("success", "Your profile has been updated.");
    } catch (error) {
      showMessage("error", error.message || "Unable to update profile.");
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordSave = async (event) => {
    event.preventDefault();

    if (passwords.newPassword.length < 8) {
      showMessage(
        "error",
        "Your new password must contain at least 8 characters."
      );
      return;
    }

    if (passwords.newPassword !== passwords.confirmPassword) {
      showMessage("error", "Your passwords do not match.");
      return;
    }

    setSaving(true);

    try {
      const { error } = await supabase.auth.updateUser({
        password: passwords.newPassword,
      });

      if (error) throw error;

      setPasswords({
        newPassword: "",
        confirmPassword: "",
      });

      showMessage("success", "Your password has been changed.");
    } catch (error) {
      showMessage("error", error.message || "Unable to change password.");
    } finally {
      setSaving(false);
    }
  };

  const handleCompanySave = (event) => {
    event.preventDefault();

    if (!company.name.trim()) {
      showMessage("error", "Company name is required.");
      return;
    }

    try {
      localStorage.setItem(
        COMPANY_STORAGE_KEY,
        JSON.stringify(company)
      );

      showMessage("success", "Company information saved in this browser.");
    } catch {
      showMessage("error", "Unable to save company information.");
    }
  };

  const updateCompany = (field, value) => {
    setCompany((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const renderHeading = (title, description, Icon) => (
    <div className="settings-panel-heading">
      <div className="settings-panel-icon">
        <Icon size={22} />
      </div>

      <div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
    </div>
  );

  const renderProfile = () => (
    <>
      {renderHeading(
        "Admin Profile",
        "Manage your administrator account information.",
        UserRound
      )}

      <div className="settings-profile-card">
        <div className="settings-avatar">
          <UserRound size={27} />
        </div>

        <div>
          <strong>{admin.name || "Administrator"}</strong>
          <span>{admin.email || "No email available"}</span>
          <small>ADMINISTRATOR ACCOUNT</small>
        </div>

        <ShieldCheck className="settings-verified" size={23} />
      </div>

      <form onSubmit={handleProfileSave}>
        <div className="settings-form-group">
          <label htmlFor="admin-name">Full Name</label>

          <div className="settings-input-wrapper">
            <UserRound size={18} />

            <input
              id="admin-name"
              type="text"
              placeholder="Enter your full name"
              value={admin.name}
              onChange={(event) =>
                setAdmin((previous) => ({
                  ...previous,
                  name: event.target.value,
                }))
              }
            />
          </div>
        </div>

        <div className="settings-form-group">
          <label htmlFor="admin-email">Email Address</label>

          <div className="settings-input-wrapper settings-input-disabled">
            <Mail size={18} />

            <input
              id="admin-email"
              type="email"
              value={admin.email}
              disabled
            />
          </div>

          <small>
            Your email address is managed through your authentication account.
          </small>
        </div>

        <div className="settings-form-actions">
          <button
            type="submit"
            className="settings-save-button"
            disabled={saving}
          >
            <Save size={16} />
            {saving ? "Saving..." : "Save Profile"}
          </button>
        </div>
      </form>
    </>
  );

  const renderSecurity = () => (
    <>
      {renderHeading(
        "Security Settings",
        "Protect your administrator account.",
        LockKeyhole
      )}

      <div className="settings-security-notice">
        <ShieldCheck size={23} />

        <div>
          <strong>Keep your account secure</strong>
          <p>
            Use a strong password that is difficult to guess.
            We recommend using at least 8 characters.
          </p>
        </div>
      </div>

      <form onSubmit={handlePasswordSave}>
        <div className="settings-form-group">
          <label htmlFor="new-password">New Password</label>

          <div className="settings-input-wrapper">
            <KeyRound size={18} />

            <input
              id="new-password"
              type={showPassword ? "text" : "password"}
              placeholder="Enter new password"
              value={passwords.newPassword}
              onChange={(event) =>
                setPasswords((previous) => ({
                  ...previous,
                  newPassword: event.target.value,
                }))
              }
            />

            <button
              type="button"
              className="settings-password-toggle"
              onClick={() => setShowPassword((previous) => !previous)}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          <small>Minimum 8 characters.</small>
        </div>

        <div className="settings-form-group">
          <label htmlFor="confirm-password">Confirm New Password</label>

          <div className="settings-input-wrapper">
            <LockKeyhole size={18} />

            <input
              id="confirm-password"
              type={showConfirmPassword ? "text" : "password"}
              placeholder="Confirm your new password"
              value={passwords.confirmPassword}
              onChange={(event) =>
                setPasswords((previous) => ({
                  ...previous,
                  confirmPassword: event.target.value,
                }))
              }
            />

            <button
              type="button"
              className="settings-password-toggle"
              onClick={() =>
                setShowConfirmPassword((previous) => !previous)
              }
              aria-label={
                showConfirmPassword ? "Hide password" : "Show password"
              }
            >
              {showConfirmPassword ? (
                <EyeOff size={18} />
              ) : (
                <Eye size={18} />
              )}
            </button>
          </div>
        </div>

        <div className="settings-form-actions">
          <button
            type="submit"
            className="settings-save-button"
            disabled={saving}
          >
            <LockKeyhole size={16} />
            {saving ? "Updating..." : "Update Password"}
          </button>
        </div>
      </form>
    </>
  );

  const renderCompany = () => (
    <>
      {renderHeading(
        "Company Information",
        "Manage the organisation's contact and business details.",
        Building2
      )}

      <div className="settings-company-banner">
        <div className="settings-company-symbol">
          <Building2 size={28} />
        </div>

        <div>
          <span>ORGANISATION</span>
          <h3>{company.name || "ITina Belediyesi"}</h3>
          <p>Company profile and contact information</p>
        </div>
      </div>

      <form onSubmit={handleCompanySave}>
        <div className="settings-form-group">
          <label htmlFor="company-name">Company Name</label>

          <div className="settings-input-wrapper">
            <Building2 size={18} />

            <input
              id="company-name"
              type="text"
              value={company.name}
              onChange={(event) =>
                updateCompany("name", event.target.value)
              }
              placeholder="Company name"
            />
          </div>
        </div>

        <div className="settings-form-group">
          <label htmlFor="company-email">Official Email</label>

          <div className="settings-input-wrapper">
            <Mail size={18} />

            <input
              id="company-email"
              type="email"
              value={company.email}
              onChange={(event) =>
                updateCompany("email", event.target.value)
              }
              placeholder="company@example.com"
            />
          </div>
        </div>

        <div className="settings-form-group">
          <label htmlFor="company-phone">Phone Number</label>

          <div className="settings-input-wrapper">
            <Phone size={18} />

            <input
              id="company-phone"
              type="tel"
              value={company.phone}
              onChange={(event) =>
                updateCompany("phone", event.target.value)
              }
              placeholder="Enter company phone number"
            />
          </div>
        </div>

        <div className="settings-form-group">
          <label htmlFor="company-address">Company Address</label>

          <div className="settings-input-wrapper">
            <MapPin size={18} />

            <input
              id="company-address"
              type="text"
              value={company.address}
              onChange={(event) =>
                updateCompany("address", event.target.value)
              }
              placeholder="Enter company address"
            />
          </div>
        </div>

        <div className="settings-form-group">
          <label htmlFor="company-website">Website</label>

          <div className="settings-input-wrapper">
            <BriefcaseBusiness size={18} />

            <input
              id="company-website"
              type="text"
              value={company.website}
              onChange={(event) =>
                updateCompany("website", event.target.value)
              }
              placeholder="https://example.com"
            />
          </div>
        </div>


        <div className="settings-form-actions">
          <button
            type="submit"
            className="settings-save-button"
          >
            <Save size={16} />
            Save Company Information
          </button>
        </div>
      </form>
    </>
  );

  const renderUsers = () => (
    <>
      {renderHeading(
        "User Management",
        "Manage people who have access to the ITina Belediyesi system.",
        Users
      )}

      <div className="settings-feature-card">
        <div className="settings-feature-icon">
          <Users size={27} />
        </div>

        <div className="settings-feature-content">
          <h3>Manage System Users</h3>

          <p>
            This section is reserved for managing administrator,
            supervisor and other staff accounts.
          </p>
        </div>
      </div>

      <div className="settings-info-grid">
        <div className="settings-info-card">
          <span>Account Management</span>
          <strong>Create and manage accounts</strong>
          <p>
            Add new users, update account details and deactivate access.
          </p>
        </div>

        <div className="settings-info-card">
          <span>Access Permissions</span>
          <strong>Control user roles</strong>
          <p>
            Assign appropriate permissions to administrators and supervisors.
          </p>
        </div>

        <div className="settings-info-card">
          <span>Account Security</span>
          <strong>Protect system access</strong>
          <p>
            Manage account status and access restrictions.
          </p>
        </div>
      </div>

      <div className="settings-info-message">
        <ShieldCheck size={19} />

        <p>
          User creation and permission changes must be handled through
          a secure backend using the Supabase Admin API. They cannot
          safely be performed directly from this browser page.
        </p>
      </div>
    </>
  );

  const renderActivity = () => (
    <>
      {renderHeading(
        "Activity Log",
        "Review important actions performed in the system.",
        ClipboardList
      )}

      <div className="settings-activity-empty">
        <div className="settings-activity-icon">
          <Clock size={30} />
        </div>

        <h3>Activity History</h3>

        <p>
          This section will display system activities such as attendance
          updates, employee changes, group changes and administrator actions.
        </p>

        <span className="settings-status-label">
          <span />
          Awaiting activity log database connection
        </span>
      </div>

      <div className="settings-info-message">
        <ClipboardList size={19} />

        <p>
          Real activity records require an activity log table in Supabase
          and logging logic in the relevant pages. No activity records
          are currently being generated by this Settings page.
        </p>
      </div>
    </>
  );

  const renderSystem = () => (
    <>
      {renderHeading(
        "System Information",
        "Application and platform information.",
        Settings
      )}

      <div className="settings-system-brand">
        <div className="settings-system-logo">
          <Building2 size={29} />
        </div>

        <div>
          <h3>ITina Belediyesi</h3>
          <p>Administration and Workforce Management System</p>
        </div>
      </div>

      <div className="settings-system-list">
        <div>
          <span>Company</span>
          <strong>ITina Belediyesi</strong>
        </div>

        <div>
          <span>Application</span>
          <strong>Grasscut Pro</strong>
        </div>

        <div>
          <span>Platform</span>
          <strong>Web Application</strong>
        </div>

        <div>
          <span>Authentication</span>
          <strong>Supabase Auth</strong>
        </div>

        <div>
          <span>Account</span>
          <strong className="settings-account-status">
            <CheckCircle2 size={15} />
            Connected
          </strong>
        </div>
      </div>

      <div className="settings-info-message">
        <ShieldCheck size={19} />

        <p>
          Your application uses Supabase for authentication and backend
          services.
        </p>
      </div>
    </>
  );

  const renderActiveSection = () => {
    switch (activeSection) {
      case "profile":
        return renderProfile();

      case "security":
        return renderSecurity();

      case "company":
        return renderCompany();

      case "users":
        return renderUsers();

      case "activity":
        return renderActivity();

      case "system":
        return renderSystem();

      default:
        return renderProfile();
    }
  };

  if (loading) {
    return (
      <div className="admin-settings-page">
        <div className="settings-loading">
          <RefreshCw size={28} className="settings-spin" />
          <p>Loading settings...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-settings-page">
      <div className="admin-settings-header">
        <div>
          <span className="admin-settings-eyebrow">
            ITINA BELEDIYESI / ADMINISTRATION
          </span>

          <h1>Settings</h1>

          <p>
            Manage your organisation, administrator account and system
            configuration.
          </p>
        </div>

        <div className="admin-settings-header-icon">
          <Settings size={25} />
        </div>
      </div>

      {message.text && (
        <div
          className={`settings-alert ${
            message.type === "success"
              ? "settings-alert-success"
              : "settings-alert-error"
          }`}
        >
          {message.type === "success" ? (
            <CheckCircle2 size={19} />
          ) : (
            <AlertCircle size={19} />
          )}

          <span>{message.text}</span>
        </div>
      )}

      <div className="admin-settings-layout">
        <aside className="admin-settings-sidebar">
          <div className="settings-sidebar-heading">
            SETTINGS MENU
          </div>

          {NAVIGATION.map((item) => {
            const Icon = item.icon;

            return (
              <button
                key={item.id}
                type="button"
                className={`settings-nav-item ${
                  activeSection === item.id ? "active" : ""
                }`}
                onClick={() => {
                  setActiveSection(item.id);
                  setMessage({ type: "", text: "" });
                }}
              >
                <Icon size={19} />

                <span>
                  <strong>{item.label}</strong>
                  <small>{item.description}</small>
                </span>
              </button>
            );
          })}
        </aside>

        <main className="admin-settings-content">
          {renderActiveSection()}
        </main>
      </div>
    </div>
  );
}
