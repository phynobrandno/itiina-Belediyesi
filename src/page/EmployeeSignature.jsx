
import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Check, X, PenLine, RefreshCw, AlertCircle } from "lucide-react";
import { supabase } from "../lib/supabaseClient";
import "./EmployeeSignature.css";

async function hashToken(token) {
  const bytes = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest("SHA-256", bytes);

  return Array.from(new Uint8Array(digest))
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

export default function EmployeeSignature() {
  const { token } = useParams();
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const inkRef = useRef(false);

  const [details, setDetails] = useState(null);
  const [tokenHash, setTokenHash] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadSigningDetails() {
      setLoading(true);
      setError("");

      try {
        if (!token || !window.crypto?.subtle) {
          throw new Error("This signing link cannot be opened securely.");
        }

        const hashed = await hashToken(token);

        const { data, error: rpcError } = await supabase.rpc(
          "get_employee_signing_details",
          { p_token_hash: hashed }
        );

        if (rpcError) throw rpcError;

        if (active) {
          setTokenHash(hashed);
          setDetails(data);
        }
      } catch (err) {
        if (active) {
          setError(err.message || "Unable to open this signing link.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadSigningDetails();

    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    if (!details || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const context = canvas.getContext("2d");

    context.clearRect(0, 0, canvas.width, canvas.height);
    context.lineWidth = 3;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = "#174f3b";

    inkRef.current = false;
  }, [details]);

  function getPoint(event) {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();

    return {
      x: (event.clientX - rect.left) * canvas.width / rect.width,
      y: (event.clientY - rect.top) * canvas.height / rect.height,
    };
  }

  function startDrawing(event) {
    const canvas = canvasRef.current;
    if (!canvas || saving) return;

    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);

    const point = getPoint(event);
    const context = canvas.getContext("2d");

    context.beginPath();
    context.moveTo(point.x, point.y);

    drawingRef.current = true;
    inkRef.current = true;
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
    drawingRef.current = false;
  }

  function clearSignature() {
    const canvas = canvasRef.current;
    if (!canvas) return;

    canvas.getContext("2d").clearRect(
      0, 0, canvas.width, canvas.height
    );

    inkRef.current = false;
  }

  async function submitSignature() {
    if (!canvasRef.current || !inkRef.current) {
      setError("Please sign inside the signature box first.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const signatureData = canvasRef.current.toDataURL("image/png");

      const { error: submitError } = await supabase.rpc(
        "submit_employee_monthly_signature",
        {
          p_token_hash: tokenHash,
          p_signature_data: signatureData,
        }
      );

      if (submitError) throw submitError;

      setSuccess(true);
    } catch (err) {
      setError(err.message || "Unable to save your signature.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <main className="employee-signature-page">
        <div className="employee-signature-card">
          <RefreshCw className="employee-signature-spinner" size={30} />
          <p>Loading your attendance record...</p>
        </div>
      </main>
    );
  }

  if (error && !details) {
    return (
      <main className="employee-signature-page">
        <div className="employee-signature-card">
          <div className="employee-signature-brand">GRASSCUT PRO</div>
          <AlertCircle size={42} color="#c0392b" />
          <h1>Signing link unavailable</h1>
          <p>{error}</p>
          <p>Contact your supervisor for a new signing link.</p>
        </div>
      </main>
    );
  }

  if (success) {
    return (
      <main className="employee-signature-page">
        <div className="employee-signature-card employee-signature-complete">
          <div className="employee-signature-success-icon">
            <Check size={35} />
          </div>
          <div className="employee-signature-brand">GRASSCUT PRO</div>
          <h1>Signature submitted!</h1>
          <p>
            Thank you, {details.worker_name}. Your monthly attendance
            signature has been saved successfully.
          </p>
          <p>
            {details.group_name} · {formatMonth(details.month_key)}
          </p>
          <strong>You may now close this page.</strong>
        </div>
      </main>
    );
  }

  const snapshot = details?.attendance_snapshot || {};
  const days = snapshot.days || [];
  const totals = snapshot.totals || {};

  return (
    <main className="employee-signature-page">
      <div className="employee-signature-card">
        <div className="employee-signature-brand">
          GRASSCUT PRO
          <span>MONTHLY ATTENDANCE VERIFICATION</span>
        </div>

        <h1>Review your attendance</h1>
        <p className="employee-signature-intro">
          Please confirm your attendance record before signing.
        </p>

        <div className="employee-signature-identity">
          <div>
            <span>Employee</span>
            <strong>{details.worker_name}</strong>
          </div>
          <div>
            <span>Group</span>
            <strong>{details.group_name}</strong>
          </div>
          <div>
            <span>Attendance month</span>
            <strong>{formatMonth(details.month_key)}</strong>
          </div>
        </div>

        <div className="employee-signature-totals">
          <div>
            <span>Present</span>
            <strong>{totals.present || 0}</strong>
          </div>
          <div>
            <span>Absent</span>
            <strong>{totals.absent || 0}</strong>
          </div>
          <div>
            <span>No record</span>
            <strong>{totals.unmarked || 0}</strong>
          </div>
        </div>

        <div className="employee-signature-record">
          <h3>Daily attendance</h3>

          <div className="employee-signature-days">
            {days.map((day) => (
              <div key={day.date}>
                <span>{day.date}</span>
                <strong className={`status-${day.status}`}>
                  {day.status === "present"
                    ? "Present"
                    : day.status === "absent"
                      ? "Absent"
                      : "No record"}
                </strong>
              </div>
            ))}
          </div>
        </div>

        <div className="employee-signature-disclaimer">
          I confirm that I have reviewed the attendance information
          displayed above and acknowledge this monthly attendance record.
        </div>

        <div className="employee-signature-drawing-heading">
          <div>
            <PenLine size={19} />
            <strong>Your signature</strong>
          </div>
          <span>Sign using your finger below</span>
        </div>

        <div className="employee-signature-canvas-container">
          <canvas
            ref={canvasRef}
            width={900}
            height={260}
            onPointerDown={startDrawing}
            onPointerMove={draw}
            onPointerUp={stopDrawing}
            onPointerCancel={stopDrawing}
            onPointerLeave={stopDrawing}
          />
          <span>Sign here</span>
        </div>

        {error && (
          <div className="employee-signature-error">
            <AlertCircle size={17} />
            {error}
          </div>
        )}

        <div className="employee-signature-actions">
          <button
            type="button"
            className="employee-signature-clear"
            onClick={clearSignature}
            disabled={saving}
          >
            <X size={17} /> Clear
          </button>

          <button
            type="button"
            className="employee-signature-submit"
            onClick={submitSignature}
            disabled={saving}
          >
            <Check size={18} />
            {saving ? "Submitting..." : "Confirm and Submit"}
          </button>
        </div>

        <p className="employee-signature-footer">
          Your signature is securely recorded for this monthly attendance.
        </p>
      </div>
    </main>
  );
}
