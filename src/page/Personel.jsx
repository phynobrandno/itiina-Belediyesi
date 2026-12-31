
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search,
  Users,
  UserRound,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  XCircle,
  Clock3,
  RefreshCw,
  ArrowLeft,
  BriefcaseBusiness,
  MapPin,
  Plus,
  X,
  Save,
  UserPlus,
  AlertCircle,
} from "lucide-react";

import { supabase } from "../lib/supabaseClient";

import SupervisorHeader from "../component/SupervisorHeader";
import SupervisorSidebar from "../component/SupervisorSidebar";
import SupervisorFooter from "../component/SupervisorFooter";

import "../component/SupervisorLayout.css";
import "./Personel.css";

function ProtectedName({ children, className = "" }) {
  return (
    <span className={`notranslate ${className}`.trim()} translate="no">
      {children}
    </span>
  );
}

function Personel() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [workers, setWorkers] = useState([]);
  const [groups, setGroups] = useState([]);
  const [attendance, setAttendance] = useState([]);

  const [selectedWorker, setSelectedWorker] = useState(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedGroup, setSelectedGroup] = useState("all");

  const [currentMonth, setCurrentMonth] = useState(new Date());

  const [loading, setLoading] = useState(true);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [savingWorker, setSavingWorker] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showAddForm, setShowAddForm] = useState(false);

  const [newWorker, setNewWorker] = useState({
    full_name: "",
    worker_code: "",
    group_id: "",
    daily_wage: "0",
  });

  const monthYear = currentMonth.getFullYear();
  const monthIndex = currentMonth.getMonth();

  const monthLabel = currentMonth.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  const dateKey = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  // Load only groups and workers assigned to this supervisor.
  const loadPersonnel = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        throw new Error("Your session has expired. Please log in again.");
      }

      const { data: groupData, error: groupError } = await supabase
        .from("groups")
        .select("id, name")
        .eq("supervisor_id", user.id)
        .order("name", { ascending: true });

      if (groupError) throw groupError;

      const assignedGroups = groupData || [];
      setGroups(assignedGroups);

      if (assignedGroups.length === 0) {
        setWorkers([]);
        return;
      }

      const groupIds = assignedGroups.map((group) => group.id);

      const { data: workerData, error: workerError } = await supabase
        .from("workers")
        .select("id, worker_code, full_name, group_id, daily_wage")
        .in("group_id", groupIds)
        .order("full_name", { ascending: true });

      if (workerError) throw workerError;

      const safeWorkers = (workerData || []).filter((worker) =>
        groupIds.includes(worker.group_id)
      );

      setWorkers(safeWorkers);
    } catch (err) {
      console.error("Personnel loading error:", err);
      setError(err.message || "Unable to load personnel.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPersonnel();
  }, [loadPersonnel]);

  // Add a new employee.
  const handleAddWorker = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    const fullName = newWorker.full_name.trim();
    const workerCode = newWorker.worker_code.trim();
    const groupId = newWorker.group_id;
    const dailyWage = Number(newWorker.daily_wage);

    if (!fullName) {
      setError("Please enter the employee's full name.");
      return;
    }

    if (!groupId) {
      setError("Please select an assigned group.");
      return;
    }

    const validGroup = groups.some((group) => group.id === groupId);

    if (!validGroup) {
      setError("You can only add employees to your assigned groups.");
      return;
    }

    if (
      newWorker.daily_wage.trim() === "" ||
      !Number.isFinite(dailyWage) ||
      dailyWage < 0
    ) {
      setError("Please enter a valid daily wage.");
      return;
    }

    if (
      workerCode &&
      workers.some(
        (worker) =>
          worker.worker_code?.toLowerCase() === workerCode.toLowerCase()
      )
    ) {
      setError("This employee code is already in your directory.");
      return;
    }

    setSavingWorker(true);

    try {
      const { data, error: insertError } = await supabase
        .from("workers")
        .insert({
          full_name: fullName,
          worker_code: workerCode || null,
          group_id: groupId,
          daily_wage: dailyWage,
        })
        .select("id, worker_code, full_name, group_id, daily_wage")
        .single();

      if (insertError) throw insertError;

      setWorkers((previous) =>
        [...previous, data].sort((a, b) =>
          a.full_name.localeCompare(b.full_name)
        )
      );

      setNewWorker({
        full_name: "",
        worker_code: "",
        group_id: "",
        daily_wage: "0",
      });

      setShowAddForm(false);
      setSuccess("Employee added successfully.");
    } catch (err) {
      console.error("Add employee error:", err);

      if (err.code === "23505") {
        setError("That employee code already exists. Please use another code.");
      } else {
        setError(err.message || "Unable to add employee.");
      }
    } finally {
      setSavingWorker(false);
    }
  };

  const closeAddForm = () => {
    if (savingWorker) return;

    setShowAddForm(false);

    setNewWorker({
      full_name: "",
      worker_code: "",
      group_id: "",
      daily_wage: "0",
    });
  };

  const updateNewWorker = (field, value) => {
    setNewWorker((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  // Load monthly attendance for the selected employee.
  const loadWorkerAttendance = useCallback(
    async (worker) => {
      if (!worker?.id) return;

      const belongsToAssignedGroup = groups.some(
        (group) => group.id === worker.group_id
      );

      if (!belongsToAssignedGroup) {
        setError("You cannot access this employee's attendance.");
        setAttendance([]);
        return;
      }

      setAttendanceLoading(true);
      setError("");
      setAttendance([]);

      try {
        const year = currentMonth.getFullYear();
        const month = currentMonth.getMonth();

        const firstDay = new Date(year, month, 1);
        const lastDay = new Date(year, month + 1, 0);

        const startDate = dateKey(firstDay);
        const endDate = dateKey(lastDay);

        const { data, error: attendanceError } = await supabase
          .from("attendance")
          .select("id, worker_id, work_date, status")
          .eq("worker_id", worker.id)
          .gte("work_date", startDate)
          .lte("work_date", endDate)
          .order("work_date", { ascending: true });

        if (attendanceError) throw attendanceError;

        setAttendance(data || []);
      } catch (err) {
        console.error("Employee attendance error:", err);
        setError(err.message || "Unable to load employee attendance.");
      } finally {
        setAttendanceLoading(false);
      }
    },
    [currentMonth, groups]
  );

  useEffect(() => {
    if (selectedWorker) {
      loadWorkerAttendance(selectedWorker);
    }
  }, [selectedWorker, currentMonth, loadWorkerAttendance]);

  const attendanceMap = useMemo(() => {
    const map = {};

    attendance.forEach((record) => {
      map[record.work_date] = record.status;
    });

    return map;
  }, [attendance]);

  const filteredWorkers = useMemo(() => {
    return workers.filter((worker) => {
      const search = searchTerm.toLowerCase().trim();

      const matchesSearch =
        worker.full_name?.toLowerCase().includes(search) ||
        worker.worker_code?.toLowerCase().includes(search);

      const matchesGroup =
        selectedGroup === "all" || worker.group_id === selectedGroup;

      const belongsToAssignedGroup = groups.some(
        (group) => group.id === worker.group_id
      );

      return matchesSearch && matchesGroup && belongsToAssignedGroup;
    });
  }, [workers, searchTerm, selectedGroup, groups]);

  const getGroupName = (groupId) => {
    return groups.find((group) => group.id === groupId)?.name || "Unassigned";
  };

  const presentCount = attendance.filter(
    (record) => record.status === "present"
  ).length;

  const absentCount = attendance.filter(
    (record) => record.status === "absent"
  ).length;

  const daysInMonth = new Date(
    monthYear,
    monthIndex + 1,
    0
  ).getDate();

  // Monday-first calendar.
  const firstDayOffset =
    (new Date(monthYear, monthIndex, 1).getDay() + 6) % 7;

  const calendarDays = useMemo(() => {
    const days = [];

    for (let i = 0; i < firstDayOffset; i++) {
      days.push(null);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(monthYear, monthIndex, day);
      const key = dateKey(date);

      days.push({
        day,
        key,
        status: attendanceMap[key] || null,
        isToday: key === dateKey(new Date()),
      });
    }

    return days;
  }, [
    firstDayOffset,
    daysInMonth,
    monthYear,
    monthIndex,
    attendanceMap,
  ]);

  const attendanceWeeks = useMemo(() => {
    const weeks = [];

    for (let i = 0; i < calendarDays.length; i += 7) {
      weeks.push(calendarDays.slice(i, i + 7));
    }

    return weeks;
  }, [calendarDays]);

  const changeMonth = (direction) => {
    setCurrentMonth((previous) =>
      new Date(
        previous.getFullYear(),
        previous.getMonth() + direction,
        1
      )
    );
  };

  const openWorker = (worker) => {
    const belongsToAssignedGroup = groups.some(
      (group) => group.id === worker.group_id
    );

    if (!belongsToAssignedGroup) {
      setError("You cannot access this employee.");
      return;
    }

    setSidebarOpen(false);
    setError("");
    setSuccess("");
    setAttendance([]);
    setSelectedWorker(worker);
    setCurrentMonth(new Date());
  };

  const closeWorker = () => {
    setSelectedWorker(null);
    setAttendance([]);
    setError("");
    setSuccess("");
  };

  const refreshPage = () => {
    if (selectedWorker) {
      loadWorkerAttendance(selectedWorker);
    } else {
      loadPersonnel();
    }
  };

  const getDayStatus = (day) => {
    if (!day) return null;

    if (day.status === "present") {
      return (
        <span className="personel-day-status present" title="Present">
          <CheckCircle2 size={17} />
        </span>
      );
    }

    if (day.status === "absent") {
      return (
        <span className="personel-day-status absent" title="Absent">
          <XCircle size={17} />
        </span>
      );
    }

    return (
      <span className="personel-day-status unmarked" title="Not recorded">
        <Clock3 size={16} />
      </span>
    );
  };

  return (
    <div className="supervisor-layout personel-layout">

      <SupervisorSidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="supervisor-main personel-main">

        <SupervisorHeader
          onMenuToggle={() => setSidebarOpen((open) => !open)}
        />

        <main className="personel-content">

          {!selectedWorker ? (
            <>

              <div className="personel-page-heading">
                <div>
                  <span className="personel-eyebrow">
                    SUPERVISOR MANAGEMENT
                  </span>

                  <h1>Personnel</h1>

                  <p>
                    View and manage employees assigned to your groups.
                  </p>
                </div>

                <button
                  className="personel-refresh-button"
                  onClick={refreshPage}
                  disabled={loading}
                  type="button"
                >
                  <RefreshCw
                    size={17}
                    className={loading ? "personel-spinning" : ""}
                  />
                  Refresh
                </button>
              </div>

              <div className="personel-stat-grid">

                <div className="personel-stat-card">
                  <div className="personel-stat-icon green">
                    <Users size={22} />
                  </div>

                  <div>
                    <span>Total employees</span>
                    <strong>{workers.length}</strong>
                  </div>
                </div>

                <div className="personel-stat-card">
                  <div className="personel-stat-icon gold">
                    <BriefcaseBusiness size={22} />
                  </div>

                  <div>
                    <span>My assigned groups</span>
                    <strong>{groups.length}</strong>
                  </div>
                </div>

                <div className="personel-stat-card">
                  <div className="personel-stat-icon blue">
                    <UserRound size={22} />
                  </div>

                  <div>
                    <span>Showing employees</span>
                    <strong>{filteredWorkers.length}</strong>
                  </div>
                </div>

              </div>

              <section className="personel-directory">

                <div className="personel-section-heading">

                  <div>
                    <h2>Employee directory</h2>

                    <p>
                      Select an employee to view their monthly attendance.
                    </p>
                  </div>

                  <div className="personel-directory-actions">

                    <span className="personel-count">
                      {filteredWorkers.length} employees
                    </span>

                    <button
                      type="button"
                      className="personel-add-button"
                      onClick={() => {
                        setError("");
                        setSuccess("");
                        setShowAddForm(true);
                      }}
                      disabled={groups.length === 0}
                    >
                      <Plus size={18} />
                      Add Employee
                    </button>

                  </div>
                </div>

                {success && (
                  <div className="personel-success">
                    <CheckCircle2 size={18} />

                    <span>{success}</span>

                    <button
                      type="button"
                      onClick={() => setSuccess("")}
                      aria-label="Dismiss success message"
                    >
                      <X size={17} />
                    </button>
                  </div>
                )}

                <div className="personel-toolbar">

                  <div className="personel-search">
                    <Search size={19} />

                    <input
                      type="search"
                      placeholder="Search by employee name or code..."
                      value={searchTerm}
                      onChange={(event) => setSearchTerm(event.target.value)}
                    />
                  </div>

                  <select
                    className="personel-group-filter"
                    value={selectedGroup}
                    onChange={(event) => setSelectedGroup(event.target.value)}
                  >
                    <option value="all">My assigned groups</option>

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

                {error && (
                  <div className="personel-error">
                    <AlertCircle size={18} />

                    <span>{error}</span>

                    <button type="button" onClick={refreshPage}>
                      Try again
                    </button>
                  </div>
                )}

                {loading ? (
                  <div className="personel-empty">
                    <RefreshCw
                      className="personel-spinning"
                      size={30}
                    />

                    <h3>Loading employees...</h3>

                    <p>
                      Please wait while we load your assigned personnel.
                    </p>
                  </div>

                ) : filteredWorkers.length === 0 ? (

                  <div className="personel-empty">

                    <Users size={38} />

                    <h3>
                      {groups.length === 0
                        ? "No groups assigned"
                        : workers.length === 0
                          ? "No employees found"
                          : "No matching employees"}
                    </h3>

                    <p>
                      {groups.length === 0
                        ? "You currently have no groups assigned to your supervisor account."
                        : workers.length === 0
                          ? "There are currently no employees in your assigned groups. You can add your first employee using the Add Employee button."
                          : "Try changing your search or group filter."}
                    </p>

                    {groups.length > 0 && workers.length === 0 && (
                      <button
                        type="button"
                        className="personel-add-button"
                        onClick={() => {
                          setError("");
                          setShowAddForm(true);
                        }}
                      >
                        <Plus size={18} />
                        Add your first employee
                      </button>
                    )}

                  </div>

                ) : (

                  <div className="personel-worker-grid">

                    {filteredWorkers.map((worker) => (

                      <button
                        type="button"
                        className="personel-worker-card"
                        key={worker.id}
                        onClick={() => openWorker(worker)}
                      >

                        <div className="personel-worker-top">

                          <div
                            className="personel-worker-avatar notranslate"
                            translate="no"
                          >
                            {worker.full_name?.charAt(0)?.toUpperCase() || "?"}
                          </div>

                          <span className="personel-view-label">
                            View record <ChevronRight size={15} />
                          </span>

                        </div>

                        <div className="personel-worker-info">

                          <h3>
                            <ProtectedName>
                              {worker.full_name}
                            </ProtectedName>
                          </h3>

                          <p>
                            {worker.worker_code ? (
                              <ProtectedName>{worker.worker_code}</ProtectedName>
                            ) : (
                              "No employee code"
                            )}
                          </p>

                        </div>

                        <div className="personel-worker-group">
                          <MapPin size={15} />

                          {!groups.some((group) => group.id === worker.group_id) ? (
                            "Unassigned"
                          ) : (
                            <ProtectedName>
                              {getGroupName(worker.group_id)}
                            </ProtectedName>
                          )}
                        </div>

                        <div className="personel-worker-footer">
                          <CalendarDays size={16} />

                          <span>View monthly attendance</span>
                        </div>

                      </button>

                    ))}

                  </div>

                )}

              </section>

              {showAddForm && (

                <div
                  className="personel-modal-overlay"
                  onMouseDown={(event) => {
                    if (event.target === event.currentTarget) {
                      closeAddForm();
                    }
                  }}
                >

                  <section
                    className="personel-add-modal"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="personel-add-title"
                  >

                    <div className="personel-modal-heading">

                      <div className="personel-modal-icon">
                        <UserPlus size={23} />
                      </div>

                      <div>
                        <h2 id="personel-add-title">
                          Add New Employee
                        </h2>

                        <p>
                          Add an employee to one of your assigned groups.
                        </p>
                      </div>

                      <button
                        type="button"
                        className="personel-modal-close"
                        onClick={closeAddForm}
                        disabled={savingWorker}
                        aria-label="Close form"
                      >
                        <X size={21} />
                      </button>

                    </div>

                    <form
                      className="personel-add-form"
                      onSubmit={handleAddWorker}
                    >

                      <label>
                        Employee full name

                        <input
                          type="text"
                          placeholder="Enter employee full name"
                          value={newWorker.full_name}
                          onChange={(event) =>
                            updateNewWorker("full_name", event.target.value)
                          }
                          required
                          autoFocus
                        />
                      </label>

                      <label>
                        Employee code

                        <input
                          type="text"
                          placeholder="Enter employee code (optional)"
                          value={newWorker.worker_code}
                          onChange={(event) =>
                            updateNewWorker("worker_code", event.target.value)
                          }
                        />
                      </label>

                      <label>
                        Assigned group

                        <select
                          value={newWorker.group_id}
                          onChange={(event) =>
                            updateNewWorker("group_id", event.target.value)
                          }
                          required
                        >
                          <option value="">
                            Select an assigned group
                          </option>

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
                      </label>

                      <label>
                        Daily wage

                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="0.00"
                          value={newWorker.daily_wage}
                          onChange={(event) =>
                            updateNewWorker("daily_wage", event.target.value)
                          }
                          required
                        />
                      </label>

                      {error && (
                        <div className="personel-error">
                          <AlertCircle size={17} />
                          <span>{error}</span>
                        </div>
                      )}

                      <div className="personel-modal-actions">

                        <button
                          type="button"
                          className="personel-cancel-button"
                          onClick={closeAddForm}
                          disabled={savingWorker}
                        >
                          Cancel
                        </button>

                        <button
                          type="submit"
                          className="personel-save-button"
                          disabled={savingWorker}
                        >
                          {savingWorker ? (
                            <>
                              <RefreshCw
                                size={17}
                                className="personel-spinning"
                              />
                              Saving...
                            </>
                          ) : (
                            <>
                              <Save size={17} />
                              Save Employee
                            </>
                          )}
                        </button>

                      </div>

                    </form>

                  </section>

                </div>

              )}

            </>

          ) : (

            <>

              <div className="personel-detail-heading">

                <button
                  type="button"
                  className="personel-back-button"
                  onClick={closeWorker}
                >
                  <ArrowLeft size={18} />
                  Back to Personnel
                </button>

                <div className="personel-detail-title">

                  <div className="personel-worker-avatar large notranslate" translate="no">
                    {selectedWorker.full_name?.charAt(0)?.toUpperCase() || "?"}
                  </div>

                  <div>

                    <span className="personel-eyebrow">
                      EMPLOYEE ATTENDANCE
                    </span>

                    <h1>
                      <ProtectedName>
                        {selectedWorker.full_name}
                      </ProtectedName>
                    </h1>

                    <p>
                      {selectedWorker.worker_code ? (
                        <ProtectedName>
                          {selectedWorker.worker_code}
                        </ProtectedName>
                      ) : (
                        "No employee code"
                      )}

                      <span className="personel-detail-dot"> • </span>

                      {!groups.some(
                        (group) => group.id === selectedWorker.group_id
                      ) ? (
                        "Unassigned"
                      ) : (
                        <ProtectedName>
                          {getGroupName(selectedWorker.group_id)}
                        </ProtectedName>
                      )}
                    </p>

                  </div>

                </div>

              </div>

              <div className="personel-stat-grid attendance-stats">

                <div className="personel-stat-card">
                  <div className="personel-stat-icon green">
                    <CheckCircle2 size={22} />
                  </div>

                  <div>
                    <span>Present days</span>
                    <strong>{presentCount}</strong>
                  </div>
                </div>

                <div className="personel-stat-card">
                  <div className="personel-stat-icon red">
                    <XCircle size={22} />
                  </div>

                  <div>
                    <span>Absent days</span>
                    <strong>{absentCount}</strong>
                  </div>
                </div>

                <div className="personel-stat-card">
                  <div className="personel-stat-icon blue">
                    <CalendarDays size={22} />
                  </div>

                  <div>
                    <span>Days in month</span>
                    <strong>{daysInMonth}</strong>
                  </div>
                </div>

              </div>

              <section className="personel-attendance-panel">

                <div className="personel-calendar-heading">

                  <div>
                    <h2>Monthly attendance</h2>

                    <p>
                      Daily attendance record for this employee.
                    </p>
                  </div>

                  <div className="personel-month-controls">

                    <button
                      type="button"
                      aria-label="Previous month"
                      onClick={() => changeMonth(-1)}
                    >
                      <ChevronLeft size={20} />
                    </button>

                    <strong>{monthLabel}</strong>

                    <button
                      type="button"
                      aria-label="Next month"
                      onClick={() => changeMonth(1)}
                    >
                      <ChevronRight size={20} />
                    </button>

                  </div>

                </div>

                <div className="personel-attendance-legend">

                  <span>
                    <CheckCircle2 size={17} className="legend-present" />
                    Present
                  </span>

                  <span>
                    <XCircle size={17} className="legend-absent" />
                    Absent
                  </span>

                  <span>
                    <Clock3 size={17} className="legend-unmarked" />
                    Not recorded
                  </span>

                </div>

                {error && (
                  <div className="personel-error">
                    <span>{error}</span>

                    <button type="button" onClick={refreshPage}>
                      Try again
                    </button>
                  </div>
                )}

                {attendanceLoading ? (

                  <div className="personel-empty">
                    <RefreshCw
                      className="personel-spinning"
                      size={30}
                    />

                    <h3>Loading monthly attendance...</h3>
                  </div>

                ) : (

                  <>

                    <div className="personel-calendar">

                      <div className="personel-calendar-weekdays">
                        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(
                          (day) => (
                            <div key={day}>{day}</div>
                          )
                        )}
                      </div>

                      <div className="personel-calendar-days">

                        {calendarDays.map((day, index) => (

                          <div
                            key={day ? day.key : `empty-${index}`}
                            className={`personel-calendar-day ${
                              day?.isToday ? "today" : ""
                            } ${day?.status || "not-recorded"}`}
                          >

                            {day && (
                              <>
                                <span className="personel-calendar-date">
                                  {day.day}
                                </span>

                                {getDayStatus(day)}

                                <span className="personel-calendar-status-text">
                                  {day.status === "present"
                                    ? "Present"
                                    : day.status === "absent"
                                      ? "Absent"
                                      : "No record"}
                                </span>
                              </>
                            )}

                          </div>

                        ))}

                      </div>

                    </div>

                    <div className="personel-mobile-weeks">

                      {attendanceWeeks.map((week, weekIndex) => {

                        const validDays = week.filter(Boolean);

                        if (validDays.length === 0) return null;

                        return (

                          <div
                            className="personel-mobile-week"
                            key={weekIndex}
                          >

                            <h3>Week {weekIndex + 1}</h3>

                            <div className="personel-mobile-week-days">

                              {week.map((day, dayIndex) => (

                                <div
                                  key={
                                    day
                                      ? day.key
                                      : `mobile-empty-${dayIndex}`
                                  }
                                  className={`personel-mobile-day ${
                                    day?.status || "not-recorded"
                                  }`}
                                >

                                  {day && (
                                    <>
                                      <span>
                                        {new Date(
                                          monthYear,
                                          monthIndex,
                                          day.day
                                        ).toLocaleDateString("en-US", {
                                          weekday: "short",
                                        })}
                                      </span>

                                      <strong>{day.day}</strong>

                                      {getDayStatus(day)}
                                    </>
                                  )}

                                </div>

                              ))}

                            </div>

                          </div>

                        );

                      })}

                    </div>

                    <div className="personel-attendance-summary">

                      <div>
                        <strong>{presentCount}</strong>
                        <span>Present</span>
                      </div>

                      <div>
                        <strong>{absentCount}</strong>
                        <span>Absent</span>
                      </div>

                      <div>
                        <strong>
                          {Math.max(
                            0,
                            daysInMonth - presentCount - absentCount
                          )}
                        </strong>

                        <span>Not recorded</span>
                      </div>

                    </div>

                  </>

                )}

              </section>

            </>

          )}

        </main>

        <SupervisorFooter />

      </div>

    </div>
  );
}

export default Personel;
