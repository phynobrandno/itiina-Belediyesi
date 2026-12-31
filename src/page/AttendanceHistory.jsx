import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  Check,
  Download,
  Printer,
  RefreshCw,
  Search,
  Users,
  X,
} from "lucide-react";

import { supabase } from "../lib/supabaseClient";
import { fetchAllRows } from "../lib/adminApi";
import SupervisorHeader from "../component/SupervisorHeader";
import SupervisorSidebar from "../component/SupervisorSidebar";
import SupervisorFooter from "../component/SupervisorFooter";
import AttendanceMonthCards from "../component/AttendanceMonthCards";

import "../component/SupervisorLayout.css";
import "./AttendanceHistory.css";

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

function getTodayDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function escapeCsvCell(value) {
  let text = String(value ?? "");
  const firstCode = text.charCodeAt(0);
  if ("=+-@".includes(text[0]) || [9, 10, 13].includes(firstCode)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

function downloadCsv(filename, rows) {
  const csv = rows.map((row) => row.map(escapeCsvCell).join(",")).join("\r\n");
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

function AttendanceHistory() {
  const navigate = useNavigate();
  const [currentYear] = useState(() => new Date().getFullYear());
  const today = getTodayDate();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profile, setProfile] = useState(null);
  const [groups, setGroups] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [monthlySignatures, setMonthlySignatures] = useState([]);
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedGroup, setSelectedGroup] = useState("all");
  const [selectedMonthKey, setSelectedMonthKey] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [workerSearch, setWorkerSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchError, setSearchError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;
      if (!user) {
        navigate("/supervisor/Login", { replace: true });
        return;
      }

      const { data: profileData, error: profileError } = await supabase
        .from("profiles")
        .select("id, full_name, role, active")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError) throw profileError;
      if (profileData?.role?.toLowerCase() !== "supervisor") {
        throw new Error("Your account is not registered as a supervisor.");
      }
      if (profileData.active === false) {
        throw new Error(
          "Your supervisor account is inactive. Please contact the administrator."
        );
      }

      const { data: groupData, error: groupsError } = await supabase
        .from("groups")
        .select("id, name")
        .eq("supervisor_id", user.id)
        .order("name");

      if (groupsError) throw groupsError;

      const groupList = groupData || [];
      setProfile(profileData);
      setGroups(groupList);
      setSelectedGroup((current) =>
        current === "all" || groupList.some((group) => group.id === current)
          ? current
          : "all"
      );

      if (!groupList.length) {
        setWorkers([]);
        setAttendance([]);
        setMonthlySignatures([]);
        return;
      }

      const groupIds = groupList.map((group) => group.id);
      const workerRows = await fetchAllRows(() =>
        supabase
          .from("workers")
          .select("id, group_id, full_name, worker_code, created_at")
          .in("group_id", groupIds)
          .order("id")
      );
      setWorkers(workerRows);

      if (!workerRows.length) {
        setAttendance([]);
        setMonthlySignatures([]);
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
      setMonthlySignatures(signatureRows);
    } catch (loadError) {
      console.error("Loading supervisor attendance history:", loadError);
      setError(loadError.message || "Unable to load attendance records.");
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const workersInView = useMemo(
    () =>
      selectedGroup === "all"
        ? workers
        : workers.filter((worker) => worker.group_id === selectedGroup),
    [selectedGroup, workers]
  );

  const workerIdsInView = useMemo(
    () => new Set(workersInView.map((worker) => worker.id)),
    [workersInView]
  );

  const availableYears = useMemo(() => {
    const years = new Set();
    attendance.forEach((record) => {
      const year = Number(record.work_date.slice(0, 4));
      if (
        workerIdsInView.has(record.worker_id) &&
        Number.isInteger(year)
      ) {
        years.add(year);
      }
    });
    return Array.from(years).sort((left, right) => right - left);
  }, [attendance, workerIdsInView]);

  const effectiveYear = availableYears.includes(selectedYear)
    ? selectedYear
    : availableYears[0] ?? null;

  const recordedMonthKeys = useMemo(
    () =>
      new Set(
        attendance
          .filter((record) => workerIdsInView.has(record.worker_id))
          .map((record) => record.work_date.slice(0, 7))
      ),
    [attendance, workerIdsInView]
  );

  const groupsInView = useMemo(
    () =>
      selectedGroup === "all"
        ? groups
        : groups.filter((group) => group.id === selectedGroup),
    [groups, selectedGroup]
  );

  const workersByGroup = useMemo(() => {
    const grouped = new Map();
    workersInView.forEach((worker) => {
      if (!grouped.has(worker.group_id)) grouped.set(worker.group_id, []);
      grouped.get(worker.group_id).push(worker);
    });
    return grouped;
  }, [workersInView]);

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

  const signaturesByWorkerMonth = useMemo(
    () =>
      new Map(
        monthlySignatures.map((signature) => [
          `${signature.worker_id}:${signature.month_key}`,
          signature,
        ])
      ),
    [monthlySignatures]
  );

  const recordedMonths = useMemo(
    () =>
      new Set(
        attendance
          .filter(
            (record) =>
              workerIdsInView.has(record.worker_id) &&
              Number(record.work_date.slice(0, 4)) === effectiveYear
          )
          .map((record) => record.work_date.slice(0, 7))
      ),
    [attendance, effectiveYear, workerIdsInView]
  );

  const monthsForYear = useMemo(() => {
    if (!effectiveYear) return [];
    return Array.from({ length: 12 }, (_, index) => {
      const key = `${effectiveYear}-${String(index + 1).padStart(2, "0")}`;
      return {
        month: index,
        key,
        name: MONTHS[index],
        days: new Date(effectiveYear, index + 1, 0).getDate(),
      };
    }).filter((month) => recordedMonths.has(month.key));
  }, [effectiveYear, recordedMonths]);

  const visibleMonths = selectedMonthKey
    ? monthsForYear.filter((month) => month.key === selectedMonthKey)
    : monthsForYear;

  function getWorkerMonthStatuses(worker, month) {
    return Array.from({ length: month.days }, (_, dayIndex) => {
      const date = `${month.key}-${String(dayIndex + 1).padStart(2, "0")}`;
      return {
        date,
        status: attendanceByWorkerDate.get(`${worker.id}:${date}`) || "",
      };
    });
  }

  function getWorkerExpectedDates(worker, month) {
    const startDate = worker.created_at?.slice(0, 10);
    return getWorkerMonthStatuses(worker, month).filter(
      ({ date }) =>
        date <= today && (!startDate || date >= startDate)
    );
  }

  function getVisibleWorkersForMonth(groupWorkers, month) {
    const query = workerSearch.trim().toLowerCase();

    return groupWorkers.filter((worker) => {
      const matchesSearch =
        !query ||
        worker.full_name?.toLowerCase().includes(query) ||
        worker.worker_code?.toLowerCase().includes(query);
      if (!matchesSearch) return false;

      if (statusFilter === "all") return true;

      return getWorkerExpectedDates(worker, month).some(
        ({ status }) =>
          status === statusFilter ||
          (statusFilter === "unmarked" && !status)
      );
    });
  }

  function getGroupMonthStats(groupWorkers, month) {
    const expectedRecords = groupWorkers.reduce(
      (total, worker) => total + getWorkerExpectedDates(worker, month).length,
      0
    );
    let present = 0;
    let absent = 0;

    groupWorkers.forEach((worker) => {
      getWorkerExpectedDates(worker, month).forEach(({ status }) => {
        if (status === "present") present += 1;
        if (status === "absent") absent += 1;
      });
    });

    const recorded = present + absent;
    return {
      present,
      absent,
      unmarked: Math.max(0, expectedRecords - recorded),
      completion: expectedRecords
        ? Math.round((recorded / expectedRecords) * 100)
        : 0,
    };
  }

  function getGroupsWithMonthRecords(groupsForMonth, month) {
    return groupsForMonth.filter((group) =>
      (workersByGroup.get(group.id) || []).some((worker) =>
        getWorkerMonthStatuses(worker, month).some(
          ({ status }) => status === "present" || status === "absent"
        )
      )
    );
  }

  function exportMonthCsv(month) {
    const exportGroups = getGroupsWithMonthRecords(groupsInView, month);
    const dates = Array.from(
      { length: month.days },
      (_, index) => `${month.key}-${String(index + 1).padStart(2, "0")}`
    );
    const rows = [
      ["Group", "Employee", "Employee code", ...dates, "Present", "Absent", "No record", "Completion (%)"],
    ];

    exportGroups.forEach((group) => {
      const groupWorkers = workersByGroup.get(group.id) || [];
      const filteredWorkers = getVisibleWorkersForMonth(groupWorkers, month);

      filteredWorkers.forEach((worker) => {
        const statuses = getWorkerMonthStatuses(worker, month);
        const present = statuses.filter(
          ({ status }) => status === "present"
        ).length;
        const absent = statuses.filter(
          ({ status }) => status === "absent"
        ).length;
        const expectedDays = getWorkerExpectedDates(worker, month).length;
        const unmarked = Math.max(0, expectedDays - present - absent);

        rows.push([
          group.name,
          worker.full_name,
          worker.worker_code || "",
          ...statuses.map(({ status, date }) => {
            const startDate = worker.created_at?.slice(0, 10);
            if (date > today) return "—";
            if (startDate && date < startDate && !status) {
              return "Not assigned";
            }
            return status || "No record";
          }),
          present,
          absent,
          unmarked,
          expectedDays
            ? Math.round(((present + absent) / expectedDays) * 100)
            : 0,
        ]);
      });
    });

    downloadCsv(
      `${safeFilename(
        selectedGroup === "all"
          ? "attendance"
          : groupsInView[0]?.name || "attendance"
      )}-${month.key}.csv`,
      rows
    );
  }

  function handleSearch(event) {
    event.preventDefault();
    const query = searchTerm.trim();

    if (!query) {
      setSearchError("Enter a month or year to search.");
      return;
    }

    const yearMatch = query.match(/(?:19|20)\d{2}/);
    const requestedYear = yearMatch ? Number(yearMatch[0]) : null;
    const monthToken = query
      .replace(yearMatch?.[0] || "", "")
      .replace(/[\s,./-]+/g, "")
      .toLowerCase();
    let monthIndex = -1;

    if (monthToken) {
      if (/^\d{1,2}$/.test(monthToken)) {
        const monthNumber = Number(monthToken);
        if (monthNumber >= 1 && monthNumber <= 12) {
          monthIndex = monthNumber - 1;
        }
      } else {
        monthIndex = MONTHS.findIndex(
          (month) =>
            month.toLowerCase() === monthToken ||
            month.slice(0, 3).toLowerCase() === monthToken
        );
      }

      if (monthIndex < 0) {
        setSearchError("Search by a year or a month name, such as January 2026.");
        return;
      }
    }

    if (requestedYear && !availableYears.includes(requestedYear)) {
      setSearchError(`No records found for ${requestedYear}.`);
      return;
    }

    if (monthIndex >= 0) {
      const monthNumber = String(monthIndex + 1).padStart(2, "0");
      const matchingYears = availableYears.filter((year) =>
        recordedMonthKeys.has(`${year}-${monthNumber}`)
      );
      const targetYear =
        requestedYear ||
        (matchingYears.includes(effectiveYear)
          ? effectiveYear
          : matchingYears[0]);
      const targetMonthKey = targetYear
        ? `${targetYear}-${monthNumber}`
        : "";

      if (!targetYear || !recordedMonthKeys.has(targetMonthKey)) {
        setSearchError(
          `No records found for ${MONTHS[monthIndex]}${requestedYear ? ` ${requestedYear}` : ""}.`
        );
        return;
      }

      setSelectedYear(targetYear);
      setSelectedMonthKey(targetMonthKey);
      setSearchError("");
      return;
    }

    if (requestedYear) {
      setSelectedYear(requestedYear);
      setSelectedMonthKey(null);
      setSearchError("");
      return;
    }

    setSearchError("Search by a year or a month name, such as January 2026.");
  }

  async function handleLogout() {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      setError(signOutError.message);
      return;
    }
    navigate("/supervisor/Login", { replace: true });
  }

  return (
    <>
      <SupervisorHeader
        profile={profile}
        onMenuToggle={() => setSidebarOpen((open) => !open)}
        onSignOut={handleLogout}
        sidebarOpen={sidebarOpen}
      />
      <SupervisorSidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <main className="supervisor-main-content attendance-history-page">
        <header className="attendance-history-heading">
          <div>
            <span className="attendance-history-eyebrow">
              SUPERVISOR WORKSPACE
            </span>
            <h1>Attendance Records</h1>
            <p>View the saved attendance entries for your groups by year.</p>
          </div>
          <button
            type="button"
            className="attendance-history-refresh"
            onClick={loadHistory}
            disabled={loading}
          >
            <RefreshCw size={16} className={loading ? "is-spinning" : ""} />
            Refresh
          </button>
        </header>

        {error && (
          <div className="attendance-history-message is-error" role="alert">
            <AlertCircle size={18} />
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError("")}
              aria-label="Dismiss error"
            >
              <X size={16} />
            </button>
          </div>
        )}

        <section
          className="attendance-history-filters"
          aria-label="Attendance record filters"
        >
          <div className="attendance-history-group-filter">
            <label htmlFor="attendance-history-group">Group</label>
            <select
              id="attendance-history-group"
              value={selectedGroup}
              onChange={(event) => {
                setSelectedGroup(event.target.value);
                setSelectedYear(currentYear);
                setSelectedMonthKey(null);
                setSearchError("");
              }}
              disabled={loading || groups.length === 0}
            >
              <option value="all">All groups</option>
              {groups.map((group) => (
                <option
                  key={group.id}
                  value={group.id}
                  className="notranslate"
                  translate="no"
                >
                  {group.name}
                </option>
              ))}
            </select>
          </div>

          <form className="attendance-history-search" onSubmit={handleSearch}>
            <label htmlFor="attendance-record-search">Search month or year</label>
            <div>
              <input
                id="attendance-record-search"
                type="search"
                value={searchTerm}
                onChange={(event) => {
                  setSearchTerm(event.target.value);
                  setSearchError("");
                }}
                placeholder="e.g. January 2026"
              />
              <button type="submit" disabled={loading || availableYears.length === 0}>
                <Search size={15} />
                Search
              </button>
            </div>
            {searchError && (
              <span className="attendance-history-search-error" role="status">
                {searchError}
              </span>
            )}
          </form>

          <div className="attendance-history-year-picker">
            <span>Select year</span>
            <div role="group" aria-label="Attendance year">
              {availableYears.map((year) => (
                <button
                  key={year}
                  type="button"
                  className={year === effectiveYear ? "is-active" : ""}
                  aria-pressed={year === effectiveYear}
                  onClick={() => {
                    setSelectedYear(year);
                    setSelectedMonthKey(null);
                    setSearchError("");
                  }}
                >
                  {year}
                </button>
              ))}
            </div>
          </div>
        </section>

        {loading ? (
          <div className="attendance-history-empty" role="status">
            <RefreshCw size={22} className="is-spinning" />
            Loading attendance records…
          </div>
        ) : groups.length === 0 ? (
          <div className="attendance-history-empty">
            <Users size={30} />
            <h2>No groups assigned</h2>
            <p>Attendance records will appear here when you have an assigned group.</p>
          </div>
        ) : workersInView.length === 0 ? (
          <div className="attendance-history-empty">
            <Users size={30} />
            <h2>No workers yet</h2>
            <p>Add workers to your group to start recording attendance.</p>
          </div>
        ) : !effectiveYear ? (
          <div className="attendance-history-empty">
            <Users size={30} />
            <h2>No saved attendance yet</h2>
            <p>A year will appear here after attendance is recorded for this group.</p>
          </div>
        ) : (
          <section
            className="attendance-archive-year"
            aria-label={`${effectiveYear} monthly attendance`}
          >
            <header className="attendance-archive-year-heading">
              <div>
                <h2>{effectiveYear} attendance</h2>
                <p>
                  {selectedGroup === "all"
                    ? "All assigned groups"
                    : (
                      <span className="notranslate" translate="no">
                        {groupsInView[0]?.name}
                      </span>
                    )}
                </p>
              </div>
              <span>
                {availableYears.length} year
                {availableYears.length === 1 ? "" : "s"} with saved attendance
              </span>
            </header>

            <section
              className="attendance-history-record-controls"
              aria-label="Filter attendance records"
            >
              <label className="attendance-history-worker-search">
                <span>Search workers</span>
                <div>
                  <Search size={16} />
                  <input
                    type="search"
                    value={workerSearch}
                    onChange={(event) => setWorkerSearch(event.target.value)}
                    placeholder="Name or employee code"
                  />
                </div>
              </label>

              <label className="attendance-history-status-filter">
                <span>Attendance status</span>
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                >
                  <option value="all">All statuses</option>
                  <option value="present">Present</option>
                  <option value="absent">Absent</option>
                  <option value="unmarked">No record</option>
                </select>
              </label>

              <button
                type="button"
                className="attendance-history-print"
                onClick={() => window.print()}
              >
                <Printer size={15} />
                Print / Save PDF
              </button>
            </section>

            <div className="attendance-history-legend" aria-label="Attendance legend">
              <span><i className="is-present" /> Present</span>
              <span><i className="is-absent" /> Absent</span>
              <span><i className="is-unmarked" /> No record</span>
            </div>

            <p className="attendance-history-table-scroll-hint">
              On smaller screens, scroll the attendance table horizontally to see every date.
            </p>

            <div className="attendance-archive-months">
              {visibleMonths.map((month) => (
                <section className="attendance-archive-month" key={month.key}>
                  <header className="attendance-archive-month-heading">
                    <div>
                      <h3>{month.name} {effectiveYear}</h3>
                      <span className="attendance-archive-month-note">
                        No-record counts cover dates through today only.
                      </span>
                    </div>
                    <button
                      type="button"
                      className="attendance-history-export"
                      onClick={() => exportMonthCsv(month)}
                    >
                      <Download size={15} />
                      Export {month.name} CSV
                    </button>
                  </header>

                  {getGroupsWithMonthRecords(groupsInView, month).map((group) => {
                    const groupWorkers = workersByGroup.get(group.id) || [];
                    const visibleWorkers = getVisibleWorkersForMonth(
                      groupWorkers,
                      month
                    );
                    const stats = getGroupMonthStats(groupWorkers, month);
                    const signedCount = groupWorkers.filter(
                      (worker) =>
                        signaturesByWorkerMonth.get(
                          `${worker.id}:${month.key}`
                        )?.status === "signed"
                    ).length;

                    return (
                      <section
                        className="attendance-archive-group"
                        key={`${month.key}:${group.id}`}
                      >
                        <header className="attendance-archive-group-heading">
                          <div>
                            <span>GROUP</span>
                            <h4 className="notranslate" translate="no">
                              {group.name}
                            </h4>
                          </div>
                          <div className="attendance-archive-group-counts">
                            <span className="is-present-count">
                              {stats.present} present
                            </span>
                            <span className="is-absent-count">
                              {stats.absent} absent
                            </span>
                            <span className="is-unmarked-count">
                              No record: {stats.unmarked}
                            </span>
                            <span className="is-completion-count">
                              {stats.completion}% complete
                            </span>
                            <span>{groupWorkers.length} employees</span>
                            <span>{signedCount} signed</span>
                          </div>
                        </header>

                        {visibleWorkers.length === 0 ? (
                          <p className="attendance-archive-no-workers">
                            {groupWorkers.length === 0
                              ? "No employees are assigned to this group."
                              : "No workers match the current filters."}
                          </p>
                        ) : (
                          <>
                            <AttendanceMonthCards
                              workers={visibleWorkers}
                              monthKey={month.key}
                              dayCount={month.days}
                              attendanceByWorkerDate={attendanceByWorkerDate}
                              signatureByWorkerMonth={signaturesByWorkerMonth}
                            />
                            <div
                              className="attendance-archive-table-wrap"
                              role="region"
                              aria-label={`${month.name} ${effectiveYear}, ${group.name} attendance table`}
                              tabIndex={0}
                            >
                              <table className="attendance-archive-table">
                              <thead>
                                <tr>
                                  <th className="archive-employee-column" scope="col">
                                    Employee
                                  </th>
                                  {Array.from(
                                    { length: month.days },
                                    (_, dayIndex) => {
                                      const day = String(dayIndex + 1).padStart(2, "0");
                                      return (
                                        <th className="archive-day-column" key={day}>
                                          {day}
                                        </th>
                                      );
                                    }
                                  )}
                                  <th className="archive-present-column" scope="col">
                                    Present
                                  </th>
                                  <th className="archive-absent-column" scope="col">
                                    Absent
                                  </th>
                                  <th className="archive-signature-column" scope="col">
                                    Signature
                                  </th>
                                </tr>
                              </thead>
                              <tbody>
                                {visibleWorkers.map((worker) => {
                                  let presentCount = 0;
                                  let absentCount = 0;
                                  const dayStatuses = Array.from(
                                    { length: month.days },
                                    (_, dayIndex) => {
                                      const date = `${month.key}-${String(dayIndex + 1).padStart(2, "0")}`;
                                      const status = attendanceByWorkerDate.get(
                                        `${worker.id}:${date}`
                                      );
                                      if (status === "present") presentCount += 1;
                                      if (status === "absent") absentCount += 1;
                                      return { date, status };
                                    }
                                  );
                                  const signature = signaturesByWorkerMonth.get(
                                    `${worker.id}:${month.key}`
                                  );

                                  return (
                                    <tr key={worker.id}>
                                      <th
                                        className="archive-employee-column"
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
                                      {dayStatuses.map(({ date, status }) => (
                                        <td
                                          className={`archive-day-column ${
                                            status === "present"
                                              ? "is-present"
                                              : status === "absent"
                                                ? "is-absent"
                                                : date > today
                                                  ? "is-not-due"
                                                  : ""
                                          }`}
                                          key={date}
                                          title={`${date}: ${
                                            status ||
                                            (date > today ? "—" : "No record")
                                          }`}
                                          aria-label={`${date}: ${
                                            status ||
                                            (date > today ? "—" : "No record")
                                          }`}
                                        >
                                          {status === "present"
                                            ? <Check size={13} />
                                            : status === "absent"
                                              ? <X size={13} />
                                              : date > today
                                                ? <span aria-hidden="true">·</span>
                                                : <span>—</span>}
                                        </td>
                                      ))}
                                      <td className="archive-present-column">
                                        {presentCount}
                                      </td>
                                      <td className="archive-absent-column">
                                        {absentCount}
                                      </td>
                                      <td className="archive-signature-column">
                                        {signature?.status === "signed"
                                          ? "Signed"
                                          : signature?.status === "authorized"
                                            ? "Awaiting signature"
                                            : "Not authorized"}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                              </table>
                            </div>
                          </>
                        )}
                      </section>
                    );
                  })}
                </section>
              ))}
            </div>
          </section>
        )}
      </main>
      <SupervisorFooter />
    </>
  );
}

export default AttendanceHistory;
