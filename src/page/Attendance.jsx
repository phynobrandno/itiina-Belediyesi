import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CalendarDays,
  Check,
  X,
  UserPlus,
  Users,
  RefreshCw,
  AlertCircle,
  Lock,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import { supabase } from "../lib/supabaseClient";
import SupervisorHeader from "../component/SupervisorHeader";
import SupervisorSidebar from "../component/SupervisorSidebar";
import SupervisorFooter from "../component/SupervisorFooter";

import "./Attendance.css";

/* =====================================================
   DATE HELPERS
===================================================== */

function getToday() {
  const date = new Date();

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getCurrentMonth() {
  return getToday().slice(0, 7);
}

function getMonthDates(month) {
  if (!month) return [];

  const [year, monthNumber] = month.split("-").map(Number);
  const numberOfDays = new Date(year, monthNumber, 0).getDate();

  return Array.from({ length: numberOfDays }, (_, index) => {
    return `${month}-${String(index + 1).padStart(2, "0")}`;
  });
}

/*
  Creates Monday-to-Sunday weeks.

  Dates outside the selected month are excluded.
  Therefore, a week at the beginning or end of the
  month may contain fewer than seven dates.
*/
function getMonthWeeks(month) {
  const dates = getMonthDates(month);
  if (!dates.length) return [];

  const weeks = [];
  let currentWeek = [];

  dates.forEach((date) => {
    const [year, monthNumber, day] = date.split("-").map(Number);
    const weekday = new Date(year, monthNumber - 1, day).getDay();

    // Sunday = 0, Monday = 1 ... Saturday = 6
    // Start a new week every Monday.
    if (weekday === 1 && currentWeek.length > 0) {
      weeks.push(currentWeek);
      currentWeek = [];
    }

    currentWeek.push(date);
  });

  if (currentWeek.length > 0) {
    weeks.push(currentWeek);
  }

  return weeks;
}

function getWeekday(date) {
  const [year, month, day] = date.split("-").map(Number);

  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    weekday: "short",
  });
}

function getDayNumber(date) {
  return Number(date.slice(-2));
}

