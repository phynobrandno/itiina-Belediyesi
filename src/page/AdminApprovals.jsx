
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  RefreshCw,
  Search,
  CalendarDays,
  Users,
  ClipboardCheck,
  CheckCircle2,
  XCircle,
  AlertCircle,
  UserRound,
  ChevronLeft,
  ChevronRight,
  Eye,
  ArrowLeft,
  X,
  PenLine,
  ShieldCheck,
  Clock,
} from "lucide-react";

import { supabase } from "../lib/supabaseClient";
import "./AdminApprovals.css";

/* =====================================================
   PROTECT NAMES, EMAILS AND IDENTIFIERS FROM TRANSLATION
===================================================== */

const ProtectedText = ({ children, className = "" }) => (
  <span
    className={`notranslate ${className}`.trim()}
    translate="no"
  >
    {children}
  </span>
);

/* =====================================================
   DATE HELPERS
===================================================== */

const formatMonth = (value) => {
  if (!value) return "Month not specified";

  const [year, month] = value.split("-").map(Number);

  if (!year || !month) return value;

  return new Date(year, month - 1, 1).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
  });
};

const formatDate = (value) => {
  if (!value) return "Not available";

  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const formatTimestamp = (value) => {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Not available";

  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getStatus = (value) =>
  String(value || "").toLowerCase().trim();

const getMonthKey = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");

  return `${year}-${month}`;
};

const changeMonth = (month, amount) => {
  const [year, monthNumber] = month.split("-").map(Number);
  const date = new Date(year, monthNumber - 1 + amount, 1);

  return getMonthKey(date);
};

const getDaysInMonth = (month) => {
  const [year, monthNumber] = month.split("-").map(Number);

  return new Date(year, monthNumber, 0).getDate();
};

const getFirstDayOffset = (month) => {
  const [year, monthNumber] = month.split("-").map(Number);

  return new Date(year, monthNumber - 1, 1).getDay();
};

const makeDateKey = (month, day) =>
  `${month}-${String(day).padStart(2, "0")}`;

/* =====================================================
   ADMIN APPROVALS
===================================================== */

export default function AdminApprovals() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState("");
  const [selectedGroup, setSelectedGroup] = useState(null);

  const [selectedMonth, setSelectedMonth] = useState(() =>
    getMonthKey(new Date())
  );

  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [employeeSignature, setEmployeeSignature] = useState(null);
  const [signatureLoading, setSignatureLoading] = useState(false);
  const [signatureError, setSignatureError] = useState("");

  const [feedback, setFeedback] = useState({
    type: "",
    text: "",
  });

  const showFeedback = (type, text) => {
    setFeedback({ type, text });

    window.setTimeout(() => {
      setFeedback({ type: "", text: "" });
    }, 4500);
  };

  /* =====================================================
     FETCH ATTENDANCE, EMPLOYEES, GROUPS AND SUPERVISORS
  ===================================================== */

  const fetchAttendance = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const [
        attendanceResult,
        workersResult,
        groupsResult,
      ] = await Promise.all([
        supabase
          .from("attendance")
          .select("id, worker_id, work_date, status")
          .order("work_date", { ascending: false }),

        supabase
          .from("workers")
          .select("id, worker_code, full_name, group_id"),

        supabase
          .from("groups")
          .select("id, name, supervisor_id"),
      ]);

      if (attendanceResult.error) throw attendanceResult.error;
      if (workersResult.error) throw workersResult.error;
      if (groupsResult.error) throw groupsResult.error;

      const attendance = attendanceResult.data || [];
      const workers = workersResult.data || [];
      const groups = groupsResult.data || [];

      const supervisorIds = [
        ...new Set(
          groups
            .map((group) => group.supervisor_id)
            .filter(Boolean)
        ),
      ];

      let supervisors = [];

      if (supervisorIds.length > 0) {
        const { data, error } = await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", supervisorIds);

        if (error) throw error;

        supervisors = data || [];
      }

      const supervisorMap = new Map(
        supervisors.map((person) => [
          person.id,
          person.full_name,
        ])
      );

      const attendanceByWorker = new Map();

      attendance.forEach((item) => {
        if (!item.worker_id || !item.work_date) return;

        if (!attendanceByWorker.has(item.worker_id)) {
          attendanceByWorker.set(item.worker_id, []);
        }

        attendanceByWorker.get(item.worker_id).push(item);
      });

      const formattedGroups = groups.map((group) => {
        const groupWorkers = workers.filter(
          (worker) => worker.group_id === group.id
        );

        const workerIds = new Set(
          groupWorkers.map((worker) => worker.id)
        );

        const groupAttendance = attendance.filter(
          (item) => workerIds.has(item.worker_id)
        );

        return {
          id: group.id,
          name: group.name || "Unnamed group",
          supervisorName:
            supervisorMap.get(group.supervisor_id) || "Not assigned",
          workers: groupWorkers,
          attendance: groupAttendance,
          attendanceByWorker,
        };
      });

      setRecords(formattedGroups);
    } catch (error) {
      console.error("Error loading attendance records:", error);

      showFeedback(
        "error",
        error.message || "Unable to load attendance records."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAttendance();
  }, [fetchAttendance]);

  /* =====================================================
     AVAILABLE MONTHS
  ===================================================== */

  const availableMonths = useMemo(() => {
    const months = new Set();

    records.forEach((group) => {
      group.attendance.forEach((item) => {
        if (item.work_date) {
          months.add(String(item.work_date).slice(0, 7));
        }
      });
    });

    return [...months].sort((a, b) => b.localeCompare(a));
  }, [records]);

  /* =====================================================
     FILTER GROUPS
  ===================================================== */

  const filteredGroups = useMemo(() => {
    const value = search.trim().toLowerCase();

    if (!value) return records;

    return records.filter((group) => {
      return (
        group.name.toLowerCase().includes(value) ||
        group.supervisorName.toLowerCase().includes(value)
      );
    });
  }, [records, search]);

  /* =====================================================
     SELECTED GROUP ATTENDANCE FOR MONTH
  ===================================================== */

  const selectedGroupAttendance = useMemo(() => {
    if (!selectedGroup) return [];

    return selectedGroup.attendance.filter(
      (item) =>
        String(item.work_date || "").slice(0, 7) === selectedMonth
    );
  }, [selectedGroup, selectedMonth]);

  const selectedGroupWorkers = selectedGroup?.workers || [];

  const groupMonthlyStats = useMemo(() => {
    const present = selectedGroupAttendance.filter(
      (item) => getStatus(item.status) === "present"
    ).length;

    const absent = selectedGroupAttendance.filter(
      (item) => getStatus(item.status) === "absent"
    ).length;

    return {
      workers: selectedGroupWorkers.length,
      present,
      absent,
      records: selectedGroupAttendance.length,
    };
  }, [selectedGroupAttendance, selectedGroupWorkers]);

  /* =====================================================
     DAILY CALENDAR TOTALS
  ===================================================== */

  const dailyTotals = useMemo(() => {
    const totals = {};

    selectedGroupAttendance.forEach((item) => {
      const day = Number(String(item.work_date).slice(8, 10));

      if (!totals[day]) {
        totals[day] = {
          present: 0,
          absent: 0,
          total: 0,
        };
      }

      totals[day].total += 1;

      if (getStatus(item.status) === "present") {
        totals[day].present += 1;
      } else if (getStatus(item.status) === "absent") {
        totals[day].absent += 1;
      }
    });

    return totals;
  }, [selectedGroupAttendance]);

  /* =====================================================
     EMPLOYEE MONTHLY TOTALS
  ===================================================== */

  const getEmployeeMonthRecords = useCallback(
    (workerId) => {
      if (!selectedGroup) return [];

      return selectedGroup.attendance.filter(
        (item) =>
          item.worker_id === workerId &&
          String(item.work_date || "").slice(0, 7) === selectedMonth
      );
    },
    [selectedGroup, selectedMonth]
  );

  const getEmployeeTotals = useCallback(
    (workerId) => {
      const employeeRecords = getEmployeeMonthRecords(workerId);

      return {
        present: employeeRecords.filter(
          (item) => getStatus(item.status) === "present"
        ).length,

        absent: employeeRecords.filter(
          (item) => getStatus(item.status) === "absent"
        ).length,

        records: employeeRecords.length,
      };
    },
    [getEmployeeMonthRecords]
  );

  /* =====================================================
     LOAD EMPLOYEE SIGNATURE
  ===================================================== */

  const openEmployeeDetails = async (worker) => {
    setSelectedEmployee(worker);
    setEmployeeSignature(null);
    setSignatureError("");
    setSignatureLoading(true);

    try {
      const { data, error } = await supabase
        .from("monthly_attendance_signatures")
        .select(
          "id, worker_id, group_id, month_key, status, signature_data, authorized_by, authorized_at, signed_at, created_at"
        )
        .eq("worker_id", worker.id)
        .eq("group_id", selectedGroup.id)
        .eq("month_key", selectedMonth)
        .maybeSingle();

      if (error) throw error;

      setEmployeeSignature(data || null);
    } catch (error) {
      console.error("Error loading employee signature:", error);

      setSignatureError(
        error.message || "Could not load the employee signature."
      );
    } finally {
      setSignatureLoading(false);
    }
  };

  const closeEmployeeDetails = () => {
    setSelectedEmployee(null);
    setEmployeeSignature(null);
    setSignatureError("");
  };

  /* =====================================================
     SUMMARY COUNTS
  ===================================================== */

  const counts = useMemo(() => {
    let totalWorkers = 0;
    let totalPresent = 0;
    let totalAbsent = 0;
    let totalRecords = 0;

    records.forEach((group) => {
      totalWorkers += group.workers.length;

      group.attendance.forEach((item) => {
        if (String(item.work_date || "").slice(0, 7) !== selectedMonth) {
          return;
        }

        totalRecords += 1;

        if (getStatus(item.status) === "present") {
          totalPresent += 1;
        } else if (getStatus(item.status) === "absent") {
          totalAbsent += 1;
        }
      });
    });

    return {
      groups: records.length,
      workers: totalWorkers,
      present: totalPresent,
      absent: totalAbsent,
      records: totalRecords,
    };
  }, [records, selectedMonth]);

  /* =====================================================
     LOADING
  ===================================================== */

  if (loading) {
    return (
      <div className="admin-approvals-page">
        <div className="approvals-loading">
          <RefreshCw size={28} className="approvals-spin" />
          <p>Loading attendance records...</p>
        </div>
      </div>
    );
  }

  /* =====================================================
     CALENDAR VALUES
  ===================================================== */

  const daysInMonth = getDaysInMonth(selectedMonth);
  const firstDayOffset = getFirstDayOffset(selectedMonth);

  const calendarCells = [
    ...Array(firstDayOffset).fill(null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];

  /* =====================================================
     PAGE
  ===================================================== */

  return (
    <div className="admin-approvals-page">

      {/* HEADER */}

      <div className="approvals-header">
        <div>
          <span className="approvals-eyebrow">
            ITINA BELEDIYESI / ADMINISTRATION
          </span>

          <h1>Attendance Records</h1>

          <p>
            Select a group to view its monthly attendance calendar and
            individual employee records and signatures.
          </p>
        </div>

        <button
          type="button"
          className="approvals-refresh-button"
          onClick={() => fetchAttendance(true)}
          disabled={refreshing}
        >
          <RefreshCw
            size={16}
            className={refreshing ? "approvals-spin" : ""}
          />
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {/* FEEDBACK */}

      {feedback.text && (
        <div
          className={`approvals-feedback ${
            feedback.type === "success" ? "success" : "error"
          }`}
        >
          <AlertCircle size={18} />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* SUMMARY */}

      <div className="approvals-summary-grid">
        <div className="approvals-summary-card">
          <div className="approvals-summary-icon total">
            <Users size={21} />
          </div>
          <div>
            <span>Groups</span>
            <strong>{counts.groups}</strong>
          </div>
        </div>

        <div className="approvals-summary-card">
          <div className="approvals-summary-icon pending">
            <UserRound size={21} />
          </div>
          <div>
            <span>Employees</span>
            <strong>{counts.workers}</strong>
          </div>
        </div>

        <div className="approvals-summary-card">
          <div className="approvals-summary-icon approved">
            <CheckCircle2 size={21} />
          </div>
          <div>
            <span>Present this month</span>
            <strong>{counts.present}</strong>
          </div>
        </div>

        <div className="approvals-summary-card">
          <div className="approvals-summary-icon rejected">
            <XCircle size={21} />
          </div>
          <div>
            <span>Absent this month</span>
            <strong>{counts.absent}</strong>
          </div>
        </div>
      </div>

      <section className="approvals-panel">

        {/* =====================================================
            GROUP LIST
        ===================================================== */}

        {!selectedGroup && (
          <>
            <div className="approvals-panel-header">
              <div>
                <h2>Attendance by Group</h2>
                <p>
                  Click any group card to open its monthly attendance
                  calendar and employee details.
                </p>
              </div>

              <span className="approvals-record-count">
                {filteredGroups.length} groups
              </span>
            </div>

            <div className="approvals-toolbar">
              <div className="approvals-search">
                <Search size={18} />
                <input
                  type="search"
                  placeholder="Search group or supervisor..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
            </div>

            <div className="approvals-group-grid">
              {filteredGroups.map((group) => {
                const monthRecords = group.attendance.filter(
                  (item) =>
                    String(item.work_date || "").slice(0, 7) ===
                    selectedMonth
                );

                const present = monthRecords.filter(
                  (item) => getStatus(item.status) === "present"
                ).length;

                const absent = monthRecords.filter(
                  (item) => getStatus(item.status) === "absent"
                ).length;

                return (
                  <button
                    type="button"
                    className="approvals-group-card"
                    key={group.id}
                    onClick={() => setSelectedGroup(group)}
                  >
                    <div className="approvals-group-card-top">
                      <div className="approvals-group-card-icon">
                        <Users size={22} />
                      </div>

                      <span className="approvals-group-open">
                        View attendance <ChevronRight size={15} />
                      </span>
                    </div>

                    <h3>
                      <ProtectedText>{group.name}</ProtectedText>
                    </h3>

                    <div className="approvals-group-supervisor">
                      <UserRound size={14} />
                      <span>
                        {group.supervisorName === "Not assigned" ? (
                          group.supervisorName
                        ) : (
                          <ProtectedText>
                            {group.supervisorName}
                          </ProtectedText>
                        )}
                      </span>
                    </div>

                    <div className="approvals-group-card-stats">
                      <div>
                        <span>Employees</span>
                        <strong>{group.workers.length}</strong>
                      </div>

                      <div>
                        <span>Present</span>
                        <strong className="present-text">{present}</strong>
                      </div>

                      <div>
                        <span>Absent</span>
                        <strong className="absent-text">{absent}</strong>
                      </div>
                    </div>

                    <div className="approvals-group-card-footer">
                      <span>
                        <CalendarDays size={14} />
                        {formatMonth(selectedMonth)}
                      </span>

                      <span className="approvals-group-view">
                        Open group <ChevronRight size={14} />
                      </span>
                    </div>
                  </button>
                );
              })}

              {filteredGroups.length === 0 && (
                <div className="approvals-empty approvals-groups-empty">
                  <div className="approvals-empty-icon">
                    <ClipboardCheck size={27} />
                  </div>
                  <h3>No groups found</h3>
                  <p>
                    No groups match your search, or no groups have been
                    created yet.
                  </p>
                </div>
              )}
            </div>
          </>
        )}

        {/* =====================================================
            SELECTED GROUP
        ===================================================== */}

        {selectedGroup && (
          <>
            <div className="approvals-detail-heading">
              <button
                type="button"
                className="approvals-back-button"
                onClick={() => setSelectedGroup(null)}
              >
                <ArrowLeft size={16} />
                Back to groups
              </button>

              <div className="approvals-selected-group-title">
                <div className="approvals-group-card-icon">
                  <Users size={23} />
                </div>

                <div>
                  <h2>
                    <ProtectedText>{selectedGroup.name}</ProtectedText>
                  </h2>
                  <p>
                    <UserRound size={14} />
                    Supervisor:{" "}
                    {selectedGroup.supervisorName === "Not assigned" ? (
                      selectedGroup.supervisorName
                    ) : (
                      <ProtectedText>
                        {selectedGroup.supervisorName}
                      </ProtectedText>
                    )}
                  </p>
                </div>
              </div>
            </div>

            {/* MONTH SELECTOR */}

            <div className="approvals-calendar-toolbar">
              <div>
                <h3>
                  <CalendarDays size={19} />
                  Monthly Attendance Calendar
                </h3>
                <p>
                  Daily attendance totals for{" "}
                  <ProtectedText>{selectedGroup.name}</ProtectedText>.
                </p>
              </div>

              <div className="approvals-month-control">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() =>
                    setSelectedMonth((month) => changeMonth(month, -1))
                  }
                >
                  <ChevronLeft size={17} />
                </button>

                <strong>{formatMonth(selectedMonth)}</strong>

                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() =>
                    setSelectedMonth((month) => changeMonth(month, 1))
                  }
                >
                  <ChevronRight size={17} />
                </button>
              </div>
            </div>

            {/* GROUP MONTHLY STATS */}

            <div className="approvals-group-stat-strip">
              <div>
                <span>Total employees</span>
                <strong>{groupMonthlyStats.workers}</strong>
              </div>

              <div>
                <span>Present entries</span>
                <strong className="present-text">
                  {groupMonthlyStats.present}
                </strong>
              </div>

              <div>
                <span>Absent entries</span>
                <strong className="absent-text">
                  {groupMonthlyStats.absent}
                </strong>
              </div>

              <div>
                <span>Total records</span>
                <strong>{groupMonthlyStats.records}</strong>
              </div>
            </div>

            {/* CALENDAR */}

            <div className="approvals-calendar-card">
              <div className="attendance-calendar">
                <div className="attendance-calendar-weekdays">
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                    (day) => (
                      <div key={day}>{day}</div>
                    )
                  )}
                </div>

                <div className="attendance-calendar-grid">
                  {calendarCells.map((day, index) => {
                    if (!day) {
                      return (
                        <div
                          key={`empty-${index}`}
                          className="calendar-empty-day"
                        />
                      );
                    }

                    const totals = dailyTotals[day];

                    let dayClass = "";

                    if (totals?.total) {
                      if (totals.present && totals.absent) {
                        dayClass = "calendar-day-recorded";
                      } else if (totals.present) {
                        dayClass = "calendar-day-present";
                      } else if (totals.absent) {
                        dayClass = "calendar-day-absent";
                      }
                    }

                    return (
                      <div
                        key={day}
                        className={`attendance-calendar-day ${dayClass}`}
                        title={`${formatDate(makeDateKey(selectedMonth, day))}: ${
                          totals?.present || 0
                        } present, ${totals?.absent || 0} absent`}
                      >
                        <strong>{day}</strong>

                        {totals ? (
                          <div className="calendar-day-counts">
                            <span className="calendar-present-count">
                              P: {totals.present}
                            </span>
                            <span className="calendar-absent-count">
                              A: {totals.absent}
                            </span>
                          </div>
                        ) : (
                          <span className="calendar-no-record">—</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="approvals-calendar-legend">
                <span>
                  <i className="legend-present" />
                  Present recorded
                </span>
                <span>
                  <i className="legend-absent" />
                  Absent recorded
                </span>
                <span>
                  <i className="legend-no-record" />
                  No record
                </span>
              </div>
            </div>

            {/* EMPLOYEE DETAILS BUTTONS */}

            <div className="approvals-employees-section">
              <div className="approvals-employees-heading">
                <div>
                  <h3>
                    <Users size={18} />
                    Employees in this group
                  </h3>
                  <p>
                    Click View details to see an employee's daily attendance
                    and saved signature.
                  </p>
                </div>

                <span>{selectedGroupWorkers.length} employees</span>
              </div>

              <div className="approvals-employee-list">
                {selectedGroupWorkers.map((worker) => {
                  const totals = getEmployeeTotals(worker.id);

                  return (
                    <div
                      className="approvals-employee-row"
                      key={worker.id}
                    >
                      <div className="approvals-employee-avatar">
                        <UserRound size={19} />
                      </div>

                      <div className="approvals-employee-name">
                        <strong>
                          <ProtectedText>{worker.full_name}</ProtectedText>
                        </strong>

                        <span>
                          Employee code:{" "}
                          <ProtectedText>
                            {worker.worker_code || "Not assigned"}
                          </ProtectedText>
                        </span>
                      </div>

                      <div className="approvals-employee-counts">
                        <span className="present-text">
                          <CheckCircle2 size={14} />
                          {totals.present} present
                        </span>

                        <span className="absent-text">
                          <XCircle size={14} />
                          {totals.absent} absent
                        </span>
                      </div>

                      <button
                        type="button"
                        className="approvals-employee-view"
                        onClick={() => openEmployeeDetails(worker)}
                      >
                        <Eye size={15} />
                        View details
                      </button>
                    </div>
                  );
                })}

                {selectedGroupWorkers.length === 0 && (
                  <div className="approvals-empty">
                    <h3>No employees in this group</h3>
                    <p>
                      Employees assigned to this group will appear here.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </section>

      {/* =====================================================
          EMPLOYEE DETAILS MODAL
      ===================================================== */}

      {selectedEmployee && (
        <div
          className="approvals-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeEmployeeDetails();
            }
          }}
        >
          <div
            className="approvals-employee-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="employee-details-title"
          >
            <div className="approvals-modal-header">
              <div>
                <h2 id="employee-details-title">
                  Employee Attendance Details
                </h2>

                <p>
                  <ProtectedText>
                    {selectedEmployee.full_name}
                  </ProtectedText>
                  {" · "}
                  <ProtectedText>
                    {selectedGroup?.name}
                  </ProtectedText>
                </p>
              </div>

              <button
                type="button"
                className="approvals-modal-close"
                onClick={closeEmployeeDetails}
                aria-label="Close employee details"
              >
                <X size={19} />
              </button>
            </div>

            {/* EMPLOYEE INFORMATION */}

            <div className="approvals-modal-month">
              <div>
                <CalendarDays size={17} />
                <strong>{formatMonth(selectedMonth)}</strong>
              </div>
            </div>

            <div className="approvals-employee-summary">
              <div>
                <span>Present days</span>
                <strong className="present-text">
                  {getEmployeeTotals(selectedEmployee.id).present}
                </strong>
              </div>

              <div>
                <span>Absent days</span>
                <strong className="absent-text">
                  {getEmployeeTotals(selectedEmployee.id).absent}
                </strong>
              </div>

              <div>
                <span>Total records</span>
                <strong>
                  {getEmployeeTotals(selectedEmployee.id).records}
                </strong>
              </div>
            </div>

            {/* INDIVIDUAL ATTENDANCE RECORDS */}

            <div className="approvals-employee-record-list">
              <h3>Daily attendance records</h3>

              {getEmployeeMonthRecords(selectedEmployee.id).length > 0 ? (
                getEmployeeMonthRecords(selectedEmployee.id)
                  .slice()
                  .sort((a, b) =>
                    a.work_date.localeCompare(b.work_date)
                  )
                  .map((record) => {
                    const status = getStatus(record.status);

                    return (
                      <div
                        className="approvals-employee-record"
                        key={record.id}
                      >
                        <span>{formatDate(record.work_date)}</span>

                        <strong
                          className={
                            status === "present"
                              ? "present-text"
                              : status === "absent"
                              ? "absent-text"
                              : ""
                          }
                        >
                          {status === "present" ? (
                            <CheckCircle2 size={14} />
                          ) : status === "absent" ? (
                            <XCircle size={14} />
                          ) : (
                            <Clock size={14} />
                          )}

                          {status || "Not recorded"}
                        </strong>
                      </div>
                    );
                  })
              ) : (
                <div className="approvals-no-employee-records">
                  No attendance records were found for this employee in
                  {` ${formatMonth(selectedMonth)}.`}
                </div>
              )}
            </div>

            {/* SIGNATURE IMAGE AT THE BOTTOM */}

            <div className="approvals-signature-section">
              <div className="approvals-signature-heading">
                <div>
                  <h3>
                    <PenLine size={18} />
                    Employee Signature
                  </h3>
                  <p>
                    Monthly attendance signature for this employee.
                  </p>
                </div>

                {employeeSignature?.signature_data && (
                  <span className="approvals-signature-status">
                    <ShieldCheck size={14} />
                    Signed
                  </span>
                )}
              </div>

              {signatureLoading ? (
                <div className="approvals-signature-loading">
                  <RefreshCw
                    size={20}
                    className="approvals-spin"
                  />
                  Loading employee signature...
                </div>
              ) : signatureError ? (
                <div className="approvals-signature-empty">
                  <AlertCircle size={21} />
                  <p>{signatureError}</p>
                </div>
              ) : employeeSignature?.signature_data ? (
                <>
                  <div className="approvals-signature-image-box">
                    <img
                      src={employeeSignature.signature_data}
                      alt="Employee monthly attendance signature"
                    />
                  </div>

                  <div className="approvals-signature-meta">
                    <div>
                      <span>Signature status</span>
                      <strong>
                        {employeeSignature.status || "Signed"}
                      </strong>
                    </div>

                    <div>
                      <span>Signed on</span>
                      <strong>
                        {formatTimestamp(employeeSignature.signed_at)}
                      </strong>
                    </div>

                    <div>
                      <span>Authorized on</span>
                      <strong>
                        {formatTimestamp(employeeSignature.authorized_at)}
                      </strong>
                    </div>
                  </div>
                </>
              ) : (
                <div className="approvals-signature-empty">
                  <PenLine size={23} />
                  <p>
                    No signature submitted for this month.
                  </p>
                  <span>
                    The employee's signature will appear here once it has
                    been saved in the monthly attendance signatures.
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              className="approvals-modal-done"
              onClick={closeEmployeeDetails}
            >
              Close details
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
