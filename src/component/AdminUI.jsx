import { useEffect } from "react";
import { X, CheckCircle2, AlertCircle } from "lucide-react";

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="gc-page-head">
      <div>
        <h2 className="gc-page-title">{title}</h2>
        {subtitle && <p className="gc-page-sub">{subtitle}</p>}
      </div>
      {children && <div className="gc-page-actions">{children}</div>}
    </div>
  );
}

export function Feedback({ notice, onClose }) {
  if (!notice) return null;
  const isError = notice.type === "error";
  const Icon = isError ? AlertCircle : CheckCircle2;
  return (
    <div className={`gc-notice ${isError ? "gc-notice--error" : ""}`} role={isError ? "alert" : "status"}>
      <Icon className="gc-notice-icon" />
      <div className="gc-notice-body">
        <p className="gc-notice-title">{notice.title}</p>
        {notice.text && <p className="gc-notice-text">{notice.text}</p>}
      </div>
      <button type="button" className="gc-notice-close" onClick={onClose} aria-label="Dismiss">
        <X size={20} />
      </button>
    </div>
  );
}

export function Modal({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="gc-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="gc-modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="gc-modal-head">
          <h3>{title}</h3>
          <button type="button" className="gc-notice-close" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, id, hint, children }) {
  return (
    <div className="gc-field">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && <small>{hint}</small>}
    </div>
  );
}

export function StatusPill({ status }) {
  const key = String(status).replace(/\s+/g, "-");
  return <span className={`gc-pill gc-pill--${key}`}>{status}</span>;
}

// Address of an admin page. The dashboard is /admin, the others are /admin?page=<key>
export const adminHref = (key) => (key === "dashboard" ? "/admin" : `/admin?page=${key}`);