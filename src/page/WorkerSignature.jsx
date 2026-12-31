
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import {
  Check,
  X,
  CalendarDays,
  PenLine,
  Trash2,
  ShieldCheck,
  AlertCircle,
  RefreshCw,
  Lock,
} from "lucide-react";

import { supabase } from "../lib/supabaseClient";
import "./WorkerSignature.css";

async function hashToken(token) {
  if (!window.crypto?.subtle) {
    throw new Error("Secure signing requires HTTPS.");
  }

  const buffer = await window.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token)
  );

  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function formatMonth(month) {
  if (!month) return "";

  const [year, monthNumber] = month.split("-").map(Number);

  return new Date(year, monthNumber - 1, 1).toLocaleDateString(
    "en-US",
    { month: "long", year: "numeric" }
  );
}

function formatDate(date) {
  if (!date) return "";

  return new Date(`${date}T12:00:00`).toLocaleDateString(
    "en-US",
    {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    }
  );
}

function WorkerSignature() {
  const { token } = useParams();

  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const hasInkRef = useRef(false);

  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [signed, setSigned] = useState(false);
  const [exited, setExited] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadDetails = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      if (!token) {
        throw new Error("Signing token is missing.");
      }

      const tokenHash = await hashToken(token);

      const { data, error: rpcError } = await supabase.rpc(
        "get_monthly_employee_signing_details",
        {
          p_token_hash: tokenHash,
        }
      );

      if (rpcError) {
        console.error("Signing details RPC error:", {
          code: rpcError.code,
          message: rpcError.message,
          details: rpcError.details,
          hint: rpcError.hint,
        });

        throw new Error(
          rpcError.message || "Unable to retrieve attendance details."
        );
      }

      if (!data || !data.snapshot || !Array.isArray(data.snapshot.days)) {
        throw new Error(
          "The signing link did not return valid attendance information."
        );
      }

      setDetails(data);

      if (
        data.status === "signed" ||
        data.signed === true ||
        data.is_signed === true
      ) {
        setSigned(true);
        setSuccess(
          `Thank you, ${data.worker_name}, for working with ITina Belediyesi. This attendance record has already been signed.`
        );
      }
    } catch (err) {
      console.error("Loading employee signing page:", err);
      setError(err.message || "Unable to load attendance.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  const days = details?.snapshot?.days || [];

  const totals = useMemo(() => {
    return {
      present: days.filter((day) => day.status === "present").length,
      absent: days.filter((day) => day.status === "absent").length,
      unmarked: days.filter(
        (day) =>
          day.status !== "present" &&
          day.status !== "absent"
      ).length,
    };
  }, [days]);

  const month = details?.month_key || "";

  const calendar = useMemo(() => {
    if (!month) {
      return { offset: 0, daysInMonth: 0 };
    }

    const [year, monthNumber] = month.split("-").map(Number);

    return {
      offset: (new Date(year, monthNumber - 1, 1).getDay() + 6) % 7,
      daysInMonth: new Date(year, monthNumber, 0).getDate(),
    };
  }, [month]);

  const attendanceByDate = useMemo(() => {
    const map = {};

    days.forEach((day) => {
      map[day.date] = day.status;
    });

    return map;
  }, [days]);

  const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  useEffect(() => {
    if (!details || !canvasRef.current || signed) return;

    const canvas = canvasRef.current;
    const context = canvas.getContext("2d");

    context.clearRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = "#174f3b";
    context.lineWidth = 3.5;
    context.lineCap = "round";
    context.lineJoin = "round";

    hasInkRef.current = false;
  }, [details, signed]);

  function getPoint(event) {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();

    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function startDrawing(event) {
    if (saving || signed || !canvasRef.current) return;

    event.preventDefault();

    const canvas = canvasRef.current;

    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture may not be available on every device.
    }

    const point = getPoint(event);
    const context = canvas.getContext("2d");

    context.beginPath();
    context.moveTo(point.x, point.y);

    drawingRef.current = true;
    hasInkRef.current = true;
    setError("");
  }

  function draw(event) {
    if (!drawingRef.current || !canvasRef.current) return;

    event.preventDefault();

    const point = getPoint(event);
    const context = canvasRef.current.getContext("2d");

    context.lineTo(point.x, point.y);
    context.stroke();
  }

  function stopDrawing() {
    if (!drawingRef.current) return;

    drawingRef.current = false;

    const context = canvasRef.current?.getContext("2d");
    context?.closePath();
  }

  function clearSignature() {
    if (!canvasRef.current || saving) return;

    const canvas = canvasRef.current;
    const context = canvas.getContext("2d");

    context.clearRect(0, 0, canvas.width, canvas.height);

    hasInkRef.current = false;
    drawingRef.current = false;
    setError("");
  }

  async function submitSignature() {
    if (!details || !canvasRef.current) return;

    if (!hasInkRef.current) {
      setError("Please draw your signature inside the signature board.");
      return;
    }

    if (totals.present === 0) {
      setError("There are no recorded working days to confirm.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const signatureData = canvasRef.current.toDataURL("image/png");
      const tokenHash = await hashToken(token);

      const { data, error: rpcError } = await supabase.rpc(
        "sign_monthly_employee_attendance",
        {
          p_token_hash: tokenHash,
          p_signature_data: signatureData,
        }
      );

      if (rpcError) {
        console.error("Signature submission RPC error:", {
          code: rpcError.code,
          message: rpcError.message,
          details: rpcError.details,
          hint: rpcError.hint,
        });

        throw new Error(
          rpcError.message || "Unable to save your signature."
        );
      }

      if (!data?.success) {
        throw new Error(
          data?.message || "The server could not confirm your signature."
        );
      }

      setSigned(true);
      setSuccess(
        `Thank you, ${details.worker_name}, for working with ITina Belediyesi. Your attendance signature has been saved successfully.`
      );
    } catch (err) {
      console.error("Submitting employee signature:", err);
      setError(err.message || "Unable to save your signature.");
    } finally {
      setSaving(false);
    }
  }

  function cancelSigning() {
    setExited(true);
  }

  if (loading) {
    return (
      <main className="worker-signature-page">
        <div className="worker-modal-overlay">
          <div className="worker-loading-card">
            <RefreshCw size={32} className="worker-spin" />
            <h2>Loading attendance</h2>
            <p>Please wait while we retrieve your records.</p>
          </div>
        </div>
      </main>
    );
  }

  if (error && !details) {
    return (
      <main className="worker-signature-page">
        <div className="worker-modal-overlay">
          <section className="worker-signature-modal worker-error-card">
            <div className="worker-modal-top">
              <div className="worker-modal-brand">
                <ShieldCheck size={23} />
                <span>GRASSCUT PRO</span>
              </div>
            </div>

            <AlertCircle size={42} className="worker-error-icon" />

            <h2>Signing link unavailable</h2>
            <p>{error}</p>

            <button
              className="worker-primary-button"
              onClick={loadDetails}
            >
              <RefreshCw size={16} />
              Try again
            </button>
          </section>
        </div>
      </main>
    );
  }

  if (signed || exited) {
    return (
      <main className="worker-signature-page">
        <div className="worker-background-decoration" />
        <div className="worker-modal-overlay">
          <section className="worker-signature-modal worker-thank-you-modal">
            <header className="worker-modal-top">
              <div className="worker-modal-brand">
                <ShieldCheck size={23} />
                <span>ITina Belediyesi</span>
              </div>
            </header>

            <div className="worker-modal-content">
              <div className="worker-signed-success">
                <div className="worker-success-icon">
                  <ShieldCheck size={36} />
                </div>
                <h2>
                  {signed
                    ? "Attendance signed successfully"
                    : `Thank you, ${details.worker_name}!`}
                </h2>
                <p>
                  {signed
                    ? success
                    : `We appreciate your work with ITina Belediyesi. Your signature was not submitted.`}
                </p>
                <div className="worker-success-details">
                  <span>{details.worker_name}</span>
                  {signed && (
                    <strong>{totals.present} verified working days</strong>
                  )}
                  <small>{formatMonth(month)}</small>
                </div>
                <p className="worker-thank-you-close">
                  You may now close this page.
                </p>
              </div>
            </div>

            <footer className="worker-modal-footer">
              ITina Belediyesi · Itina Spaces. Better Living.
            </footer>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="worker-signature-page">
      <div className="worker-background-decoration" />

      <div className="worker-modal-overlay">
        <section className="worker-signature-modal">

          <header className="worker-modal-top">
            <div className="worker-modal-brand">
              <ShieldCheck size={23} />
              <span>ITina Belediyesi </span>
            </div>

            <button
              className="worker-close-button"
              onClick={cancelSigning}
              aria-label="Close signing page"
              disabled={saving}
            >
              <X size={21} />
            </button>
          </header>

          <div className="worker-modal-content">

            <div className="worker-employee-header">
              <div>
                <span className="worker-overline">EMPLOYEE SIGN-OFF</span>
                <h1>{details?.worker_name}</h1>
                <p>
                  {details?.group_name} · {formatMonth(month)}
                </p>
              </div>

              <div className="worker-month-icon">
                <CalendarDays size={21} />
              </div>
            </div>

            <div className="worker-confirmation-notice">
              <ShieldCheck size={20} />

              <p>
                Please review your attendance for{" "}
                <strong>{formatMonth(month)}</strong>. You are confirming
                the recorded attendance and working days shown below.
              </p>
            </div>

            <div className="worker-attendance-section">
              <div className="worker-section-heading">
                <div>
                  <h2>Attendance summary</h2>
                  <p>Review your recorded working days.</p>
                </div>
              </div>

              <div className="worker-summary-grid">
                <div className="worker-summary-item worked">
                  <span>Days worked</span>
                  <strong>{totals.present}</strong>
                </div>

                <div className="worker-summary-item absent">
                  <span>Days absent</span>
                  <strong>{totals.absent}</strong>
                </div>

                <div className="worker-summary-item unmarked">
                  <span>No record</span>
                  <strong>{totals.unmarked}</strong>
                </div>
              </div>

              <div className="worker-calendar-heading">
                <h2>Monthly attendance calendar</h2>
                <span>{formatMonth(month)}</span>
              </div>

              <div className="worker-calendar">
                <div className="worker-calendar-grid">
                  {weekdays.map((day) => (
                    <div className="worker-calendar-weekday" key={day}>
                      {day}
                    </div>
                  ))}

                  {Array.from(
                    { length: calendar.offset },
                    (_, index) => (
                      <div
                        key={`empty-${index}`}
                        className="worker-calendar-empty"
                      />
                    )
                  )}

                  {Array.from(
                    { length: calendar.daysInMonth },
                    (_, index) => {
                      const dayNumber = index + 1;
                      const date = `${month}-${String(dayNumber).padStart(2, "0")}`;
                      const status = attendanceByDate[date] || "unmarked";

                      return (
                        <div
                          key={date}
                          className={`worker-calendar-day ${
                            status === "present"
                              ? "day-present"
                              : status === "absent"
                                ? "day-absent"
                                : "day-unmarked"
                          }`}
                          title={`${formatDate(date)}: ${
                            status === "unmarked" ? "No record" : status
                          }`}
                        >
                          <strong>{dayNumber}</strong>

                          {status === "present" ? (
                            <Check size={14} />
                          ) : status === "absent" ? (
                            <X size={14} />
                          ) : (
                            <span>—</span>
                          )}
                        </div>
                      );
                    }
                  )}
                </div>
              </div>

              <div className="worker-calendar-legend">
                <span><i className="legend-green" /> Present</span>
                <span><i className="legend-red" /> Absent</span>
                <span><i className="legend-grey" /> No record</span>
              </div>

              <div className="worker-total-worked">
                <div>
                  <span>Total days worked</span>
                  <strong>{totals.present} days</strong>
                </div>

                <ShieldCheck size={24} />
              </div>
            </div>

            <div className="worker-signature-divider" />

            <div className="worker-signature-instructions">
              <div>
                <h2>Draw your signature below</h2>
                <p>Finger · Mouse · Stylus</p>
              </div>
              <PenLine size={19} />
            </div>

            <div className="worker-signature-board">
              <canvas
                ref={canvasRef}
                width={1000}
                height={300}
                onPointerDown={startDrawing}
                onPointerMove={draw}
                onPointerUp={stopDrawing}
                onPointerCancel={stopDrawing}
                onLostPointerCapture={stopDrawing}
              />

              {!hasInkRef.current && (
                <span className="worker-sign-hint">Sign here</span>
              )}

              <div className="worker-board-caption">
                Employee signature
              </div>
            </div>

            {error && (
              <div className="worker-signature-error">
                <AlertCircle size={17} />
                {error}
              </div>
            )}

            <div className="worker-signature-actions">
              <button
                className="worker-clear-button"
                onClick={clearSignature}
                disabled={saving}
              >
                <Trash2 size={17} />
                Clear
              </button>

              <div className="worker-action-right">
                <button
                  className="worker-cancel-button"
                  onClick={cancelSigning}
                  disabled={saving}
                >
                  Back
                </button>

                <button
                  className="worker-submit-button"
                  onClick={submitSignature}
                  disabled={saving}
                >
                  {saving ? (
                    <RefreshCw size={17} className="worker-spin" />
                  ) : (
                    <Check size={18} />
                  )}

                  {saving ? "Saving..." : "Save signature"}
                </button>
              </div>
            </div>

            <div className="worker-security-note">
              <Lock size={15} />
              Your signature is securely linked to this attendance
              record. This signing link can only be used once.
            </div>
          </div>

          <footer className="worker-modal-footer">
            ITina Belediyesi · Itina Spaces. Better Living.
          </footer>
        </section>
      </div>
    </main>
  );
}

export default WorkerSignature;
