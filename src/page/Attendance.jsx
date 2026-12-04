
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
  Printer,
  Download,
  Pencil,
  Trash2,
  Save,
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

function getMonthWeeks(month) {
  const dates = getMonthDates(month);
  if (!dates.length) return [];

  const weeks = [];
  let currentWeek = [];

  dates.forEach((date) => {
    const [year, monthNumber, day] = date.split("-").map(Number);
    const weekday = new Date(year, monthNumber - 1, day).getDay();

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

  // Worker editing state
  const [editingWorkerId, setEditingWorkerId] = useState("");
  const [editingWorkerName, setEditingWorkerName] = useState("");
  const [savingWorker, setSavingWorker] = useState(false);
  const [deletingWorkerId, setDeletingWorkerId] = useState("");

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

  useEffect(() => {
    const todayIndex = monthWeeks.findIndex((week) =>
      week.includes(today)
    );

    setSelectedWeekIndex(todayIndex >= 0 ? todayIndex : 0);
  }, [selectedMonth, today, monthWeeks]);

  // Close an unfinished name edit when changing groups.
  useEffect(() => {
    setEditingWorkerId("");
    setEditingWorkerName("");
  }, [selectedGroup]);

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
     TODAY AND PREVIOUS DAYS ARE ALLOWED
  ===================================================== */

  async function markAttendance(workerId, date) {
    if (date > today) {
      setError(
        "Future dates cannot be marked. You can record attendance for today or previous dates."
      );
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
     EDIT WORKER NAME
  ===================================================== */

  function startEditingWorker(worker) {
    setError("");
    setSuccess("");
    setEditingWorkerId(worker.id);
    setEditingWorkerName(worker.full_name || "");
  }

  function cancelEditingWorker() {
    setEditingWorkerId("");
    setEditingWorkerName("");
  }

  async function handleUpdateWorker(worker) {
    const newName = editingWorkerName.trim();

    if (!newName) {
      setError("Worker name cannot be empty.");
      return;
    }

    if (newName === worker.full_name) {
      cancelEditingWorker();
      return;
    }

    setSavingWorker(true);
    setError("");
    setSuccess("");

    try {
      const { data, error: updateError } = await supabase
        .from("workers")
        .update({ full_name: newName })
        .eq("id", worker.id)
        .eq("group_id", selectedGroup)
        .select("id, worker_code, full_name, group_id, daily_wage")
        .maybeSingle();

      if (updateError) throw updateError;

      if (!data) {
        throw new Error(
          "Worker name was not updated. Check your permissions and try again."
        );
      }

      setWorkers((current) =>
        current
          .map((item) => (item.id === worker.id ? data : item))
          .sort((a, b) => a.full_name.localeCompare(b.full_name))
      );

      setEditingWorkerId("");
      setEditingWorkerName("");
      setSuccess(`Worker name updated to ${newName}.`);
    } catch (err) {
      console.error("Error updating worker:", err);
      setError(err.message || "Unable to update worker name.");
    } finally {
      setSavingWorker(false);
    }
  }

  /* =====================================================
     DELETE WORKER
  ===================================================== */

  async function handleDeleteWorker(worker) {
    const confirmed = window.confirm(
      `Permanently delete ${worker.full_name}?\n\nThis will remove the worker from this group and delete all attendance records belonging to this worker. This action cannot be undone.`
    );

    if (!confirmed) return;

    setDeletingWorkerId(worker.id);
    setError("");
    setSuccess("");

    try {
      // The attendance.worker_id foreign key must use ON DELETE CASCADE.
      // Supabase will then remove this worker's attendance records
      // automatically when the worker is deleted.

      const { data, error: deleteError } = await supabase
        .from("workers")
        .delete()
        .eq("id", worker.id)
        .eq("group_id", selectedGroup)
        .select("id");

      if (deleteError) throw deleteError;

      if (!data || data.length === 0) {
        throw new Error(
          "Worker was not deleted. Check your permissions and try again."
        );
      }

      setWorkers((current) =>
        current.filter((item) => item.id !== worker.id)
      );

      setAttendance((current) =>
        current.filter((item) => item.worker_id !== worker.id)
      );

      if (editingWorkerId === worker.id) {
        cancelEditingWorker();
      }

      setSuccess(
        `${worker.full_name} and their attendance records have been deleted.`
      );
    } catch (err) {
      console.error("Error deleting worker:", err);

      setError(
        err.message ||
          "Unable to delete this worker. Check the attendance foreign key and your Supabase permissions."
      );
    } finally {
      setDeletingWorkerId("");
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
     PRINT AND DOWNLOAD GROUP ATTENDANCE
  ===================================================== */

  function handlePrintAttendance() {
    if (!selectedGroup || workers.length === 0) {
      setError("Select a group with workers before printing attendance.");
      return;
    }

    window.print();
  }

  function handleDownloadAttendance() {
    if (!selectedGroup || workers.length === 0) {
      setError("Select a group with workers before downloading attendance.");
      return;
    }

    const exportDates = monthDates.filter((date) => date <= today);

    const headers = [
      "Worker Name",
      ...exportDates,
      "Total Present",
      "Total Absent",
    ];

    const rows = workers.map((worker) => {
      const workerRecords = validAttendance.filter(
        (record) => record.worker_id === worker.id
      );

      const values = exportDates.map((date) => {
        const record = workerRecords.find((item) => item.work_date === date);

        if (record?.status === "present") return "Present";
        if (record?.status === "absent") return "Absent";

        return "Unmarked";
      });

      return [
        worker.full_name,
        ...values,
        workerRecords.filter((item) => item.status === "present").length,
        workerRecords.filter((item) => item.status === "absent").length,
      ];
    });

    const escapeCsv = (value) =>
      `"${String(value ?? "").replace(/"/g, '""')}"`;

    const csv = [headers, ...rows]
      .map((row) => row.map(escapeCsv).join(","))
      .join("\r\n");

    const blob = new Blob(["\uFEFF", csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    const safeGroupName =
      selectedGroupName.trim().replace(/[^a-z0-9-_]+/gi, "-") || "group";

    link.href = url;
    link.download = `${safeGroupName}-attendance-${selectedMonth}.csv`;

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    URL.revokeObjectURL(url);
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
            <th className="attendance-actions-column">Actions</th>
          </tr>
        </thead>

        <tbody>
          {workers.map((worker) => {
            const workerPresentCount = validAttendance.filter(
              (item) =>
                item.worker_id === worker.id &&
                item.status === "present"
            ).length;

            const isEditing = editingWorkerId === worker.id;
            const isDeleting = deletingWorkerId === worker.id;

            return (
              <tr key={worker.id}>
                <td className="attendance-worker-name">
                  {isEditing ? (
                    <input
                      type="text"
                      className="attendance-edit-name-input"
                      value={editingWorkerName}
                      onChange={(event) =>
                        setEditingWorkerName(event.target.value)
                      }
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          handleUpdateWorker(worker);
                        }

                        if (event.key === "Escape") {
                          cancelEditingWorker();
                        }
                      }}
                      autoFocus
                      maxLength={120}
                      aria-label={`Edit ${worker.full_name}`}
                    />
                  ) : (
                    worker.full_name
                  )}
                </td>

                {dates.map((date) => {
                  const isFuture = date > today;
                  const isToday = date === today;
                  const isLocked = isFuture;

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
                        disabled={
                          saving ||
                          isLocked ||
                          isEditing ||
                          isDeleting
                        }
                        title={
                          isFuture
                            ? "Future date — attendance is not available yet"
                            : isToday
                              ? status === "present"
                                ? "Present — click to mark absent"
                                : status === "absent"
                                  ? "Absent — click to clear"
                                  : "Click to mark present"
                              : "Previous date — click to update attendance"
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

                <td className="attendance-worker-actions">
                  {isEditing ? (
                    <div className="attendance-worker-action-buttons">
                      <button
                        type="button"
                        className="attendance-worker-save-button"
                        onClick={() => handleUpdateWorker(worker)}
                        disabled={savingWorker || !editingWorkerName.trim()}
                        title="Save worker name"
                        aria-label="Save worker name"
                      >
                        {savingWorker ? (
                          <RefreshCw size={15} className="attendance-loading-icon" />
                        ) : (
                          <Save size={15} />
                        )}
                      </button>

                      <button
                        type="button"
                        className="attendance-worker-cancel-button"
                        onClick={cancelEditingWorker}
                        disabled={savingWorker}
                        title="Cancel editing"
                        aria-label="Cancel editing"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ) : (
                    <div className="attendance-worker-action-buttons">
                      <button
                        type="button"
                        className="attendance-worker-edit-button"
                        onClick={() => startEditingWorker(worker)}
                        disabled={isDeleting || Boolean(deletingWorkerId)}
                        title={`Edit ${worker.full_name}`}
                        aria-label={`Edit ${worker.full_name}`}
                      >
                        <Pencil size={15} />
                      </button>

                      <button
                        type="button"
                        className="attendance-worker-delete-button"
                        onClick={() => handleDeleteWorker(worker)}
                        disabled={isDeleting || Boolean(deletingWorkerId)}
                        title={`Delete ${worker.full_name}`}
                        aria-label={`Delete ${worker.full_name}`}
                      >
                        {isDeleting ? (
                          <RefreshCw size={15} className="attendance-loading-icon" />
                        ) : (
                          <Trash2 size={15} />
                        )}
                      </button>
                    </div>
                  )}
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

            <div className="attendance-sheet-actions">
              <button
                type="button"
                className="attendance-export-button attendance-print-button"
                onClick={handlePrintAttendance}
                disabled={loading || workers.length === 0}
              >
                <Printer size={15} />
                Print
              </button>

              <button
                type="button"
                className="attendance-export-button attendance-download-button"
                onClick={handleDownloadAttendance}
                disabled={loading || workers.length === 0}
              >
                <Download size={15} />
                Download CSV
              </button>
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
              <div className="attendance-month-view">
                <div className="attendance-table-wrapper">
                  {renderAttendanceTable(monthDates)}
                </div>
              </div>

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
            You can record or update attendance for today and previous dates.
            Future dates are locked until they arrive.
          </p>
        </section>
      </main>

      <SupervisorFooter />
    </div>
  );
}

export default Attendance;
