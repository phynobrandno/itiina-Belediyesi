import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  CalendarRange,
  Download,
  Printer,
  RefreshCw,
  Search,
  Users,
  X,
} from "lucide-react";

import { fetchAllRows } from "../lib/adminApi";
import { supabase } from "../lib/supabaseClient";
import { PageHeader } from "../component/AdminUI";
import AttendanceMonthCards from "../component/AttendanceMonthCards";
import "./AdminAttendanceHistory.css";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function downloadCsv(filename, rows) {
  const escapeCell = (value) => {
    let text = String(value ?? "");
    const firstCode = text.charCodeAt(0);
    if ("=+-@".includes(text[0]) || [9, 10, 13].includes(firstCode)) {
      text = `'${text}`;
    }
    return `"${text.replace(/"/g, '""')}"`;
  };
  const csv = rows.map((row) => row.map(escapeCell).join(",")).join("\r\n");
  const blob = new Blob(["\uFEFF", csv], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function safeFilename(value) {
  return String(value || "attendance")
    .replace(/[<>:"/\\|?*]/g, "-")
    .replace(/\s+/g, "-");
}

function getTodayDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function AdminAttendanceHistory() {
  const [today] = useState(getTodayDate);
  const [groups, setGroups] = useState([]);
  const [supervisors, setSupervisors] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [signatures, setSignatures] = useState([]);
  const [selectedYear, setSelectedYear] = useState(null);
  const [selectedGroupId, setSelectedGroupId] = useState(null);
  const [monthSearch, setMonthSearch] = useState("");
  const [submittedMonthSearch, setSubmittedMonthSearch] = useState("");
  const [workerSearch, setWorkerSearch] = useState("");
  const [searchError, setSearchError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [groupRows, supervisorRows, workerRows] = await Promise.all([
        fetchAllRows(() =>
          supabase
            .from("groups")
            .select("id, name, supervisor_id")
            .order("name")
            .order("id")
        ),
        fetchAllRows(() =>
          supabase
            .from("profiles")
            .select("id, full_name")
            .ilike("role", "supervisor")
            .order("full_name")
        ),
        fetchAllRows(() =>
          supabase
            .from("workers")
            .select("id, group_id, full_name, worker_code, created_at")
            .order("full_name")
            .order("id")
        ),
      ]);

      setGroups(groupRows);
      setSupervisors(supervisorRows);
      setWorkers(workerRows);

      if (!workerRows.length) {
        setAttendance([]);
        setSignatures([]);
        return;
      }

      const workerIds = workerRows.map((worker) => worker.id);
      const attendanceRows = [];
      const signatureRows = [];
      const today = getTodayDate();

      for (let index = 0; index < workerIds.length; index += 500) {
        const workerBatch = workerIds.slice(index, index + 500);
        const [attendanceBatch, signatureBatch] = await Promise.all([
          fetchAllRows(() =>
            supabase
              .from("attendance")
              .select("id, worker_id, work_date, status")
              .in("worker_id", workerBatch)
              .lte("work_date", today)
              .order("work_date")
              .order("worker_id")
          ),
          fetchAllRows(() =>
            supabase
              .from("monthly_attendance_signatures")
              .select("worker_id, group_id, month_key, status")
              .in("worker_id", workerBatch)
              .order("month_key")
          ),
        ]);
        attendanceRows.push(...attendanceBatch);
        signatureRows.push(...signatureBatch);
      }

      setAttendance(attendanceRows);
      setSignatures(signatureRows);
    } catch (loadError) {
      console.error("Loading admin attendance history:", loadError);
      setError(loadError.message || "Unable to load attendance history.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const workersById = useMemo(
    () => new Map(workers.map((worker) => [worker.id, worker])),
    [workers]
  );

  const groupsById = useMemo(
    () => new Map(groups.map((group) => [group.id, group])),
    [groups]
  );

  const supervisorsById = useMemo(
    () => new Map(supervisors.map((supervisor) => [supervisor.id, supervisor])),
    [supervisors]
  );

  const availableYears = useMemo(() => {
    const years = new Set();
    attendance.forEach((record) => {
      const year = Number(record.work_date.slice(0, 4));
      if (Number.isInteger(year)) years.add(year);
    });
    return Array.from(years).sort((left, right) => right - left);
  }, [attendance]);

  const groupStatsForYear = useMemo(() => {
    const statsByGroup = new Map();
    if (!selectedYear) return statsByGroup;

    attendance.forEach((record) => {
      if (Number(record.work_date.slice(0, 4)) !== selectedYear) return;
      const worker = workersById.get(record.worker_id);
      if (!worker?.group_id) return;

      const stats = statsByGroup.get(worker.group_id) || {
        employeeIds: new Set(),
        recordCount: 0,
      };
      stats.employeeIds.add(worker.id);
      stats.recordCount += 1;
      statsByGroup.set(worker.group_id, stats);
    });

    return statsByGroup;
  }, [attendance, selectedYear, workersById]);

  const groupsForYear = useMemo(
    () => groups.filter((group) => groupStatsForYear.has(group.id)),
    [groupStatsForYear, groups]
  );

  const selectedGroup = groupsById.get(selectedGroupId) || null;
  const selectedGroupWorkers = useMemo(
    () => workers.filter((worker) => worker.group_id === selectedGroupId),
    [selectedGroupId, workers]
  );

  const attendanceByWorkerDate = useMemo(
    () =>
      new Map(
        attendance.map((record) => [
          `${record.worker_id}:${record.work_date}`,
          record.status?.toLowerCase() || "",
        ])
      ),
    [attendance]
  );

  const signatureByWorkerMonth = useMemo(
    () =>
      new Map(
        signatures.map((signature) => [
          `${signature.worker_id}:${signature.month_key}`,
          signature,
        ])
      ),
    [signatures]
  );

  const recordedMonths = useMemo(() => {
    if (!selectedYear || !selectedGroupId) return [];
    const monthKeys = new Set();

    attendance.forEach((record) => {
      if (Number(record.work_date.slice(0, 4)) !== selectedYear) return;
      if (workersById.get(record.worker_id)?.group_id !== selectedGroupId) return;
      monthKeys.add(record.work_date.slice(0, 7));
    });

    return Array.from(monthKeys)
      .sort()
      .map((key) => {
        const monthIndex = Number(key.slice(5, 7)) - 1;
        return {
          key,
          month: monthIndex,
          name: MONTHS[monthIndex],
          dayCount: new Date(selectedYear, monthIndex + 1, 0).getDate(),
        };
      });
  }, [attendance, selectedGroupId, selectedYear, workersById]);

  const visibleMonths = useMemo(() => {
    if (!submittedMonthSearch) return recordedMonths;
    return recordedMonths.filter((month) =>
      month.name.toLowerCase().includes(submittedMonthSearch)
    );
  }, [recordedMonths, submittedMonthSearch]);

  const visibleWorkers = useMemo(() => {
    const query = workerSearch.trim().toLowerCase();
    if (!query) return selectedGroupWorkers;
    return selectedGroupWorkers.filter((worker) =>
      `${worker.full_name || ""} ${worker.worker_code || ""}`
        .toLowerCase()
        .includes(query)
    );
  }, [selectedGroupWorkers, workerSearch]);

  const monthSummaries = useMemo(() => {
    const summaries = new Map();

    recordedMonths.forEach((month) => {
      const daysInMonth = Array.from(
        { length: month.dayCount },
        (_, index) => `${month.key}-${String(index + 1).padStart(2, "0")}`
      ).filter((date) => date <= today);
      let present = 0;
      let absent = 0;
      let eligibleDayCount = 0;

      selectedGroupWorkers.forEach((worker) => {
        const createdDate = worker.created_at?.slice(0, 10);
        daysInMonth
          .filter((date) => !createdDate || date >= createdDate)
          .forEach((date) => {
            eligibleDayCount += 1;
            const status = attendanceByWorkerDate.get(
              `${worker.id}:${date}`
            );
            if (status === "present") present += 1;
            if (status === "absent") absent += 1;
          });
      });

      summaries.set(month.key, {
        present,
        absent,
        unmarked: Math.max(0, eligibleDayCount - present - absent),
      });
    });

    return summaries;
  }, [attendanceByWorkerDate, recordedMonths, selectedGroupWorkers, today]);

  function handleMonthSearch(event) {
    event.preventDefault();
    const query = monthSearch
      .trim()
      .toLowerCase()
      .replace(String(selectedYear), "")
      .trim();

    if (!query) {
      setSearchError("Enter a month name to search.");
      setSubmittedMonthSearch("");
      return;
    }

    const matches = recordedMonths.filter((month) =>
      month.name.toLowerCase().includes(query)
    );

    if (!matches.length) {
      setSearchError(`No attendance records found for ${monthSearch.trim()}.`);
      setSubmittedMonthSearch(query);
      return;
    }

    setSearchError("");
    setSubmittedMonthSearch(query);
  }

  function selectYear(year) {
    setSelectedYear(year);
    setSelectedGroupId(null);
    setMonthSearch("");
    setSubmittedMonthSearch("");
    setWorkerSearch("");
    setSearchError("");
  }

  function selectGroup(groupId) {
    setSelectedGroupId(groupId);
    setMonthSearch("");
    setSubmittedMonthSearch("");
    setWorkerSearch("");
    setSearchError("");
  }

  function formatSignatureStatus(workerId, monthKey) {
    const status = signatureByWorkerMonth.get(`${workerId}:${monthKey}`)?.status;
    if (status === "signed") return "Signed";
    if (status === "authorized") return "Awaiting signature";
    return "Not authorized";
  }

  function buildMonthCsvRows(month) {
    const dates = Array.from(
      { length: month.dayCount },
      (_, index) => `${month.key}-${String(index + 1).padStart(2, "0")}`
    );
    const rows = [[
      "Employee",
      "Worker code",
      ...dates.map((date) => date.slice(-2)),
      "Present",
      "Absent",
      "Signature",
    ]];

    selectedGroupWorkers.forEach((worker) => {
      const statuses = dates.map(
        (date) =>
          attendanceByWorkerDate.get(`${worker.id}:${date}`) || ""
      );
      rows.push([
        worker.full_name || "Unnamed worker",
        worker.worker_code || "",
        ...statuses,
        statuses.filter((status) => status === "present").length,
        statuses.filter((status) => status === "absent").length,
        formatSignatureStatus(worker.id, month.key),
      ]);
    });

    return rows;
  }

  function exportMonthCsv(month) {
    if (!selectedGroup || !selectedYear) return;
    const supervisorName =
      supervisorsById.get(selectedGroup.supervisor_id)?.full_name || "Unassigned";
    const rows = [
      ["Year", selectedYear],
      ["Month", month.name],
      ["Group", selectedGroup.name],
      ["Supervisor", supervisorName],
      [],
      ...buildMonthCsvRows(month),
    ];
    downloadCsv(
      `${safeFilename(selectedGroup.name)}-${month.key}-attendance.csv`,
      rows
    );
  }

  function exportYearCsv() {
    if (!selectedGroup || !selectedYear) return;
    const supervisorName =
      supervisorsById.get(selectedGroup.supervisor_id)?.full_name || "Unassigned";
    const rows = [
      ["Year", selectedYear],
      ["Group", selectedGroup.name],
      ["Supervisor", supervisorName],
      [],
    ];

    recordedMonths.forEach((month) => {
      rows.push([`${month.name} ${selectedYear}`]);
      rows.push(...buildMonthCsvRows(month), []);
    });

    downloadCsv(
      `${safeFilename(selectedGroup.name)}-${selectedYear}-attendance.csv`,
      rows
    );
  }

  return (
    <section className="admin-attendance-history">
      <PageHeader
        title="Attendance History"
        subtitle="Browse saved attendance by year, group, supervisor and month."
      >
        <button
          type="button"
          className="admin-history-refresh"
          onClick={loadHistory}
          disabled={loading}
        >
          <RefreshCw size={15} className={loading ? "is-spinning" : ""} />
          Refresh
        </button>
      </PageHeader>

      {error && (
        <div className="admin-history-message is-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")} aria-label="Dismiss error">
            <X size={16} />
          </button>
        </div>
      )}

      {loading ? (
        <div className="admin-history-empty" role="status">
          <RefreshCw size={22} className="is-spinning" />
          Loading saved attendance…
        </div>
      ) : availableYears.length === 0 ? (
        <div className="admin-history-empty">
          <CalendarDays size={28} />
          <h3>No saved attendance records</h3>
          <p>Years will appear here after attendance is recorded.</p>
        </div>
      ) : (
        <>
          <section className="admin-history-section" aria-label="Attendance years">
            <div className="admin-history-section-heading">
              <div>
                <span>SELECT A YEAR</span>
                <h2>Attendance years</h2>
              </div>
            </div>
            <div className="admin-history-year-grid">
              {availableYears.map((year) => (
                <button
                  type="button"
                  key={year}
                  className={`admin-history-year-card ${
                    year === selectedYear ? "is-selected" : ""
                  }`}
                  aria-pressed={year === selectedYear}
                  onClick={() => selectYear(year)}
                >
                  <CalendarRange size={21} />
                  <strong>{year}</strong>
                  <span>View group records</span>
                </button>
              ))}
            </div>
          </section>

          {selectedYear && (
            groupsForYear.length === 0 ? (
              <div className="admin-history-empty">
                No groups have attendance records for {selectedYear}.
              </div>
            ) : (
              <section className="admin-history-section" aria-label={`${selectedYear} groups`}>
                <div className="admin-history-section-heading">
                  <div>
                    <span>{selectedYear}</span>
                    <h2>{selectedGroup ? "Selected group" : "Groups with records"}</h2>
                  </div>
                  {selectedGroup && (
                    <button
                      type="button"
                      className="admin-history-back"
                      onClick={() => selectGroup(null)}
                    >
                      <ArrowLeft size={15} />
                      All groups
                    </button>
                  )}
                </div>

                {!selectedGroup && (
                  <div className="admin-history-group-grid">
                    {groupsForYear.map((group) => {
                      const supervisorName =
                        supervisorsById.get(group.supervisor_id)?.full_name ||
                        "Unassigned";
                      const groupStats = groupStatsForYear.get(group.id);

                      return (
                        <button
                          type="button"
                          className="admin-history-group-card"
                          key={group.id}
                          onClick={() => selectGroup(group.id)}
                        >
                          <span className="admin-history-group-label">GROUP</span>
                          <strong className="notranslate" translate="no">
                            {group.name}
                          </strong>
                          <span className="admin-history-supervisor">
                            Supervisor:{" "}
                            {supervisorName === "Unassigned" ? (
                              supervisorName
                            ) : (
                              <span className="notranslate" translate="no">
                                {supervisorName}
                              </span>
                            )}
                          </span>
                          <span className="admin-history-group-meta">
                            <Users size={14} />
                            {groupStats.employeeIds.size} employees ·{" "}
                            {groupStats.recordCount} records
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            )
          )}

          {selectedGroup && (
            <section className="admin-history-records">
              <header className="admin-history-records-heading">
                <div>
                  <span>GROUP</span>
                  <h2 className="notranslate" translate="no">
                    {selectedGroup.name}
                  </h2>
                  <p>
                    Supervisor:{" "}
                    {supervisorsById.get(selectedGroup.supervisor_id)?.full_name ? (
                      <span className="notranslate" translate="no">
                        {supervisorsById.get(selectedGroup.supervisor_id)?.full_name}
                      </span>
                    ) : (
                      "Unassigned"
                    )}
                  </p>
                </div>
                  <div className="admin-history-controls">
                    <form
                      className="admin-history-month-search"
                      onSubmit={handleMonthSearch}
                    >
                      <label htmlFor="admin-history-month-search">
                        Search recorded months
                      </label>
                      <div>
                        <input
                          id="admin-history-month-search"
                          type="search"
                          value={monthSearch}
                          onChange={(event) => {
                            setMonthSearch(event.target.value);
                            setSearchError("");
                          }}
                          placeholder="e.g. Jan"
                        />
                        <button type="submit" disabled={recordedMonths.length === 0}>
                          <Search size={15} />
                          Search
                        </button>
                      </div>
                      {searchError && (
                        <span className="admin-history-search-error" role="status">
                          {searchError}
                        </span>
                      )}
                    </form>

                    <label className="admin-history-worker-search">
                      <span>Search workers</span>
                      <input
                        type="search"
                        value={workerSearch}
                        onChange={(event) => setWorkerSearch(event.target.value)}
                        placeholder="Name or worker code"
                      />
                    </label>

                    <div className="admin-history-export-actions">
                      <button type="button" onClick={exportYearCsv}>
                        <Download size={15} />
                        Export year CSV
                      </button>
                      <button type="button" onClick={() => window.print()}>
                        <Printer size={15} />
                        Print / Save PDF
                      </button>
                    </div>
                  </div>
              </header>

              <p className="admin-history-table-scroll-hint">
                On smaller screens, scroll the attendance table horizontally to see every date.
              </p>

              {visibleMonths.length === 0 ? (
                <div className="admin-history-empty">
                  No recorded months match “{monthSearch}” in {selectedYear}.
                </div>
              ) : (
                <div className="admin-history-month-list">
                  {visibleMonths.map((month) => {
                    const dates = Array.from(
                      { length: month.dayCount },
                      (_, index) =>
                        `${month.key}-${String(index + 1).padStart(2, "0")}`
                    );
                    const summary = monthSummaries.get(month.key);

                    return (
                      <details
                        className="admin-history-month"
                        key={month.key}
                        open
                      >
                        <summary className="admin-history-month-summary">
                          <div>
                            <h3>{month.name} {selectedYear}</h3>
                            <span>
                              Present {summary?.present || 0} · Absent{" "}
                              {summary?.absent || 0} · No record{" "}
                              {summary?.unmarked || 0}
                            </span>
                          </div>
                          <span className="admin-history-month-toggle">
                            Open attendance
                          </span>
                        </summary>
                        <div className="admin-history-month-content">
                          <div className="admin-history-month-actions">
                            <button
                              type="button"
                              onClick={() => exportMonthCsv(month)}
                            >
                              <Download size={14} />
                              Export {month.name} CSV
                            </button>
                          </div>
                          <AttendanceMonthCards
                            workers={visibleWorkers}
                            monthKey={month.key}
                            dayCount={month.dayCount}
                            attendanceByWorkerDate={attendanceByWorkerDate}
                            signatureByWorkerMonth={signatureByWorkerMonth}
                          />
                          <div
                            className="admin-history-table-wrap"
                            role="region"
                            aria-label={`${month.name} ${selectedYear} attendance table`}
                            tabIndex={0}
                          >
                            <table className="admin-history-table">
                              <thead>
                                <tr>
                                  <th className="admin-history-employee-column" scope="col">
                                    Employee
                                  </th>
                                  {dates.map((date) => (
                                    <th
                                      className="admin-history-day-column"
                                      key={date}
                                      title={date}
                                    >
                                      {date.slice(-2)}
                                    </th>
                                  ))}
                                  <th className="admin-history-present-column" scope="col">
                                    Present
                                  </th>
                                  <th className="admin-history-absent-column" scope="col">
                                    Absent
                                  </th>
                                  <th className="admin-history-signature-column" scope="col">
                                    Signature
                                  </th>
                                </tr>
                              </thead>
                              <tbody>
                                {visibleWorkers.map((worker) => {
                                const statuses = dates.map((date) => ({
                                  date,
                                  status: attendanceByWorkerDate.get(
                                    `${worker.id}:${date}`
                                  ),
                                }));
                                const presentCount = statuses.filter(
                                  (item) => item.status === "present"
                                ).length;
                                const absentCount = statuses.filter(
                                  (item) => item.status === "absent"
                                ).length;

                                return (
                                  <tr key={worker.id}>
                                    <th
                                      className="admin-history-employee-column"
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
                                    {statuses.map(({ date, status }) => {
                                      return (
                                        <td
                                          className={`admin-history-day-column ${
                                            status === "present"
                                              ? "is-present"
                                              : status === "absent"
                                                ? "is-absent"
                                                : ""
                                          }`}
                                          key={date}
                                          title={`${date}: ${status || "No record"}`}
                                        >
                                          {status === "present"
                                            ? "✓"
                                            : status === "absent"
                                              ? "×"
                                              : "—"}
                                        </td>
                                      );
                                    })}
                                    <td className="admin-history-present-column">
                                      {presentCount}
                                    </td>
                                    <td className="admin-history-absent-column">
                                      {absentCount}
                                    </td>
                                    <td className="admin-history-signature-column">
                                      {formatSignatureStatus(worker.id, month.key)}
                                    </td>
                                  </tr>
                                );
                              })}
                                {!visibleWorkers.length && (
                                  <tr>
                                    <td colSpan={month.dayCount + 4}>
                                      No workers match this search.
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </details>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </section>
  );
}

export default AdminAttendanceHistory;
