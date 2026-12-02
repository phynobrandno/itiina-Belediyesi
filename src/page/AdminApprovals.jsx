
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  RefreshCw,
  Search,
  CalendarDays,
  Users,
  ClipboardCheck,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  UserRound,
  FileCheck,
} from "lucide-react";

import { supabase } from "../lib/supabaseClient";
import "./AdminApprovals.css";

const PAGE_SIZE = 10;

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

const getAttendanceStatus = (status) => {
  return String(status || "").toLowerCase().trim();
};

export default function AdminApprovals() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState("");
  const [monthFilter, setMonthFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);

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

  const fetchAttendance = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      // 1. Get attendance recorded by supervisors.
      const { data: attendanceRows, error: attendanceError } =
        await supabase
          .from("attendance")
          .select("id, worker_id, work_date, status")
          .order("work_date", { ascending: false });

      if (attendanceError) throw attendanceError;

      const attendance = attendanceRows || [];

      if (attendance.length === 0) {
        setRecords([]);
        return;
      }

      // 2. Get the workers connected to the attendance records.
      const workerIds = [
        ...new Set(
          attendance
            .map((item) => item.worker_id)
            .filter(Boolean)
        ),
      ];

      const { data: workers, error: workersError } = await supabase
        .from("workers")
        .select("id, full_name, group_id")
        .in("id", workerIds);

      if (workersError) throw workersError;

      const workerRows = workers || [];

      const workerMap = new Map(
        workerRows.map((worker) => [worker.id, worker])
      );

      // 3. Get the groups connected to those workers.
      const groupIds = [
        ...new Set(
          workerRows
            .map((worker) => worker.group_id)
            .filter(Boolean)
        ),
      ];

      let groups = [];

      if (groupIds.length > 0) {
        const { data, error } = await supabase
          .from("groups")
          .select("id, name, supervisor_id")
          .in("id", groupIds);

        if (error) throw error;

        groups = data || [];
      }

      const groupMap = new Map(
        groups.map((group) => [group.id, group])
      );

      // 4. Get supervisor names.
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
          .select("id, full_name, role")
          .in("id", supervisorIds);

        if (error) throw error;

        supervisors = data || [];
      }

      const supervisorMap = new Map(
        supervisors.map((person) => [person.id, person])
      );

      // 5. Group attendance by group and month.
      const groupedRecords = new Map();

      attendance.forEach((item) => {
        const worker = workerMap.get(item.worker_id);

        if (!worker || !worker.group_id || !item.work_date) {
          return;
        }

        const group = groupMap.get(worker.group_id);

        if (!group) return;

        const month = String(item.work_date).slice(0, 7);
        const key = `${group.id}_${month}`;

        if (!groupedRecords.has(key)) {
          const supervisor = group.supervisor_id
            ? supervisorMap.get(group.supervisor_id)
            : null;

          groupedRecords.set(key, {
            id: key,
            groupId: group.id,
            groupName: group.name || "Unknown group",
            supervisorName: supervisor?.full_name || "Not assigned",
            month,
            totalRecords: 0,
            present: 0,
            absent: 0,
            other: 0,
            workerIds: new Set(),
            dates: [],
          });
        }

        const record = groupedRecords.get(key);
        const status = getAttendanceStatus(item.status);

        record.totalRecords += 1;
        record.workerIds.add(item.worker_id);
        record.dates.push(item.work_date);

        if (status === "present") {
          record.present += 1;
        } else if (status === "absent") {
          record.absent += 1;
        } else {
          record.other += 1;
        }
      });

      const formattedRecords = Array.from(
        groupedRecords.values()
      )
        .map((record) => ({
          ...record,
          totalWorkers: record.workerIds.size,
          firstDate: record.dates.sort()[0],
          lastDate: record.dates.sort().at(-1),
          workerIds: undefined,
          dates: undefined,
        }))
        .sort((a, b) => b.month.localeCompare(a.month));

      setRecords(formattedRecords);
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

  // Available months for the filter.
  const availableMonths = useMemo(() => {
    return [...new Set(records.map((item) => item.month))]
      .filter(Boolean)
      .sort((a, b) => b.localeCompare(a));
  }, [records]);

  // Summary statistics.
  const counts = useMemo(() => {
    return {
      totalGroups: records.length,
      totalWorkers: new Set(
        records.flatMap((item) => item.totalWorkers)
      ).size,
      totalRecords: records.reduce(
        (sum, item) => sum + item.totalRecords,
        0
      ),
      present: records.reduce(
        (sum, item) => sum + item.present,
        0
      ),
      absent: records.reduce(
        (sum, item) => sum + item.absent,
        0
      ),
    };
  }, [records]);

  // Search and filter.
  const filteredRecords = useMemo(() => {
    const searchValue = search.trim().toLowerCase();

    return records.filter((item) => {
      const matchesSearch =
        !searchValue ||
        item.groupName.toLowerCase().includes(searchValue) ||
        item.supervisorName.toLowerCase().includes(searchValue) ||
        formatMonth(item.month).toLowerCase().includes(searchValue);

      const matchesMonth =
        monthFilter === "all" || item.month === monthFilter;

      return matchesSearch && matchesMonth;
    });
  }, [records, search, monthFilter]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredRecords.length / PAGE_SIZE)
  );

  const visibleRecords = filteredRecords.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [search, monthFilter]);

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

  return (
    <div className="admin-approvals-page">
      {/* PAGE HEADER */}

      <div className="approvals-header">
        <div>
          <span className="approvals-eyebrow">
            ITINA BELEDIYESI / ADMINISTRATION
          </span>

          <h1>Attendance Records</h1>

          <p>
            View attendance recorded by supervisors across all groups.
            Records appear automatically without monthly submission.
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
          {feedback.type === "success" ? (
            <CheckCircle2 size={18} />
          ) : (
            <AlertCircle size={18} />
          )}

          <span>{feedback.text}</span>
        </div>
      )}

      {/* SUMMARY CARDS */}

      <div className="approvals-summary-grid">
        <div className="approvals-summary-card">
          <div className="approvals-summary-icon total">
            <ClipboardCheck size={21} />
          </div>

          <div>
            <span>Group Records</span>
            <strong>{counts.totalGroups}</strong>
          </div>
        </div>

        <div className="approvals-summary-card">
          <div className="approvals-summary-icon pending">
            <FileCheck size={21} />
          </div>

          <div>
            <span>Attendance Entries</span>
            <strong>{counts.totalRecords}</strong>
          </div>
        </div>

        <div className="approvals-summary-card">
          <div className="approvals-summary-icon approved">
            <CheckCircle2 size={21} />
          </div>

          <div>
            <span>Present</span>
            <strong>{counts.present}</strong>
          </div>
        </div>

        <div className="approvals-summary-card">
          <div className="approvals-summary-icon rejected">
            <XCircle size={21} />
          </div>

          <div>
            <span>Absent</span>
            <strong>{counts.absent}</strong>
          </div>
        </div>
      </div>

      {/* ATTENDANCE CONTENT */}

      <section className="approvals-panel">
        <div className="approvals-panel-header">
          <div>
            <h2>Recorded Group Attendance</h2>
            <p>
              Attendance is collected directly from the daily attendance
              records in your database.
            </p>
          </div>

          <div className="approvals-record-count">
            {filteredRecords.length} records
          </div>
        </div>

        {/* FILTERS */}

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

          <div className="approvals-filter">
            <label htmlFor="attendance-month-filter">
              Attendance month
            </label>

            <select
              id="attendance-month-filter"
              value={monthFilter}
              onChange={(event) => setMonthFilter(event.target.value)}
            >
              <option value="all">All months</option>

              {availableMonths.map((month) => (
                <option key={month} value={month}>
                  {formatMonth(month)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* TABLE */}

        <div className="approvals-table-wrapper">
          <table className="approvals-table">
            <thead>
              <tr>
                <th>GROUP</th>
                <th>SUPERVISOR</th>
                <th>ATTENDANCE MONTH</th>
                <th>WORKERS</th>
                <th>PRESENT</th>
                <th>ABSENT</th>
                <th>RECORDS</th>
                <th>STATUS</th>
              </tr>
            </thead>

            <tbody>
              {visibleRecords.map((record) => (
                <tr key={record.id}>
                  <td>
                    <div className="approval-group-cell">
                      <div className="approval-group-icon">
                        <Users size={17} />
                      </div>

                      <strong>{record.groupName}</strong>
                    </div>
                  </td>

                  <td>
                    <div className="approval-supervisor-cell">
                      <UserRound size={15} />
                      <span className="approval-supervisor">
                        {record.supervisorName}
                      </span>
                    </div>
                  </td>

                  <td>
                    <div className="approval-month-cell">
                      <CalendarDays size={15} />
                      {formatMonth(record.month)}
                    </div>
                  </td>

                  <td>
                    <strong>{record.totalWorkers}</strong>
                  </td>

                  <td>
                    <span className="attendance-number present">
                      <CheckCircle2 size={15} />
                      {record.present}
                    </span>
                  </td>

                  <td>
                    <span className="attendance-number absent">
                      <XCircle size={15} />
                      {record.absent}
                    </span>
                  </td>

                  <td>
                    <strong>{record.totalRecords}</strong>
                  </td>

                  <td>
                    <span className="approval-status approved">
                      <CheckCircle2 size={14} />
                      Recorded
                    </span>
                  </td>
                </tr>
              ))}

              {visibleRecords.length === 0 && (
                <tr>
                  <td colSpan="8">
                    <div className="approvals-empty">
                      <div className="approvals-empty-icon">
                        <ClipboardCheck size={27} />
                      </div>

                      <h3>No attendance records found</h3>

                      <p>
                        {records.length === 0
                          ? "No attendance has been recorded by supervisors yet. Once they record attendance, it will appear here automatically."
                          : "Try changing your search or month filter."}
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}

        {filteredRecords.length > PAGE_SIZE && (
          <div className="approvals-pagination">
            <span>
              Showing {(currentPage - 1) * PAGE_SIZE + 1}–
              {Math.min(
                currentPage * PAGE_SIZE,
                filteredRecords.length
              )}{" "}
              of {filteredRecords.length}
            </span>

            <div>
              <button
                type="button"
                onClick={() =>
                  setCurrentPage((page) => Math.max(1, page - 1))
                }
                disabled={currentPage === 1}
              >
                Previous
              </button>

              <strong>
                {currentPage} / {totalPages}
              </strong>

              <button
                type="button"
                onClick={() =>
                  setCurrentPage((page) =>
                    Math.min(totalPages, page + 1)
                  )
                }
                disabled={currentPage === totalPages}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
