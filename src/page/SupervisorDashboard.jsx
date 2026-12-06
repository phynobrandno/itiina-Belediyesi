
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import {
  Users,
  Layers3,
  UserCheck,
  ClipboardCheck,
  RefreshCw,
  MapPin,
  CalendarDays,
  ArrowRight,
  AlertCircle,
  Check,
  X,
  Clock,
  UserRound,
  Sparkles,
} from "lucide-react";

import { supabase } from "../lib/supabaseClient";

import SupervisorHeader from "../component/SupervisorHeader";
import SupervisorSidebar from "../component/SupervisorSidebar";
import SupervisorFooter from "../component/SupervisorFooter";

import "../component/SupervisorLayout.css";
import "./SupervisorDashboard.css";

// =====================================================
// DATE HELPERS
// =====================================================

const getTodayDate = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const formatToday = () =>
  new Date().toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

const formatShortDate = () =>
  new Date().toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const getWeekday = () =>
  new Date().toLocaleDateString("en-GB", {
    weekday: "long",
  });

// =====================================================
// EMPLOYEE SPOTLIGHT
// Displays employees one by one.
// =====================================================

function EmployeeSpotlight({ workers, getWorkerStatus }) {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    setActiveIndex(0);

    if (!workers || workers.length <= 1) return;

    const interval = setInterval(() => {
      setActiveIndex((previous) => (previous + 1) % workers.length);
    }, 3000);

    return () => clearInterval(interval);
  }, [workers]);

  if (!workers || workers.length === 0) {
    return (
      <div className="employee-spotlight employee-spotlight-empty">
        <div className="employee-spotlight-icon">
          <UserRound size={32} />
        </div>
        <h4>No employees yet</h4>
        <p>Employees added to this group will appear here.</p>
      </div>
    );
  }

  const worker = workers[activeIndex % workers.length];
  const status = getWorkerStatus(worker.id);

  return (
    <div className="employee-spotlight">
      <div className="employee-spotlight-top">
        <span className="employee-spotlight-label">
          <Sparkles size={14} />
          EMPLOYEE SPOTLIGHT
        </span>

        <span className="employee-spotlight-counter">
          {String((activeIndex % workers.length) + 1).padStart(2, "0")} /{" "}
          {String(workers.length).padStart(2, "0")}
        </span>
      </div>

      <div className="employee-spotlight-content" key={worker.id}>
        <div className="employee-spotlight-avatar notranslate" translate="no">
          {worker.full_name?.charAt(0).toUpperCase()}
        </div>

        <h3 className="notranslate" translate="no">
          {worker.full_name}
        </h3>

        {worker.worker_code && (
          <span className="employee-spotlight-code notranslate" translate="no">
            {worker.worker_code}
          </span>
        )}

        <span
          className={`employee-spotlight-status ${
            status === "present"
              ? "spotlight-present"
              : status === "absent"
                ? "spotlight-absent"
                : "spotlight-unmarked"
          }`}
        >
          <span className="employee-spotlight-status-dot" />
          {status === "present"
            ? "Present today"
            : status === "absent"
              ? "Absent today"
              : "Not marked yet"}
        </span>
      </div>

      <div className="employee-spotlight-progress">
        {workers.map((item, index) => (
          <span
            key={item.id}
            className={
              index === activeIndex % workers.length
                ? "employee-spotlight-progress-active"
                : ""
            }
          />
        ))}
      </div>

      <p className="employee-spotlight-caption">
        Group employees
      </p>
    </div>
  );
}

// =====================================================
// SUPERVISOR DASHBOARD
// =====================================================

