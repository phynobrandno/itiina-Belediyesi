import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, Check, RefreshCw, Users, X } from "lucide-react";
import { fetchAllRows, formatMonth } from "../lib/adminApi";
import { supabase } from "../lib/supabaseClient";
import "./AdminAttendance.css";

function getMonthRange(monthKey) {
  if (!/^\d{4}-\d{2}$/.test(monthKey || "")) {
    throw new Error("Select a valid attendance month.");
  }

  const [year, monthNumber] = monthKey.split("-").map(Number);

  if (monthNumber < 1 || monthNumber > 12) {
    throw new Error("Select a valid attendance month.");
  }

  return {
    start: `${monthKey}-01`,
    end: new Date(Date.UTC(year, monthNumber, 1))
      .toISOString()
      .slice(0, 10),
    dayCount: new Date(year, monthNumber, 0).getDate(),
  };
}

function formatDay(dateKey) {
  return new Date(`${dateKey}T12:00:00`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function getSignatureLabel(signature) {
  if (!signature) return "Not authorized";
  if (signature.status === "signed" && signature.signature_data) {
    return "Signed";
  }
  if (signature.status === "signed") return "Signed · image unavailable";
  if (signature.status === "authorized") return "Awaiting signature";
  return signature.status || "Not authorized";
}

export default function AdminAttendance({ month }) {
  const [groups, setGroups] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [signatures, setSignatures] = useState([]);
  const [selectedGroup, setSelectedGroup] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const monthRange = useMemo(() => getMonthRange(month), [month]);

  const loadAttendance = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [groupRows, workerRows, attendanceRows, signatureRows] =
        await Promise.all([
          fetchAllRows(() =>
            supabase
              .from("groups")
              .select("id, name")
              .order("name")
              .order("id")
          ),
          fetchAllRows(() =>
            supabase
              .from("workers")
              .select("id, worker_code, full_name, group_id")
              .order("full_name")
              .order("id")
          ),
          fetchAllRows(() =>
            supabase
              .from("attendance")
              .select("id, worker_id, work_date, status")
              .gte("work_date", monthRange.start)
              .lt("work_date", monthRange.end)
              .order("work_date")
              .order("id")
          ),
          fetchAllRows(() =>
            supabase
              .from("monthly_attendance_signatures")
              .select(
                "id, worker_id, group_id, month_key, status, signature_data, signed_at"
              )
              .eq("month_key", month)
              .order("id")
          ),
        ]);

      setGroups(groupRows);
      setWorkers(workerRows);
      setAttendance(attendanceRows);
      setSignatures(signatureRows);
    } catch (loadError) {
      console.error("Loading admin attendance:", loadError);
      setError(loadError.message || "Unable to load attendance records.");
    } finally {
      setLoading(false);
    }
  }, [month, monthRange]);

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  const dates = useMemo(
    () =>
      Array.from(
        { length: monthRange.dayCount },
        (_, index) =>
          `${month}-${String(index + 1).padStart(2, "0")}`
      ),
    [month, monthRange.dayCount]
  );

  const attendanceByWorker = useMemo(() => {
    const recordsByWorker = new Map();

    attendance.forEach((record) => {
      if (!recordsByWorker.has(record.worker_id)) {
        recordsByWorker.set(record.worker_id, new Map());
      }

      recordsByWorker.get(record.worker_id).set(
        record.work_date,
        record.status
      );
    });

    return recordsByWorker;
  }, [attendance]);

  const signatureByWorker = useMemo(
    () => new Map(signatures.map((signature) => [signature.worker_id, signature])),
    [signatures]
  );

  const visibleGroups = useMemo(
    () =>
      selectedGroup === "all"
        ? groups
        : groups.filter((group) => group.id === selectedGroup),
    [groups, selectedGroup]
  );

  const visibleWorkers = useMemo(
    () =>
      workers.filter((worker) =>
        visibleGroups.some((group) => group.id === worker.group_id)
      ),
    [visibleGroups, workers]
  );

  const workerIds = useMemo(
    () => new Set(visibleWorkers.map((worker) => worker.id)),
    [visibleWorkers]
  );

  const presentCount = attendance.filter(
    (record) =>
      workerIds.has(record.worker_id) && record.status === "present"
  ).length;
  const absentCount = attendance.filter(
    (record) =>
      workerIds.has(record.worker_id) && record.status === "absent"
  ).length;
  const signedCount = signatures.filter(
    (signature) =>
      workerIds.has(signature.worker_id) && signature.status === "signed"
  ).length;

  return (
    <section className="admin-attendance-page">
      <header className="admin-attendance-header">
        <div>
          <span className="admin-attendance-eyebrow">ADMIN WORKSPACE</span>
          <h1>Group attendance</h1>
          <p>
            Review employees’ daily attendance and monthly signatures for{" "}
            {formatMonth(month)}.
          </p>
        </div>

        <div className="admin-attendance-controls">
          <label htmlFor="admin-attendance-group">Group</label>
          <select
            id="admin-attendance-group"
            value={selectedGroup}
            onChange={(event) => setSelectedGroup(event.target.value)}
          >
            <option value="all">All groups</option>
            {groups.map((group) => (
              <option
                value={group.id}
                key={group.id}
                className="notranslate"
                translate="no"
              >
                {group.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="admin-attendance-refresh"
            onClick={loadAttendance}
            disabled={loading}
          >
            <RefreshCw size={16} className={loading ? "is-spinning" : ""} />
            Refresh
          </button>
        </div>
      </header>

      <div className="admin-attendance-month">
        <CalendarDays size={17} />
        <span>{formatMonth(month)}</span>
      </div>

      {error && (
        <div className="admin-attendance-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={loadAttendance} disabled={loading}>
            Try again
          </button>
        </div>
      )}

      {!error && !loading && groups.length === 0 && (
        <div className="admin-attendance-empty">
          <Users size={30} />
          <h2>No groups found</h2>
          <p>Create a group before reviewing its attendance.</p>
        </div>
      )}

      {!error && groups.length > 0 && (
        <>
          <div className="admin-attendance-summary">
            <article>
              <span>Groups shown</span>
              <strong>{visibleGroups.length}</strong>
            </article>
            <article>
              <span>Employees</span>
              <strong>{visibleWorkers.length}</strong>
            </article>
            <article>
              <span>Present records</span>
              <strong>{presentCount}</strong>
            </article>
            <article>
              <span>Absent records</span>
              <strong>{absentCount}</strong>
            </article>
            <article>
              <span>Signed</span>
              <strong>{signedCount}</strong>
            </article>
          </div>

          {loading ? (
            <div className="admin-attendance-loading" role="status">
              <RefreshCw size={21} className="is-spinning" />
              Loading group attendance…
            </div>
          ) : (
            <div className="admin-attendance-groups">
              {visibleGroups.map((group) => {
                const groupWorkers = workers.filter(
                  (worker) => worker.group_id === group.id
                );
                const groupSignatures = groupWorkers.filter(
                  (worker) =>
                    signatureByWorker.get(worker.id)?.status === "signed"
                ).length;

                return (
                  <section
                    className="admin-attendance-group"
                    key={group.id}
                  >
                    <header className="admin-attendance-group-header">
                      <div>
                        <span>GROUP</span>
                        <h2>
                          <span className="notranslate" translate="no">
                            {group.name}
                          </span>
                        </h2>
                      </div>
                      <div className="admin-attendance-group-counts">
                        <span>{groupWorkers.length} employees</span>
                        <span>{groupSignatures} signed</span>
                      </div>
                    </header>

                    {groupWorkers.length === 0 ? (
                      <p className="admin-attendance-group-empty">
                        No employees are assigned to this group.
                      </p>
                    ) : (
                      <div
                        className="admin-attendance-table-wrap"
                        role="region"
                        aria-label={`${group.name} monthly attendance`}
                        tabIndex={0}
                      >
                        <table className="admin-attendance-table">
                          <thead>
                            <tr>
                              <th className="employee-column">Employee</th>
                              {dates.map((date) => (
                                <th key={date} title={formatDay(date)}>
                                  {date.slice(-2)}
                                </th>
                              ))}
                              <th className="attendance-total present-total">
                                Present
                              </th>
                              <th className="attendance-total absent-total">
                                Absent
                              </th>
                              <th className="signature-column">Signature</th>
                            </tr>
                          </thead>
                          <tbody>
                            {groupWorkers.map((worker) => {
                              const dayStatuses =
                                attendanceByWorker.get(worker.id);
                              const signature =
                                signatureByWorker.get(worker.id);
                              const workerRecords = attendance.filter(
                                (record) =>
                                  record.worker_id === worker.id
                              );
                              const workedDays = workerRecords.filter(
                                (record) => record.status === "present"
                              ).length;
                              const absentDays = workerRecords.filter(
                                (record) => record.status === "absent"
                              ).length;

                              return (
                                <tr key={worker.id}>
                                  <th
                                    className="employee-column"
                                    scope="row"
                                  >
                                    <strong
                                      className="notranslate"
                                      translate="no"
                                    >
                                      {worker.full_name}
                                    </strong>
                                    <small>
                                      {worker.worker_code ? (
                                        <span className="notranslate" translate="no">
                                          {worker.worker_code}
                                        </span>
                                      ) : (
                                        "Employee"
                                      )}
                                    </small>
                                  </th>
                                  {dates.map((date) => {
                                    const status = dayStatuses?.get(date);

                                    return (
                                      <td
                                        key={date}
                                        className={`attendance-day ${
                                          status || "unmarked"
                                        }`}
                                        title={`${formatDay(date)}: ${
                                          status || "No record"
                                        }`}
                                        aria-label={`${worker.full_name}, ${formatDay(date)}: ${
                                          status || "No record"
                                        }`}
                                      >
                                        {status === "present" ? (
                                          <Check size={13} />
                                        ) : status === "absent" ? (
                                          <X size={13} />
                                        ) : (
                                          <span>—</span>
                                        )}
                                      </td>
                                    );
                                  })}
                                  <td className="attendance-total present-total">
                                    {workedDays}
                                  </td>
                                  <td className="attendance-total absent-total">
                                    {absentDays}
                                  </td>
                                  <td className="signature-column">
                                    {signature?.signature_data ? (
                                      <div className="admin-attendance-signed">
                                        <img
                                          src={signature.signature_data}
                                          alt={`${worker.full_name} signature`}
                                        />
                                        <span>{getSignatureLabel(signature)}</span>
                                      </div>
                                    ) : (
                                      <span
                                        className={`admin-attendance-signature-status ${
                                          signature?.status === "signed"
                                            ? "is-signed"
                                            : ""
                                        }`}
                                      >
                                        {getSignatureLabel(signature)}
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
