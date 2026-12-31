import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  AlertCircle,
  CalendarDays,
  CalendarRange,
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
  const today = getTodayDate();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profile, setProfile] = useState(null);
  const [groups, setGroups] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [monthlySignatures, setMonthlySignatures] = useState([]);
  const [selectedYear, setSelectedYear] = useState(null);
  const [selectedGroupId, setSelectedGroupId] = useState(null);
  const [monthSearch, setMonthSearch] = useState("");
  const [submittedMonthSearch, setSubmittedMonthSearch] = useState("");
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

  const workersById = useMemo(
    () => new Map(workers.map((worker) => [worker.id, worker])),
    [workers]
  );

  const availableYears = useMemo(() => {
    const years = new Set();
    attendance.forEach((record) => {
      const year = Number(record.work_date.slice(0, 4));
      if (workersById.has(record.worker_id) && Number.isInteger(year)) {
        years.add(year);
      }
    });
    return Array.from(years).sort((left, right) => right - left);
  }, [attendance, workersById]);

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

  const selectedGroup = groups.find((group) => group.id === selectedGroupId) || null;
  const groupsInView = useMemo(
    () => (selectedGroup ? [selectedGroup] : []),
    [selectedGroup]
  );

  const selectedGroupWorkers = useMemo(
    () => workers.filter((worker) => worker.group_id === selectedGroupId),
    [selectedGroupId, workers]
  );

  const workersByGroup = useMemo(() => {
    const grouped = new Map();
    workers.forEach((worker) => {
      if (!grouped.has(worker.group_id)) grouped.set(worker.group_id, []);
      grouped.get(worker.group_id).push(worker);
    });
    return grouped;
  }, [workers]);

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
          days: new Date(selectedYear, monthIndex + 1, 0).getDate(),
        };
      });
  }, [attendance, selectedGroupId, selectedYear, workersById]);

  const visibleMonths = useMemo(() => {
    if (!submittedMonthSearch) return recordedMonths;
    return recordedMonths.filter((month) =>
      month.name.toLowerCase().includes(submittedMonthSearch)
    );
  }, [recordedMonths, submittedMonthSearch]);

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

  const monthSummaries = recordedMonths.map((month) => ({
    ...month,
    stats: getGroupMonthStats(selectedGroupWorkers, month),
    signedCount: selectedGroupWorkers.filter(
      (worker) =>
        signaturesByWorkerMonth.get(`${worker.id}:${month.key}`)?.status ===
        "signed"
    ).length,
  }));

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
        selectedGroup?.name || "attendance"
      )}-${month.key}.csv`,
      rows
    );
  }

  function exportYearCsv() {
    if (!selectedGroup || !selectedYear || recordedMonths.length === 0) return;

    const dates = recordedMonths.flatMap((month) =>
      Array.from(
        { length: month.days },
        (_, index) => `${month.key}-${String(index + 1).padStart(2, "0")}`
      )
    );
    const rows = [
      ["Group", "Employee", "Employee code", ...dates, "Present", "Absent", "No record", "Completion (%)"],
    ];

    selectedGroupWorkers.forEach((worker) => {
      let present = 0;
      let absent = 0;
      let expectedDays = 0;
      const statuses = dates.map((date) => {
        const status = attendanceByWorkerDate.get(`${worker.id}:${date}`) || "";
        const startDate = worker.created_at?.slice(0, 10);
        if (date > today) return "—";
        if (startDate && date < startDate) {
          return status || "Not assigned";
        }
        expectedDays += 1;
        if (status === "present") present += 1;
        if (status === "absent") absent += 1;
        return status || "No record";
      });
      const noRecord = Math.max(0, expectedDays - present - absent);

      rows.push([
        selectedGroup.name,
        worker.full_name,
        worker.worker_code || "",
        ...statuses,
        present,
        absent,
        noRecord,
        expectedDays
          ? Math.round(((present + absent) / expectedDays) * 100)
          : 0,
      ]);
    });

    downloadCsv(
      `${safeFilename(selectedGroup.name)}-${selectedYear}-attendance.csv`,
      rows
    );
  }

  function handleMonthSearch(event) {
    event.preventDefault();
    const query = monthSearch.trim();

    if (!query) {
      setSubmittedMonthSearch("");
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
            month.toLowerCase().startsWith(monthToken) ||
            month.slice(0, 3).toLowerCase() === monthToken
        );
      }

      if (monthIndex < 0) {
        setSearchError("Search by a year or a month name, such as January 2026.");
        return;
      }
    }

    if (requestedYear && !availableYears.includes(requestedYear)) {
      setSearchError(`No attendance records were found for ${requestedYear}.`);
      return;
    }

    const targetYear = requestedYear || selectedYear;
    if (requestedYear && requestedYear !== selectedYear) {
      setSelectedYear(requestedYear);
      const matchingGroupMonth =
        monthIndex >= 0 &&
        selectedGroupId &&
        attendance.some((record) => {
          const worker = workersById.get(record.worker_id);
          return (
            worker?.group_id === selectedGroupId &&
            record.work_date.startsWith(
              `${requestedYear}-${String(monthIndex + 1).padStart(2, "0")}`
            )
          );
        });

      if (matchingGroupMonth) {
        setSubmittedMonthSearch(MONTHS[monthIndex].toLowerCase());
        setSearchError("");
      } else {
        setSelectedGroupId(null);
        setSubmittedMonthSearch("");
      }

      if (monthIndex >= 0 && !matchingGroupMonth) {
        setSearchError(
          `Choose a group with ${MONTHS[monthIndex]} records for ${requestedYear}.`
        );
      } else if (monthIndex < 0) {
        setSearchError("");
      }
      return;
    }

    if (monthIndex >= 0) {
      const monthKey = `${targetYear}-${String(monthIndex + 1).padStart(2, "0")}`;
      if (!recordedMonths.some((month) => month.key === monthKey)) {
        setSubmittedMonthSearch(MONTHS[monthIndex].toLowerCase());
        setSearchError(
          `No attendance records were found for ${MONTHS[monthIndex]} ${targetYear}.`
        );
        return;
      }
      setSubmittedMonthSearch(MONTHS[monthIndex].toLowerCase());
      setSearchError("");
      return;
    }

    if (requestedYear) {
      setSelectedGroupId(null);
      setSubmittedMonthSearch("");
      setSearchError("");
      return;
    }

    setSubmittedMonthSearch(monthToken);
    setSearchError(
      recordedMonths.some((month) =>
        month.name.toLowerCase().includes(monthToken)
      )
        ? ""
        : `No attendance records were found for "${query}".`
    );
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
              SUPERVISOR ATTENDANCE HISTORY
            </span>
            <h1>Attendance History</h1>
            <p>Review attendance saved for your assigned groups, year by year.</p>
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

        {!loading && availableYears.length > 0 && (
          <section className="attendance-history-hierarchy">
            <div className="attendance-history-section-heading">
              <div>
                <span className="attendance-history-eyebrow">ARCHIVE</span>
                <h2>Choose a year</h2>
                <p>Select a year to see the groups with saved attendance.</p>
              </div>
            </div>
            <div className="attendance-history-year-cards">
              {availableYears.map((year) => (
                <button
                  key={year}
                  type="button"
                  className={`attendance-history-year-card ${
                    year === selectedYear ? "is-active" : ""
                  }`}
                  aria-pressed={year === selectedYear}
                  onClick={() => {
                    setSelectedYear(year);
                    setSelectedGroupId(null);
                    setSubmittedMonthSearch("");
                    setMonthSearch("");
                    setSearchError("");
                  }}
                >
                  <CalendarRange size={21} />
                  <strong>{year}</strong>
                  <span>
                    {year === selectedYear
                      ? "Selected year"
                      : "View group records"}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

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
        ) : workers.length === 0 ? (
          <div className="attendance-history-empty">
            <Users size={30} />
            <h2>No workers yet</h2>
            <p>Add workers to your group to start recording attendance.</p>
          </div>
        ) : availableYears.length === 0 ? (
          <div className="attendance-history-empty">
            <Users size={30} />
            <h2>No saved attendance yet</h2>
            <p>A year will appear here after attendance is recorded for your groups.</p>
          </div>
        ) : !selectedYear ? (
          <div className="attendance-history-empty">
            <CalendarRange size={30} />
            <h2>Select an attendance year</h2>
            <p>Choose a year above to browse its groups and monthly records.</p>
          </div>
        ) : (
          <>
            <section
              className="attendance-history-hierarchy"
              aria-label={`${selectedYear} attendance groups`}
            >
              <div className="attendance-history-section-heading">
                <div>
                  <span className="attendance-history-eyebrow">{selectedYear} ARCHIVE</span>
                  <h2>Choose a group</h2>
                  <p>Only groups with saved attendance in this year are shown.</p>
                </div>
              </div>
              {groupsForYear.length === 0 ? (
                <div className="attendance-history-empty">
                  <Users size={28} />
                  <h3>No group records for {selectedYear}</h3>
                  <p>Choose another year to see saved attendance.</p>
                </div>
              ) : (
                <div className="attendance-history-group-cards">
                  {groupsForYear.map((group) => {
                    const stats = groupStatsForYear.get(group.id);
                    const employeeCount = stats?.employeeIds.size || 0;
                    return (
                      <button
                        className="attendance-history-group-card"
                        key={group.id}
                        type="button"
                        onClick={() => {
                          setSelectedGroupId(group.id);
                          setMonthSearch("");
                          setSubmittedMonthSearch("");
                          setSearchError("");
                          setWorkerSearch("");
                          setStatusFilter("all");
                        }}
                      >
                        <span className="attendance-history-group-card-icon">
                          <Users size={20} />
                        </span>
                        <span className="attendance-history-group-card-content">
                          <strong className="notranslate" translate="no">
                            {group.name}
                          </strong>
                          <span>
                            Supervisor:{" "}
                            <span className="notranslate" translate="no">
                              {profile?.full_name || "Supervisor"}
                            </span>
                          </span>
                          <span className="attendance-history-group-card-stats">
                            {employeeCount} {employeeCount === 1 ? "employee" : "employees"}
                            <span aria-hidden="true">·</span>
                            {stats?.recordCount || 0} attendance records
                          </span>
                        </span>
                        <CalendarDays size={18} aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {searchError && !selectedGroup && (
              <p className="attendance-history-search-error" role="status">
                {searchError}
              </p>
            )}

            {selectedGroup && (
            <section
            className="attendance-archive-year"
            aria-label={`${selectedYear} monthly attendance`}
          >
            <header className="attendance-archive-year-heading">
              <div>
                <h2>{selectedYear} attendance</h2>
                <p>
                  <span className="notranslate" translate="no">
                    {selectedGroup.name}
                  </span>
                </p>
              </div>
              <div className="attendance-history-archive-actions">
                <button
                  type="button"
                  className="attendance-history-back"
                  onClick={() => {
                    setSelectedGroupId(null);
                    setMonthSearch("");
                    setSubmittedMonthSearch("");
                    setSearchError("");
                  }}
                >
                  <ArrowLeft size={15} />
                  My groups
                </button>
                <button
                  type="button"
                  className="attendance-history-export"
                  onClick={() => exportYearCsv()}
                >
                  <Download size={15} />
                  Export year CSV
                </button>
              </div>
            </header>

            <section
              className="attendance-history-record-controls"
              aria-label="Filter attendance records"
            >
              <form
                className="attendance-history-search"
                onSubmit={handleMonthSearch}
              >
                <label htmlFor="attendance-record-search">
                  Search recorded months
                </label>
                <div>
                  <input
                    id="attendance-record-search"
                    type="search"
                    value={monthSearch}
                    onChange={(event) => {
                      setMonthSearch(event.target.value);
                      setSearchError("");
                    }}
                    placeholder={`e.g. January ${selectedYear}`}
                  />
                  <button
                    type="submit"
                    disabled={recordedMonths.length === 0}
                  >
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
                      <h3>{month.name} {selectedYear}</h3>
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
                    const summary = monthSummaries.find(
                      (item) => item.key === month.key
                    );
                    const stats = summary?.stats || getGroupMonthStats(groupWorkers, month);
                    const signedCount = summary?.signedCount || 0;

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
                              aria-label={`${month.name} ${selectedYear}, ${group.name} attendance table`}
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
          </>
        )}
      </main>
      <SupervisorFooter />
    </>
  );
}

export default AttendanceHistory;