export default function SupervisorDashboard() {
  // MOBILE SIDEBAR STATE
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleMenuToggle = () => {
    setSidebarOpen((previous) => !previous);
  };

  const handleSidebarClose = () => {
    setSidebarOpen(false);
  };

  // DASHBOARD STATE
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [supervisorName, setSupervisorName] = useState("Supervisor");

  const [groups, setGroups] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [attendance, setAttendance] = useState([]);

  // Each worker saves independently.
  const [savingWorkers, setSavingWorkers] = useState(() => new Set());

  // =====================================================
  // LOAD DASHBOARD DATA
  // =====================================================

  const loadDashboard = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);

    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        throw new Error("Please sign in to access your dashboard.");
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("id, full_name, role, active")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError) throw profileError;

      if (!profile || profile.role?.toLowerCase() !== "supervisor") {
        throw new Error("Your account is not registered as a supervisor.");
      }

      if (profile.active === false) {
        throw new Error(
          "Your supervisor account is inactive. Please contact the administrator."
        );
      }

      setSupervisorName(profile.full_name || "Supervisor");

      const { data: assignedGroups, error: groupsError } = await supabase
        .from("groups")
        .select("id, name, location_id, supervisor_id")
        .eq("supervisor_id", user.id)
        .order("name");

      if (groupsError) throw groupsError;

      const groupList = assignedGroups || [];

      setGroups(groupList);

      if (groupList.length === 0) {
        setWorkers([]);
        setAttendance([]);
        return;
      }

      const groupIds = groupList.map((group) => group.id);

      const { data: workerData, error: workersError } = await supabase
        .from("workers")
        .select("id, worker_code, full_name, group_id, daily_wage")
        .in("group_id", groupIds)
        .order("full_name");

      if (workersError) throw workersError;

      const workerList = workerData || [];

      setWorkers(workerList);

      if (workerList.length === 0) {
        setAttendance([]);
        return;
      }

      const workerIds = workerList.map((worker) => worker.id);

      const { data: attendanceData, error: attendanceError } =
        await supabase
          .from("attendance")
          .select("id, worker_id, work_date, status")
          .in("worker_id", workerIds)
          .eq("work_date", getTodayDate());

      if (attendanceError) throw attendanceError;

      setAttendance(attendanceData || []);
    } catch (err) {
      console.error("SUPERVISOR DASHBOARD ERROR:", err);

      setError(err.message || "Unable to load dashboard information.");

      setGroups([]);
      setWorkers([]);
      setAttendance([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard(true);
  }, [loadDashboard]);

  // =====================================================
  // REFRESH
  // =====================================================

  const handleRefresh = async () => {
    if (refreshing) return;

    setRefreshing(true);
    await loadDashboard(false);
  };

  // =====================================================
  // OPTIMIZED WORKER INDEX
  // =====================================================

  const workersByGroup = useMemo(() => {
    const grouped = {};

    workers.forEach((worker) => {
      if (!grouped[worker.group_id]) {
        grouped[worker.group_id] = [];
      }

      grouped[worker.group_id].push(worker);
    });

    return grouped;
  }, [workers]);

  const getGroupWorkers = useCallback(
    (groupId) => workersByGroup[groupId] || [],
    [workersByGroup]
  );

  // =====================================================
  // OPTIMIZED ATTENDANCE INDEX
  // =====================================================

  const attendanceByWorker = useMemo(() => {
    const indexed = {};

    attendance.forEach((record) => {
      indexed[record.worker_id] = record.status?.toLowerCase() || "";
    });

    return indexed;
  }, [attendance]);

  const getWorkerStatus = useCallback(
    (workerId) => attendanceByWorker[workerId] || "",
    [attendanceByWorker]
  );

  // =====================================================
  // MARK ATTENDANCE
  // Blank -> Present -> Absent -> Blank
  // Each worker saves independently.
  // =====================================================

  const handleMarkAttendance = async (worker) => {
    if (savingWorkers.has(worker.id)) return;

    const currentStatus = getWorkerStatus(worker.id);

    let nextStatus = "";

    if (currentStatus === "") {
      nextStatus = "present";
    } else if (currentStatus === "present") {
      nextStatus = "absent";
    } else {
      nextStatus = "";
    }

    setSavingWorkers((current) => {
      const updated = new Set(current);
      updated.add(worker.id);
      return updated;
    });

    setError("");

    try {
      if (nextStatus === "") {
        const { error: deleteError } = await supabase
          .from("attendance")
          .delete()
          .eq("worker_id", worker.id)
          .eq("work_date", getTodayDate());

        if (deleteError) throw deleteError;

        setAttendance((current) =>
          current.filter((item) => item.worker_id !== worker.id)
        );
      } else {
        const { data, error: saveError } = await supabase
          .from("attendance")
          .upsert(
            {
              worker_id: worker.id,
              work_date: getTodayDate(),
              status: nextStatus,
            },
            {
              onConflict: "worker_id,work_date",
            }
          )
          .select("id, worker_id, work_date, status")
          .single();

        if (saveError) throw saveError;

        setAttendance((current) => [
          ...current.filter((item) => item.worker_id !== worker.id),
          data,
        ]);
      }
    } catch (err) {
      console.error("ATTENDANCE SAVE ERROR:", err);

      setError(
        `Could not save attendance for ${worker.full_name}: ${
          err.message || "Please try again."
        }`
      );
    } finally {
      setSavingWorkers((current) => {
        const updated = new Set(current);
        updated.delete(worker.id);
        return updated;
      });
    }
  };

  // =====================================================
  // DASHBOARD STATISTICS
  // =====================================================

  const totalGroups = groups.length;
  const totalWorkers = workers.length;

  const presentWorkers = attendance.filter(
    (record) => record.status?.toLowerCase() === "present"
  ).length;

  const recordedWorkers = attendance.length;

  const unrecordedWorkers = Math.max(
    0,
    totalWorkers - recordedWorkers
  );

  const attendancePercentage =
    totalWorkers > 0
      ? Math.round((presentWorkers / totalWorkers) * 100)
      : 0;

  // =====================================================
  // GROUP ATTENDANCE COUNTS
  // =====================================================

  const presentCountsByGroup = useMemo(() => {
    const counts = {};

    attendance.forEach((record) => {
      if (record.status?.toLowerCase() !== "present") return;

      const worker = workers.find(
        (item) => item.id === record.worker_id
      );

      if (!worker) return;

      counts[worker.group_id] = (counts[worker.group_id] || 0) + 1;
    });

    return counts;
  }, [attendance, workers]);

  const getGroupPresentCount = useCallback(
    (groupId) => presentCountsByGroup[groupId] || 0,
    [presentCountsByGroup]
  );

  // =====================================================
  // LOGOUT
  // =====================================================

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.href = "/supervisor/Login";
  };

  // =====================================================
  // SHARED LAYOUT PROPS
  // =====================================================

  const sidebarProps = {
    open: sidebarOpen,
    onClose: handleSidebarClose,
  };

  const headerProps = {
    onMenuToggle: handleMenuToggle,
    sidebarOpen,
  };

  // =====================================================
  // LOADING SCREEN
  // =====================================================

  if (loading) {
    return (
      <div className="supervisor-layout">
        <SupervisorSidebar {...sidebarProps} />

        <div className="supervisor-main">
          <SupervisorHeader {...headerProps} />

          <main className="supervisor-dashboard-page">
            <div className="supervisor-dashboard-loading">
              <RefreshCw
                size={30}
                className="supervisor-dashboard-spin"
              />
              <p>Loading your dashboard...</p>
            </div>
          </main>

          <SupervisorFooter />
        </div>
      </div>
    );
  }

  // =====================================================
  // DASHBOARD UI
  // =====================================================

  return (
    <div className="supervisor-layout">
      <SupervisorSidebar {...sidebarProps} />

      <div className="supervisor-main">
        <SupervisorHeader
          {...headerProps}
          onSignOut={handleLogout}
        />

        <main className="supervisor-dashboard-page">
          {/* PAGE HEADER */}

          <section className="supervisor-dashboard-heading">
            <div>
              <span className="supervisor-dashboard-eyebrow">
                SUPERVISOR PORTAL
              </span>

              <h1>
                Welcome back,{" "}
                <span className="notranslate" translate="no">
                  {supervisorName}
                </span>
              </h1>

              <p>
                Here's an overview of your assigned groups and workforce.
              </p>

              <div className="supervisor-dashboard-date">
                <CalendarDays size={16} />
                <span>{formatToday()}</span>
              </div>
            </div>

            <button
              type="button"
              className="supervisor-dashboard-refresh"
              onClick={handleRefresh}
              disabled={refreshing}
            >
              <RefreshCw
                size={17}
                className={
                  refreshing ? "supervisor-dashboard-spin" : ""
                }
              />
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>
          </section>

          {/* ERROR MESSAGE */}

          {error && (
            <div className="supervisor-dashboard-error">
              <AlertCircle size={20} />
              <span>{error}</span>

              <button type="button" onClick={handleRefresh}>
                Try again
              </button>
            </div>
          )}

          {/* STATISTICS */}

          <section className="supervisor-dashboard-stats">
            <div className="supervisor-dashboard-stat-card">
              <div className="supervisor-dashboard-stat-top">
                <div className="supervisor-dashboard-stat-icon green">
                  <Layers3 size={22} />
                </div>
                <span className="supervisor-dashboard-stat-label">
                  Assigned Groups
                </span>
              </div>
              <div className="supervisor-dashboard-stat-number">
                {totalGroups}
              </div>
              <p>Groups assigned to you</p>
            </div>

            <div className="supervisor-dashboard-stat-card">
              <div className="supervisor-dashboard-stat-top">
                <div className="supervisor-dashboard-stat-icon blue">
                  <Users size={22} />
                </div>
                <span className="supervisor-dashboard-stat-label">
                  Total Workers
                </span>
              </div>
              <div className="supervisor-dashboard-stat-number">
                {totalWorkers}
              </div>
              <p>Workers in your groups</p>
            </div>

            <div className="supervisor-dashboard-stat-card">
              <div className="supervisor-dashboard-stat-top">
                <div className="supervisor-dashboard-stat-icon gold">
                  <UserCheck size={22} />
                </div>
                <span className="supervisor-dashboard-stat-label">
                  Present Today
                </span>
              </div>
              <div className="supervisor-dashboard-stat-number">
                {presentWorkers}
              </div>
              <p>Workers marked present today</p>
            </div>

            <div className="supervisor-dashboard-stat-card">
              <div className="supervisor-dashboard-stat-top">
                <div className="supervisor-dashboard-stat-icon orange">
                  <ClipboardCheck size={22} />
                </div>
                <span className="supervisor-dashboard-stat-label">
                  Not Recorded
                </span>
              </div>
              <div className="supervisor-dashboard-stat-number">
                {unrecordedWorkers}
              </div>
              <p>Workers without today's record</p>
            </div>
          </section>

          {/* ATTENDANCE OVERVIEW */}

          <section className="supervisor-dashboard-attendance">
            <div className="supervisor-dashboard-section-heading">
              <div>
                <h2>Today's Attendance</h2>
                <p>
                  Attendance overview for your assigned workers.
                </p>
              </div>

              <span className="supervisor-dashboard-today-badge">
                {getTodayDate()}
              </span>
            </div>

            <div className="supervisor-dashboard-attendance-content">
              <div
                className="supervisor-dashboard-progress-circle"
                style={{
                  "--attendance-progress": `${attendancePercentage}%`,
                }}
              >
                <div className="supervisor-dashboard-progress-inner">
                  <strong>{attendancePercentage}%</strong>
                  <span>Present</span>
                </div>
              </div>

              <div className="supervisor-dashboard-attendance-details">
                <div className="supervisor-dashboard-attendance-row">
                  <span>
                    <span className="attendance-dot present-dot"></span>
                    Present
                  </span>
                  <strong>{presentWorkers}</strong>
                </div>

                <div className="supervisor-dashboard-attendance-row">
                  <span>
                    <span className="attendance-dot recorded-dot"></span>
                    Attendance recorded
                  </span>
                  <strong>{recordedWorkers}</strong>
                </div>

                <div className="supervisor-dashboard-attendance-row">
                  <span>
                    <span className="attendance-dot pending-dot"></span>
                    Not recorded
                  </span>
                  <strong>{unrecordedWorkers}</strong>
                </div>

                <div className="supervisor-dashboard-attendance-total">
                  <span>Total workers</span>
                  <strong>{totalWorkers}</strong>
                </div>
              </div>
            </div>
          </section>

          {/* ASSIGNED GROUPS */}

          <section className="supervisor-dashboard-groups">
            <div className="supervisor-dashboard-section-heading">
              <div>
                <h2>My Assigned Groups</h2>
                <p>
                  Mark your workers' attendance directly from each group.
                </p>
              </div>

              <span className="supervisor-dashboard-group-count">
                {totalGroups} {totalGroups === 1 ? "Group" : "Groups"}
              </span>
            </div>

            {groups.length === 0 ? (
              <div className="supervisor-dashboard-empty">
                <div className="supervisor-dashboard-empty-icon">
                  <Layers3 size={30} />
                </div>

                <h3>No groups assigned yet</h3>

                <p>
                  You don't currently have any groups assigned to you.
                  Please contact your administrator.
                </p>
              </div>
            ) : (
              <div className="supervisor-dashboard-group-grid">
                {groups.map((group) => {
                  const groupWorkers = getGroupWorkers(group.id);
                  const groupPresent = getGroupPresentCount(group.id);

                  const groupAttendancePercentage =
                    groupWorkers.length > 0
                      ? Math.min(
                          100,
                          (groupPresent / groupWorkers.length) * 100
                        )
                      : 0;

                  return (
                    <article
                      className="supervisor-dashboard-group-card"
                      key={group.id}
                    >
                      {/* LEFT SIDE: GROUP INFORMATION */}

                      <div className="supervisor-dashboard-group-details">
                        <div className="supervisor-dashboard-group-card-top">
                          <div className="supervisor-dashboard-group-icon">
                            <Users size={22} />
                          </div>

                          <span className="supervisor-dashboard-group-status">
                            Assigned
                          </span>
                        </div>

                        <h3>{group.name}</h3>

                        <div className="supervisor-dashboard-group-location">
                          <MapPin size={15} />
                          <span>Assigned group</span>
                        </div>

                        <div className="supervisor-dashboard-group-stats">
                          <div>
                            <span>Workers</span>
                            <strong>{groupWorkers.length}</strong>
                          </div>

                          <div>
                            <span>Present today</span>
                            <strong>{groupPresent}</strong>
                          </div>
                        </div>

                        <div className="supervisor-dashboard-group-progress">
                          <div
                            className="supervisor-dashboard-group-progress-fill"
                            style={{
                              width: `${groupAttendancePercentage}%`,
                            }}
                          />
                        </div>

                        <div className="supervisor-dashboard-group-footer">
                          <span>
                            {groupWorkers.length > 0
                              ? `${Math.round(
                                  groupAttendancePercentage
                                )}% present`
                              : "No workers assigned"}
                          </span>
                        </div>

                        <Link
                          to={`/supervisor/personel?groupId=${encodeURIComponent(
                            group.id
                          )}`}
                          className="supervisor-dashboard-view-group"
                        >
                          View group workers
                          <ArrowRight size={17} />
                        </Link>

                        {/* EMPLOYEE SPOTLIGHT IN THE LEFT EMPTY AREA */}

                        <EmployeeSpotlight
                          workers={groupWorkers}
                          getWorkerStatus={getWorkerStatus}
                        />
                      </div>

                      {/* RIGHT SIDE: QUICK ATTENDANCE */}

                      <div className="supervisor-quick-attendance">
                        <div className="supervisor-quick-attendance-title">
                          <h4>QUICK ATTENDANCE</h4>
                          <span>Today</span>
                        </div>

                        <div className="supervisor-quick-attendance-columns">
                          <strong>NAME</strong>

                          <div className="supervisor-quick-day-heading">
                            <span>{getWeekday()}</span>
                            <strong>{formatShortDate()}</strong>
                          </div>
                        </div>

                        <div className="supervisor-quick-attendance-list">
                          {groupWorkers.length === 0 ? (
                            <div className="supervisor-quick-attendance-empty">
                              No workers in this group.
                            </div>
                          ) : (
                            groupWorkers.map((worker) => {
                              const status = getWorkerStatus(worker.id);
                              const isSaving = savingWorkers.has(worker.id);

                              return (
                                <div
                                  className="supervisor-quick-attendance-row"
                                  key={worker.id}
                                >
                                  <div className="supervisor-quick-worker-name">
                                    <span
                                      className="supervisor-quick-worker-avatar notranslate"
                                      translate="no"
                                    >
                                      {worker.full_name
                                        ?.charAt(0)
                                        .toUpperCase()}
                                    </span>

                                    <strong
                                      className="notranslate"
                                      translate="no"
                                    >
                                      {worker.full_name}
                                    </strong>
                                  </div>

                                  <button
                                    type="button"
                                    className={`supervisor-quick-circle ${
                                      status === "present"
                                        ? "is-present"
                                        : status === "absent"
                                          ? "is-absent"
                                          : "is-unmarked"
                                    }`}
                                    onClick={() =>
                                      handleMarkAttendance(worker)
                                    }
                                    disabled={isSaving}
                                    title={
                                      status === "present"
                                        ? "Present — click to mark absent"
                                        : status === "absent"
                                          ? "Absent — click to clear"
                                          : "Click to mark present"
                                    }
                                    aria-label={`Mark ${worker.full_name} attendance`}
                                  >
                                    {isSaving ? (
                                      <span className="supervisor-quick-saving">
                                        ...
                                      </span>
                                    ) : status === "present" ? (
                                      <Check size={17} strokeWidth={3} />
                                    ) : status === "absent" ? (
                                      <X size={17} strokeWidth={3} />
                                    ) : (
                                      <Clock size={15} />
                                    )}
                                  </button>
                                </div>
                              );
                            })
                          )}
                        </div>

                        <div className="supervisor-quick-attendance-legend">
                          <span>
                            <b className="quick-legend-present">✓</b>
                            Present
                          </span>

                          <span>
                            <b className="quick-legend-absent">✕</b>
                            Absent
                          </span>

                          <span>
                            <b className="quick-legend-empty">○</b>
                            Unmarked
                          </span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* FOOTNOTE */}

          <div className="supervisor-dashboard-note">
            <AlertCircle size={17} />

            <p>
              Dashboard information is based on the groups assigned to
              your account and today's attendance records.
            </p>
          </div>
        </main>

        <SupervisorFooter />
      </div>
    </div>
  );
}