function formatMonth(month) {
  if (!month) return "";

  const [year, monthNumber] = month.split("-").map(Number);

  return new Date(year, monthNumber - 1, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

function formatToday(date) {
  if (!date) return "";

  const [year, month, day] = date.split("-").map(Number);

  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatWeekRange(dates) {
  if (!dates.length) return "";

  const first = dates[0];
  const last = dates[dates.length - 1];

  const [firstYear, firstMonth, firstDay] = first.split("-").map(Number);
  const [lastYear, lastMonth, lastDay] = last.split("-").map(Number);

  const firstDate = new Date(firstYear, firstMonth - 1, firstDay);
  const lastDate = new Date(lastYear, lastMonth - 1, lastDay);

  const firstText = firstDate.toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
  });

  const lastText = lastDate.toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return `${firstText} – ${lastText}`;
}

/* =====================================================
   ATTENDANCE COMPONENT
===================================================== */

function Attendance() {
  const navigate = useNavigate();

  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [groups, setGroups] = useState([]);
  const [selectedGroup, setSelectedGroup] = useState("");

  const [workers, setWorkers] = useState([]);
  const [attendance, setAttendance] = useState([]);

  const [today, setToday] = useState(getToday());
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth());

  const [selectedWeekIndex, setSelectedWeekIndex] = useState(0);

  const [workerName, setWorkerName] = useState("");

  const [loading, setLoading] = useState(true);
  const [addingWorker, setAddingWorker] = useState(false);
  const [savingCell, setSavingCell] = useState("");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const monthDates = useMemo(
    () => getMonthDates(selectedMonth),
    [selectedMonth]
  );

  const monthWeeks = useMemo(
    () => getMonthWeeks(selectedMonth),
    [selectedMonth]
  );

  const currentWeek = monthWeeks[selectedWeekIndex] || [];

  /* =====================================================
     AUTOMATIC DATE AND MONTH UPDATE
  ===================================================== */

  useEffect(() => {
    function updateCurrentDate() {
      const currentDate = getToday();

      setToday(currentDate);
      setSelectedMonth(currentDate.slice(0, 7));
    }

    updateCurrentDate();

    const interval = setInterval(updateCurrentDate, 30000);

    return () => clearInterval(interval);
  }, []);

  /*
    Whenever the month changes, automatically select
    the week containing today.
  */
  useEffect(() => {
    const todayIndex = monthWeeks.findIndex((week) =>
      week.includes(today)
    );

    setSelectedWeekIndex(todayIndex >= 0 ? todayIndex : 0);
  }, [selectedMonth, today, monthWeeks]);

  /* =====================================================
     LOAD SUPERVISOR GROUPS
  ===================================================== */

  const loadGroups = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        navigate("/supervisor/Login", { replace: true });
        return;
      }

      const { data, error: groupsError } = await supabase
        .from("groups")
        .select("id, name")
        .eq("supervisor_id", user.id)
        .order("name");

      if (groupsError) throw groupsError;

      setGroups(data || []);

      if (data?.length > 0) {
        setSelectedGroup((current) => {
          if (current && data.some((group) => group.id === current)) {
            return current;
          }

          return data[0].id;
        });
      } else {
        setSelectedGroup("");
        setWorkers([]);
        setAttendance([]);
      }
    } catch (err) {
      console.error("Error loading groups:", err);
      setError(err.message || "Unable to load your assigned groups.");
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  /* =====================================================
     LOAD WORKERS AND MONTHLY ATTENDANCE
  ===================================================== */

  const loadWorkersAndAttendance = useCallback(async () => {
    if (!selectedGroup) {
      setWorkers([]);
      setAttendance([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const { data: workerData, error: workerError } = await supabase
        .from("workers")
        .select("id, worker_code, full_name, group_id, daily_wage")
        .eq("group_id", selectedGroup)
        .order("full_name");

      if (workerError) throw workerError;

      const loadedWorkers = workerData || [];
      setWorkers(loadedWorkers);

      if (loadedWorkers.length === 0) {
        setAttendance([]);
        return;
      }

      const workerIds = loadedWorkers.map((worker) => worker.id);

      const firstDate = `${selectedMonth}-01`;

      const [year, month] = selectedMonth.split("-").map(Number);
      const lastDay = new Date(year, month, 0).getDate();

      const monthLastDate = `${selectedMonth}-${String(lastDay).padStart(
        2,
        "0"
      )}`;

      const lastDate = today < monthLastDate ? today : monthLastDate;

      const { data: attendanceData, error: attendanceError } =
        await supabase
          .from("attendance")
          .select("id, worker_id, work_date, status")
          .in("worker_id", workerIds)
          .gte("work_date", firstDate)
          .lte("work_date", lastDate);

      if (attendanceError) throw attendanceError;

      setAttendance(
        (attendanceData || []).filter(
          (record) => record.work_date <= today
        )
      );
    } catch (err) {
      console.error("Error loading attendance:", err);
      setError(err.message || "Unable to load attendance records.");
    } finally {
      setLoading(false);
    }
  }, [selectedGroup, selectedMonth, today]);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  useEffect(() => {
    loadWorkersAndAttendance();
  }, [loadWorkersAndAttendance]);

  /* =====================================================
     GET WORKER ATTENDANCE STATUS
  ===================================================== */

  function getStatus(workerId, date) {
    if (date > today) return "";

    const record = attendance.find(
      (item) =>
        item.worker_id === workerId &&
        item.work_date === date
    );

    return record?.status || "";
  }

  /* =====================================================
     MARK ATTENDANCE
     ONLY TODAY CAN BE MARKED
  ===================================================== */

  async function markAttendance(workerId, date) {
    if (date !== today) {
      setError("Attendance can only be recorded for today.");
      return;
    }

    const currentStatus = getStatus(workerId, date);

    let nextStatus = "";

    if (currentStatus === "") {
      nextStatus = "present";
    } else if (currentStatus === "present") {
      nextStatus = "absent";
    } else {
      nextStatus = "";
    }

    const cellKey = `${workerId}-${date}`;

    setSavingCell(cellKey);
    setError("");
    setSuccess("");

    try {
      if (nextStatus === "") {
        const { error: deleteError } = await supabase
          .from("attendance")
          .delete()
          .eq("worker_id", workerId)
          .eq("work_date", date);

        if (deleteError) throw deleteError;

        setAttendance((current) =>
          current.filter(
            (item) =>
              !(
                item.worker_id === workerId &&
                item.work_date === date
              )
          )
        );
      } else {
        const { data, error: upsertError } = await supabase
          .from("attendance")
          .upsert(
            {
              worker_id: workerId,
              work_date: date,
              status: nextStatus,
            },
            {
              onConflict: "worker_id,work_date",
            }
          )
          .select()
          .single();

        if (upsertError) throw upsertError;

        setAttendance((current) => {
          const filtered = current.filter(
            (item) =>
              !(
                item.worker_id === workerId &&
                item.work_date === date
              )
          );

          return [...filtered, data];
        });
      }
    } catch (err) {
      console.error("Error saving attendance:", err);
      setError(err.message || "Unable to save attendance.");
    } finally {
      setSavingCell("");
    }
  }

  /* =====================================================
     ADD WORKER
  ===================================================== */

  async function handleAddWorker(event) {
    event.preventDefault();

    const name = workerName.trim();

    if (!name || !selectedGroup) return;

    setAddingWorker(true);
    setError("");
    setSuccess("");

    try {
      const { data, error: insertError } = await supabase
        .from("workers")
        .insert({
          full_name: name,
          group_id: selectedGroup,
        })
        .select("id, worker_code, full_name, group_id, daily_wage")
        .single();

      if (insertError) throw insertError;

      setWorkers((current) =>
        [...current, data].sort((a, b) =>
          a.full_name.localeCompare(b.full_name)
        )
      );

      setWorkerName("");
      setSuccess(`${name} has been added successfully.`);
    } catch (err) {
      console.error("Error adding worker:", err);
      setError(err.message || "Unable to add worker.");
    } finally {
      setAddingWorker(false);
    }
  }

  /* =====================================================
     REFRESH
  ===================================================== */

  async function handleRefresh() {
    const currentDate = getToday();
    const currentMonth = currentDate.slice(0, 7);

    setToday(currentDate);
    setSelectedMonth(currentMonth);
    setError("");

    if (!selectedGroup) return;

    setLoading(true);

    try {
      const { data: workerData, error: workerError } = await supabase
        .from("workers")
        .select("id, worker_code, full_name, group_id, daily_wage")
        .eq("group_id", selectedGroup)
        .order("full_name");

      if (workerError) throw workerError;

      const loadedWorkers = workerData || [];
      setWorkers(loadedWorkers);

      if (loadedWorkers.length === 0) {
        setAttendance([]);
        return;
      }

      const workerIds = loadedWorkers.map((worker) => worker.id);

      const firstDate = `${currentMonth}-01`;

      const [year, month] = currentMonth.split("-").map(Number);
      const lastDay = new Date(year, month, 0).getDate();

      const monthLastDate = `${currentMonth}-${String(lastDay).padStart(
        2,
        "0"
      )}`;

      const lastDate =
        currentDate < monthLastDate ? currentDate : monthLastDate;

      const { data: attendanceData, error: attendanceError } =
        await supabase
          .from("attendance")
          .select("id, worker_id, work_date, status")
          .in("worker_id", workerIds)
          .gte("work_date", firstDate)
          .lte("work_date", lastDate);

      if (attendanceError) throw attendanceError;

      setAttendance(
        (attendanceData || []).filter(
          (record) => record.work_date <= currentDate
        )
      );
    } catch (err) {
      console.error("Error refreshing attendance:", err);
      setError(err.message || "Unable to refresh attendance.");
    } finally {
      setLoading(false);
    }
  }

  /* =====================================================
     WEEK NAVIGATION
  ===================================================== */

  function showPreviousWeek() {
    setSelectedWeekIndex((current) => Math.max(0, current - 1));
  }

  function showNextWeek() {
    setSelectedWeekIndex((current) =>
      Math.min(monthWeeks.length - 1, current + 1)
    );
  }

  /* =====================================================
     LOGOUT
  ===================================================== */

  async function handleLogout() {
    await supabase.auth.signOut();
    navigate("/supervisor/Login", { replace: true });
  }

  /* =====================================================
     MONTHLY SUMMARY COUNTS
  ===================================================== */

  const validAttendance = attendance.filter(
    (item) => item.work_date <= today
  );

  const presentCount = validAttendance.filter(
    (item) => item.status === "present"
  ).length;

  const absentCount = validAttendance.filter(
    (item) => item.status === "absent"
  ).length;

  const markedCount = presentCount + absentCount;

  const totalPossible = workers.length * Number(today.slice(-2));

  const selectedGroupName =
    groups.find((group) => group.id === selectedGroup)?.name || "";

  /* =====================================================
     ATTENDANCE TABLE RENDERER
  ===================================================== */

  function renderAttendanceTable(dates, compact = false) {
    return (
      <table
        className={`attendance-table ${
          compact ? "attendance-week-table" : "attendance-month-table"
        }`}
      >
        <thead>
          <tr>
            <th className="attendance-worker-column">Worker Name</th>

            {dates.map((date) => (
              <th
                key={date}
                className={date === today ? "attendance-today-column" : ""}
              >
                {compact ? (
                  <>
                    <span className="attendance-weekday">
                      {getWeekday(date)}
                    </span>
                    <strong>{getDayNumber(date)}</strong>
                  </>
                ) : (
                  getDayNumber(date)
                )}

                {date === today && (
                  <span className="attendance-today-label">Today</span>
                )}
              </th>
            ))}

            <th className="attendance-total-column">Present</th>
          </tr>
        </thead>

        <tbody>
          {workers.map((worker) => {
            const workerPresentCount = validAttendance.filter(
              (item) =>
                item.worker_id === worker.id &&
                item.status === "present"
            ).length;

            return (
              <tr key={worker.id}>
                <td className="attendance-worker-name">
                  {worker.full_name}
                </td>

                {dates.map((date) => {
                  const isFuture = date > today;
                  const isToday = date === today;
                  const isLocked = !isToday;

                  const status = isFuture
                    ? ""
                    : getStatus(worker.id, date);

                  const cellKey = `${worker.id}-${date}`;
                  const saving = savingCell === cellKey;

                  return (
                    <td
                      key={date}
                      className={
                        isToday ? "attendance-today-column" : ""
                      }
                    >
                      <button
                        type="button"
                        className={`attendance-cell-button ${
                          status === "present"
                            ? "is-present"
                            : status === "absent"
                              ? "is-absent"
                              : ""
                        } ${isLocked ? "is-locked" : ""}`}
                        onClick={() => markAttendance(worker.id, date)}
                        disabled={saving || isLocked}
                        title={
                          isFuture
                            ? "Future date — attendance is not available yet"
                            : isToday
                              ? status === "present"
                                ? "Present — click to mark absent"
                                : status === "absent"
                                  ? "Absent — click to clear"
                                  : "Click to mark present"
                              : "Past date — locked"
                        }
                        aria-label={`${worker.full_name}, ${date}, ${
                          status || "unmarked"
                        }`}
                      >
                        {saving ? (
                          <span className="attendance-cell-saving">
                            ...
                          </span>
                        ) : status === "present" ? (
                          <span className="attendance-status-sticker present-sticker">
                            <Check size={17} strokeWidth={3} />
                          </span>
                        ) : status === "absent" ? (
                          <span className="attendance-status-sticker absent-sticker">
                            <X size={17} strokeWidth={3} />
                          </span>
                        ) : isLocked ? (
                          <span className="attendance-locked-icon">
                            <Lock size={11} />
                          </span>
                        ) : null}
                      </button>
                    </td>
                  );
                })}

                <td className="attendance-total-cell">
                  {workerPresentCount}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  }

  /* =====================================================
     PAGE UI
  ===================================================== */

  return (
    <div className="supervisor-app">
      <SupervisorHeader
        onMenuToggle={() => setSidebarOpen((open) => !open)}
        onSignOut={handleLogout}
      />

      <SupervisorSidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <main className="supervisor-main-content attendance-page">
        {/* PAGE HEADER */}

        <div className="attendance-page-header">
          <div>
            <span className="attendance-eyebrow">
              SUPERVISOR WORKSPACE
            </span>

            <h1>Attendance Management</h1>

            <p>
              Record and manage your workers' daily attendance.
            </p>
          </div>

          <button
            type="button"
            className="attendance-refresh-button"
            onClick={handleRefresh}
            disabled={loading}
          >
            <RefreshCw size={17} />
            Refresh
          </button>
        </div>

        {/* MESSAGES */}

        {error && (
          <div className="attendance-message attendance-error">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="attendance-message attendance-success">
            <Check size={18} />
            <span>{success}</span>
          </div>
        )}

        {/* GROUP AND MONTH */}

        <section className="attendance-toolbar">
          <div className="attendance-filter">
            <label htmlFor="attendance-group">Select Group</label>

            <select
              id="attendance-group"
              value={selectedGroup}
              onChange={(event) => setSelectedGroup(event.target.value)}
              disabled={loading || groups.length === 0}
            >
              {groups.length === 0 ? (
                <option value="">No assigned groups</option>
              ) : (
                groups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="attendance-filter">
            <label>Current Attendance Month</label>

            <div className="attendance-month-input">
              <CalendarDays size={18} />
              <strong>{formatMonth(selectedMonth)}</strong>
            </div>
          </div>
        </section>

        {/* MONTHLY SUMMARY */}

        <section className="attendance-summary">
          <div className="attendance-summary-card">
            <div className="attendance-summary-icon total-icon">
              <Users size={22} />
            </div>
            <div>
              <span>Total Workers</span>
              <strong>{workers.length}</strong>
            </div>
          </div>

          <div className="attendance-summary-card">
            <div className="attendance-summary-icon present-icon">
              <Check size={22} />
            </div>
            <div>
              <span>Present Days</span>
              <strong>{presentCount}</strong>
            </div>
          </div>

          <div className="attendance-summary-card">
            <div className="attendance-summary-icon absent-icon">
              <X size={22} />
            </div>
            <div>
              <span>Absent Days</span>
              <strong>{absentCount}</strong>
            </div>
          </div>

          <div className="attendance-summary-card">
            <div className="attendance-summary-icon marked-icon">
              <CalendarDays size={22} />
            </div>
            <div>
              <span>Marked Days</span>
              <strong>
                {markedCount} / {totalPossible}
              </strong>
            </div>
          </div>
        </section>

        {/* ADD WORKER */}

        <section className="attendance-worker-section">
          <div className="attendance-section-heading">
            <div>
              <h2>Add Worker</h2>
              <p>Add a worker directly to your assigned group.</p>
            </div>
          </div>

          <form
            className="attendance-add-worker-form"
            onSubmit={handleAddWorker}
          >
            <div className="attendance-worker-input">
              <Users size={19} />

              <input
                type="text"
                placeholder="Enter worker's full name"
                value={workerName}
                onChange={(event) => setWorkerName(event.target.value)}
                required
                disabled={!selectedGroup}
              />
            </div>

            <button
              type="submit"
              disabled={addingWorker || !selectedGroup}
            >
              <UserPlus size={18} />
              {addingWorker ? "Adding..." : "Add Worker"}
            </button>
          </form>
        </section>

        {/* MONTHLY ATTENDANCE SHEET */}

        <section className="attendance-sheet-section">
          <div className="attendance-sheet-heading">
            <div>
              <h2>{formatMonth(selectedMonth)} Attendance</h2>

              <p>
                {selectedGroupName || "No group selected"}
                {" · "}
                Today: {formatToday(today)}
              </p>
            </div>

            <div className="attendance-sheet-legend">
              <span>
                <b className="legend-present">✓</b>
                Present
              </span>

              <span>
                <b className="legend-absent">✕</b>
                Absent
              </span>

              <span>
                <b className="legend-empty">—</b>
                Unmarked
              </span>

              <span>
                <Lock size={13} />
                Locked dates
              </span>
            </div>
          </div>

          {loading ? (
            <div className="attendance-empty-state">
              <RefreshCw
                size={25}
                className="attendance-loading-icon"
              />
              <p>Loading attendance...</p>
            </div>
          ) : groups.length === 0 ? (
            <div className="attendance-empty-state">
              <Users size={32} />
              <h3>No Group Assigned</h3>
              <p>
                Contact your administrator to assign you to a group.
              </p>
            </div>
          ) : workers.length === 0 ? (
            <div className="attendance-empty-state">
              <Users size={32} />
              <h3>No Workers Yet</h3>
              <p>
                Add workers to this group to start recording attendance.
              </p>
            </div>
          ) : (
            <>
              {/* DESKTOP: FULL MONTH TABLE */}

              <div className="attendance-month-view">
                <div className="attendance-table-wrapper">
                  {renderAttendanceTable(monthDates)}
                </div>
              </div>

              {/* TABLET AND MOBILE: WEEKLY TABLE */}

              <div className="attendance-week-view">
                <div className="attendance-week-navigation">
                  <button
                    type="button"
                    onClick={showPreviousWeek}
                    disabled={selectedWeekIndex === 0}
                    aria-label="Previous week"
                  >
                    <ChevronLeft size={18} />
                    <span>Previous</span>
                  </button>

                  <div className="attendance-week-title">
                    <strong>
                      Week {selectedWeekIndex + 1} of {monthWeeks.length}
                    </strong>
                    <span>{formatWeekRange(currentWeek)}</span>
                  </div>

                  <button
                    type="button"
                    onClick={showNextWeek}
                    disabled={
                      selectedWeekIndex >= monthWeeks.length - 1
                    }
                    aria-label="Next week"
                  >
                    <span>Next</span>
                    <ChevronRight size={18} />
                  </button>
                </div>

                {renderAttendanceTable(currentWeek, true)}

                <div className="attendance-week-dots">
                  {monthWeeks.map((week, index) => (
                    <button
                      key={week[0]}
                      type="button"
                      className={
                        index === selectedWeekIndex ? "active" : ""
                      }
                      onClick={() => setSelectedWeekIndex(index)}
                      aria-label={`Show week ${index + 1}`}
                      title={`Week ${index + 1}`}
                    />
                  ))}
                </div>
              </div>
            </>
          )}

          <p className="attendance-instruction">
            You can only record attendance on today's date.
            Previous and future dates are locked.
          </p>
        </section>
      </main>

      <SupervisorFooter />
    </div>
  );
}

export default Attendance;