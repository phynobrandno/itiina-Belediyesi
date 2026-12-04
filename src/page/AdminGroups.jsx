import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Plus,
  MapPin,
  Users,
  Trash2,
  Layers,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  MinusCircle,
  RefreshCw,
  Eye,
  Printer,
  Share2,
} from "lucide-react";

import { supabase } from "../lib/supabaseClient";

import {
  PageHeader,
  Feedback,
  Modal,
  Field,
} from "../component/AdminUI";

import {
  fetchGroups,
  fetchLocations,
  createLocation,
  deleteLocation,
  createGroup,
  assignSupervisor,
  moveGroup,
  deleteGroup,
} from "../lib/adminApi";

import "./AdminGroups.css";

const formatDateKey = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

export default function AdminGroups() {
  const [params, setParams] = useSearchParams();

  const [locations, setLocations] = useState([]);
  const [groups, setGroups] = useState([]);
  const [supervisors, setSupervisors] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  const [locationModal, setLocationModal] = useState(false);
  const [groupModal, setGroupModal] = useState(
    params.get("new") === "1"
  );

  const [locationName, setLocationName] = useState("");
  const [groupName, setGroupName] = useState("");
  const [selectedLocation, setSelectedLocation] = useState("");
  const [selectedSupervisor, setSelectedSupervisor] = useState("");
  const [formError, setFormError] = useState("");

  // Attendance state
  const [attendanceGroup, setAttendanceGroup] = useState(null);
  const [attendanceMonth, setAttendanceMonth] = useState(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  );
  const [groupWorkers, setGroupWorkers] = useState([]);
  const [groupAttendance, setGroupAttendance] = useState([]);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [attendanceError, setAttendanceError] = useState("");
  const [sharing, setSharing] = useState(false);

  // ============================================================
  // LOAD LOCATIONS, GROUPS AND SUPERVISORS
  // ============================================================

  const load = useCallback(async () => {
    setLoading(true);

    try {
      const [locationData, groupData] = await Promise.all([
        fetchLocations(),
        fetchGroups(),
      ]);

      setLocations(locationData);
      setGroups(groupData.groups);

      setSupervisors(
        groupData.supervisors.filter(
          (supervisor) => supervisor.active !== false
        )
      );

      if (!selectedLocation && locationData.length > 0) {
        setSelectedLocation(locationData[0].id);
      }
    } catch (error) {
      setNotice({
        type: "error",
        title: "Could not load data",
        text: error.message,
      });
    } finally {
      setLoading(false);
    }
  }, [selectedLocation]);

  useEffect(() => {
    load();
  }, [load]);

  // ============================================================
  // URL PARAMETER
  // ============================================================

  const clearNewParam = () => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("new");
        return next;
      },
      { replace: true }
    );
  };

  // ============================================================
  // MODALS
  // ============================================================

  const closeGroupModal = () => {
    setGroupModal(false);
    setGroupName("");
    setSelectedSupervisor("");
    setFormError("");
    clearNewParam();
  };

  const closeLocationModal = () => {
    setLocationModal(false);
    setLocationName("");
    setFormError("");
  };

  // ============================================================
  // CREATE LOCATION
  // ============================================================

  const submitLocation = async (event) => {
    event.preventDefault();

    if (!locationName.trim()) {
      setFormError("Enter a location name.");
      return;
    }

    setSaving(true);
    setFormError("");

    try {
      const created = await createLocation(locationName.trim());

      setSelectedLocation(created.id);

      setNotice({
        title: "Location created",
        text: created.name,
      });

      closeLocationModal();
      await load();
    } catch (error) {
      setFormError(
        error.code === "23505"
          ? "This location already exists."
          : error.message
      );
    } finally {
      setSaving(false);
    }
  };

  // ============================================================
  // CREATE GROUP
  // ============================================================

  const submitGroup = async (event) => {
    event.preventDefault();

    if (!groupName.trim()) {
      setFormError("Enter a group name.");
      return;
    }

    if (!selectedLocation) {
      setFormError("Create or select a location first.");
      return;
    }

    setSaving(true);
    setFormError("");

    try {
      await createGroup({
        name: groupName.trim(),
        location_id: selectedLocation,
        supervisor_id: selectedSupervisor,
      });

      setNotice({
        title: "Group created",
        text: `${groupName.trim()} was added successfully.`,
      });

      closeGroupModal();
      await load();
    } catch (error) {
      setFormError(
        error.code === "23505"
          ? "A group with this name already exists in this location."
          : error.message
      );
    } finally {
      setSaving(false);
    }
  };

  // ============================================================
  // CHANGE SUPERVISOR
  // ============================================================

  const changeSupervisor = async (group, supervisorId) => {
    try {
      await assignSupervisor(group.id, supervisorId);

      setNotice({
        title: "Supervisor updated",
        text: group.name,
      });

      await load();
    } catch (error) {
      setNotice({
        type: "error",
        title: "Could not change supervisor",
        text: error.message,
      });
    }
  };

  // ============================================================
  // MOVE GROUP TO ANOTHER LOCATION
  // ============================================================

  const changeGroupLocation = async (group, locationId) => {
    if (!locationId || locationId === group.location_id) return;

    try {
      await moveGroup(group.id, locationId);

      setNotice({
        title: "Group moved",
        text: `${group.name} has been moved.`,
      });

      await load();
    } catch (error) {
      setNotice({
        type: "error",
        title: "Could not move group",
        text:
          error.code === "23505"
            ? "A group with this name already exists in that location."
            : error.message,
      });
    }
  };

  // ============================================================
  // DELETE GROUP AND ALL ITS RELATED RECORDS
  // ============================================================

  const removeGroup = async (group) => {
    const workerCount = Number(group.workerCount || 0);

    const confirmed = window.confirm(
      `PERMANENTLY DELETE GROUP: ${group.name}?\n\n` +
        `This action will permanently delete:\n` +
        `• The group\n` +
        `• ${workerCount} assigned employee(s)\n` +
        `• All attendance records belonging to those employees\n` +
        `• All monthly approvals belonging to this group\n\n` +
        `The location itself will NOT be deleted.\n\n` +
        `This action cannot be undone. Are you sure?`
    );

    if (!confirmed) return;

    setSaving(true);
    setNotice(null);

    try {
      const result = await deleteGroup(group.id);

      // Immediately remove the deleted group from the screen.
      setGroups((currentGroups) =>
        currentGroups.filter((item) => item.id !== group.id)
      );

      // Close the attendance view if this was the selected group.
      if (attendanceGroup?.id === group.id) {
        closeGroupAttendance();
      }

      setNotice({
        title: "Group permanently deleted",
        text: `${group.name} and ${result.deletedWorkers} employee(s), including their attendance records and monthly approvals, were deleted. The location remains.`,
      });

      await load();
    } catch (error) {
      console.error("Group deletion failed:", error);

      setNotice({
        type: "error",
        title: "Could not delete group",
        text: error.message || "An unexpected error occurred.",
      });
    } finally {
      setSaving(false);
    }
  };

  // ============================================================
  // DELETE LOCATION
  // ============================================================

  const removeLocation = async (location) => {
    const locationGroups = groups.filter(
      (group) => group.location_id === location.id
    );

    if (locationGroups.length > 0) {
      setNotice({
        type: "error",
        title: "Location cannot be deleted",
        text: "Move or delete all groups in this location first.",
      });
      return;
    }

    if (
      !window.confirm(
        `Delete location ${location.name}? This cannot be undone.`
      )
    ) {
      return;
    }

    try {
      await deleteLocation(location.id);

      setNotice({
        title: "Location deleted",
        text: location.name,
      });

      if (selectedLocation === location.id) {
        setSelectedLocation("");
      }

      await load();
    } catch (error) {
      setNotice({
        type: "error",
        title: "Could not delete location",
        text: error.message,
      });
    }
  };

  // ============================================================
  // LOAD EMPLOYEES AND ATTENDANCE FOR SELECTED GROUP
  // ============================================================

  const loadGroupAttendance = useCallback(async () => {
    if (!attendanceGroup?.id) return;

    setAttendanceLoading(true);
    setAttendanceError("");

    try {
      const year = attendanceMonth.getFullYear();
      const month = attendanceMonth.getMonth();

      const startDate = formatDateKey(
        new Date(year, month, 1)
      );

      const endDate = formatDateKey(
        new Date(year, month + 1, 0)
      );

      const { data: workerData, error: workerError } =
        await supabase
          .from("workers")
          .select("id, worker_code, full_name, group_id")
          .eq("group_id", attendanceGroup.id)
          .order("full_name", { ascending: true });

      if (workerError) throw workerError;

      const workers = workerData || [];

      setGroupWorkers(workers);

      if (workers.length === 0) {
        setGroupAttendance([]);
        return;
      }

      const workerIds = workers.map((worker) => worker.id);

      const {
        data: attendanceData,
        error: attendanceQueryError,
      } = await supabase
        .from("attendance")
        .select("id, worker_id, work_date, status")
        .in("worker_id", workerIds)
        .gte("work_date", startDate)
        .lte("work_date", endDate)
        .order("work_date", { ascending: true });

      if (attendanceQueryError) throw attendanceQueryError;

      setGroupAttendance(attendanceData || []);
    } catch (error) {
      console.error("Group attendance error:", error);

      setAttendanceError(
        error.message ||
          "Unable to load this group's attendance."
      );
    } finally {
      setAttendanceLoading(false);
    }
  }, [attendanceGroup, attendanceMonth]);

  useEffect(() => {
    if (attendanceGroup) {
      loadGroupAttendance();
    }
  }, [
    attendanceGroup,
    attendanceMonth,
    loadGroupAttendance,
  ]);

  // ============================================================
  // OPEN AND CLOSE GROUP ATTENDANCE
  // ============================================================

  const openGroupAttendance = (group) => {
    setAttendanceGroup(group);

    setAttendanceMonth(
      new Date(
        new Date().getFullYear(),
        new Date().getMonth(),
        1
      )
    );

    setAttendanceError("");
    setNotice(null);
  };

  const closeGroupAttendance = () => {
    setAttendanceGroup(null);
    setGroupWorkers([]);
    setGroupAttendance([]);
    setAttendanceError("");
  };

  // ============================================================
  // CHANGE ATTENDANCE MONTH
  // ============================================================

  const changeAttendanceMonth = (direction) => {
    setAttendanceMonth((previous) =>
      new Date(
        previous.getFullYear(),
        previous.getMonth() + direction,
        1
      )
    );
  };

  const daysInAttendanceMonth = new Date(
    attendanceMonth.getFullYear(),
    attendanceMonth.getMonth() + 1,
    0
  ).getDate();

  const monthLabel = attendanceMonth.toLocaleDateString(
    "en-US",
    {
      month: "long",
      year: "numeric",
    }
  );

  // ============================================================
  // ATTENDANCE LOOKUP
  // ============================================================

  const attendanceByWorker = useMemo(() => {
    const result = {};

    groupAttendance.forEach((record) => {
      if (!result[record.worker_id]) {
        result[record.worker_id] = {};
      }

      result[record.worker_id][record.work_date] =
        record.status;
    });

    return result;
  }, [groupAttendance]);

  // ============================================================
  // ATTENDANCE TOTALS
  // ============================================================

  const attendanceTotals = useMemo(() => {
    return groupAttendance.reduce(
      (totals, record) => {
        if (record.status === "present") {
          totals.present += 1;
        }

        if (record.status === "absent") {
          totals.absent += 1;
        }

        return totals;
      },
      { present: 0, absent: 0 }
    );
  }, [groupAttendance]);

  const notRecordedCount =
    groupWorkers.length * daysInAttendanceMonth -
    attendanceTotals.present -
    attendanceTotals.absent;

  // ============================================================
  // BUILD ATTENDANCE REPORT FOR SHARING
  // ============================================================

  const buildAttendanceReport = () => {
    const lines = [
      "ITINA BELEDIYESI",
      "MONTHLY EMPLOYEE ATTENDANCE REPORT",
      "",
      `Group: ${attendanceGroup?.name || ""}`,
      `Month: ${monthLabel}`,
      `Total employees: ${groupWorkers.length}`,
      `Present records: ${attendanceTotals.present}`,
      `Absent records: ${attendanceTotals.absent}`,
      `Not recorded: ${Math.max(0, notRecordedCount)}`,
      "",
      "EMPLOYEE ATTENDANCE",
      "----------------------------------------",
    ];

    groupWorkers.forEach((worker) => {
      lines.push("");
      lines.push(
        `${worker.full_name} (${worker.worker_code || "No code"})`
      );

      for (
        let day = 1;
        day <= daysInAttendanceMonth;
        day++
      ) {
        const dateKey = formatDateKey(
          new Date(
            attendanceMonth.getFullYear(),
            attendanceMonth.getMonth(),
            day
          )
        );

        const status =
          attendanceByWorker[worker.id]?.[dateKey];

        const label =
          status === "present"
            ? "Present"
            : status === "absent"
              ? "Absent"
              : "Not recorded";

        lines.push(`${day}: ${label}`);
      }
    });

    lines.push("");
    lines.push(
      "Generated from the ITina Belediyesi attendance system."
    );

    return lines.join("\n");
  };

  // ============================================================
  // PRINT ATTENDANCE
  // ============================================================

  const printAttendance = () => {
    window.print();
  };

  // ============================================================
  // SHARE ATTENDANCE
  // ============================================================

  const shareAttendance = async () => {
    if (!attendanceGroup || attendanceLoading) return;

    setSharing(true);

    try {
      const report = buildAttendanceReport();

      if (navigator.share) {
        await navigator.share({
          title: `${attendanceGroup.name} Attendance - ${monthLabel}`,
          text: report,
        });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(report);

        setNotice({
          title: "Attendance report copied",
          text: "The report has been copied. You can now paste and share it.",
        });
      } else {
        window.prompt(
          "Copy the attendance report below:",
          report
        );
      }
    } catch (error) {
      if (error.name !== "AbortError") {
        setNotice({
          type: "error",
          title: "Could not share attendance",
          text: error.message || "Please try again.",
        });
      }
    } finally {
      setSharing(false);
    }
  };

  // ============================================================
  // GROUP ATTENDANCE VIEW
  // ============================================================

  if (attendanceGroup) {
    return (
      <div className="gc-attendance-print-area">
        <PageHeader
          title="Group Attendance"
          subtitle="Monthly employee attendance report."
        >
          <button
            type="button"
            className="gc-btn gc-btn--ghost gc-no-print"
            onClick={closeGroupAttendance}
          >
            <ArrowLeft size={17} />
            Back to groups
          </button>

          <button
            type="button"
            className="gc-btn gc-btn--ghost gc-no-print"
            onClick={loadGroupAttendance}
            disabled={attendanceLoading}
          >
            <RefreshCw size={17} />
            Refresh
          </button>
        </PageHeader>

        <section className="gc-stats gc-no-print">
          <div className="gc-stat gc-stat--green">
            <div className="gc-stat-icon">
              <Users />
            </div>

            <div className="gc-stat-body">
              <p className="gc-stat-value">
                {groupWorkers.length}
              </p>
              <p className="gc-stat-label">Group employees</p>
            </div>
          </div>

          <div className="gc-stat gc-stat--mint">
            <div className="gc-stat-icon">
              <CheckCircle2 />
            </div>

            <div className="gc-stat-body">
              <p className="gc-stat-value">
                {attendanceTotals.present}
              </p>
              <p className="gc-stat-label">Present records</p>
            </div>
          </div>

          <div className="gc-stat gc-stat--sage">
            <div className="gc-stat-icon">
              <XCircle />
            </div>

            <div className="gc-stat-body">
              <p className="gc-stat-value">
                {attendanceTotals.absent}
              </p>
              <p className="gc-stat-label">Absent records</p>
            </div>
          </div>
        </section>

        <section className="gc-card gc-group-attendance">
          <div className="gc-attendance-report-heading">
            <span>ITINA BELEDIYESI</span>
            <h1>{attendanceGroup.name}</h1>
            <h2>Monthly Employee Attendance</h2>
            <p>{monthLabel}</p>
          </div>

          <div className="gc-attendance-actions gc-no-print">
            <button
              type="button"
              className="gc-btn gc-btn--ghost"
              onClick={printAttendance}
              disabled={
                attendanceLoading ||
                groupWorkers.length === 0
              }
            >
              <Printer size={17} />
              Print Attendance
            </button>

            <button
              type="button"
              className="gc-btn gc-btn--primary"
              onClick={shareAttendance}
              disabled={
                attendanceLoading ||
                sharing ||
                groupWorkers.length === 0
              }
            >
              <Share2 size={17} />
              {sharing ? "Preparing..." : "Share Attendance"}
            </button>
          </div>

          <div className="gc-attendance-toolbar gc-no-print">
            <div>
              <h2 className="gc-card-title">
                <CalendarDays size={20} />
                Monthly attendance records
              </h2>

              <p className="gc-attendance-subtitle">
                {groupWorkers.length} employees in{" "}
                {attendanceGroup.name}
              </p>
            </div>

            <div className="gc-attendance-month">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => changeAttendanceMonth(-1)}
              >
                <ChevronLeft size={20} />
              </button>

              <strong>{monthLabel}</strong>

              <button
                type="button"
                aria-label="Next month"
                onClick={() => changeAttendanceMonth(1)}
              >
                <ChevronRight size={20} />
              </button>
            </div>
          </div>

          <div className="gc-print-summary">
            <div>
              <strong>{groupWorkers.length}</strong>
              <span>Employees</span>
            </div>

            <div>
              <strong>{attendanceTotals.present}</strong>
              <span>Present records</span>
            </div>

            <div>
              <strong>{attendanceTotals.absent}</strong>
              <span>Absent records</span>
            </div>

            <div>
              <strong>
                {Math.max(0, notRecordedCount)}
              </strong>
              <span>Not recorded</span>
            </div>
          </div>

          <div className="gc-attendance-legend gc-no-print">
            <span>
              <CheckCircle2
                size={16}
                className="gc-attendance-present"
              />
              Present
            </span>

            <span>
              <XCircle
                size={16}
                className="gc-attendance-absent"
              />
              Absent
            </span>

            <span>
              <MinusCircle
                size={16}
                className="gc-attendance-unrecorded"
              />
              Not recorded
            </span>
          </div>

          {attendanceError && (
            <div
              className="gc-attendance-error gc-no-print"
              role="alert"
            >
              <p>{attendanceError}</p>

              <button
                type="button"
                className="gc-btn gc-btn--ghost gc-btn--sm"
                onClick={loadGroupAttendance}
              >
                Try again
              </button>
            </div>
          )}

          {attendanceLoading ? (
            <div className="gc-state gc-no-print">
              <RefreshCw
                className="gc-attendance-spin"
                size={28}
              />
              <p>Loading group attendance...</p>
            </div>
          ) : groupWorkers.length === 0 ? (
            <div className="gc-state gc-no-print">
              <Users size={30} />
              <p>No employees are assigned to this group.</p>
            </div>
          ) : (
            <>
              <div className="gc-attendance-table-wrap">
                <table className="gc-attendance-table">
                  <thead>
                    <tr>
                      <th className="gc-attendance-employee-heading">
                        Employee
                      </th>

                      <th>Code</th>

                      {Array.from(
                        { length: daysInAttendanceMonth },
                        (_, index) => {
                          const day = index + 1;

                          const date = new Date(
                            attendanceMonth.getFullYear(),
                            attendanceMonth.getMonth(),
                            day
                          );

                          return (
                            <th
                              key={day}
                              className="gc-attendance-day-heading"
                              title={date.toLocaleDateString(
                                "en-US",
                                {
                                  weekday: "long",
                                  month: "long",
                                  day: "numeric",
                                }
                              )}
                            >
                              <span>{day}</span>

                              <small>
                                {date.toLocaleDateString(
                                  "en-US",
                                  {
                                    weekday: "short",
                                  }
                                )}
                              </small>
                            </th>
                          );
                        }
                      )}
                    </tr>
                  </thead>

                  <tbody>
                    {groupWorkers.map((worker) => (
                      <tr key={worker.id}>
                        <td
                          className="gc-attendance-employee"
                          data-label="Employee"
                        >
                          <strong>{worker.full_name}</strong>
                        </td>

                        <td data-label="Code">
                          {worker.worker_code || "—"}
                        </td>

                        {Array.from(
                          { length: daysInAttendanceMonth },
                          (_, index) => {
                            const dateKey = formatDateKey(
                              new Date(
                                attendanceMonth.getFullYear(),
                                attendanceMonth.getMonth(),
                                index + 1
                              )
                            );

                            const status =
                              attendanceByWorker[worker.id]?.[
                                dateKey
                              ];

                            return (
                              <td
                                key={dateKey}
                                className="gc-attendance-cell"
                                title={`${worker.full_name} - ${dateKey}: ${
                                  status || "Not recorded"
                                }`}
                              >
                                {status === "present" ? (
                                  <span className="gc-print-status present">
                                    <CheckCircle2
                                      size={17}
                                      className="gc-attendance-present"
                                    />
                                    <small>Present</small>
                                  </span>
                                ) : status === "absent" ? (
                                  <span className="gc-print-status absent">
                                    <XCircle
                                      size={17}
                                      className="gc-attendance-absent"
                                    />
                                    <small>Absent</small>
                                  </span>
                                ) : (
                                  <span className="gc-print-status unrecorded">
                                    <MinusCircle
                                      size={16}
                                      className="gc-attendance-unrecorded"
                                    />
                                    <small>—</small>
                                  </span>
                                )}
                              </td>
                            );
                          }
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="gc-attendance-footnote">
                <span>
                  Group: {attendanceGroup.name}
                </span>

                <span>
                  Report month: {monthLabel}
                </span>
              </div>
            </>
          )}
        </section>
      </div>
    );
  }

  // ============================================================
  // NORMAL LOCATIONS AND GROUPS VIEW
  // ============================================================

  return (
    <>
      <PageHeader
        title="Locations & Groups"
        subtitle="Organise your workforce by location and assign supervisors to each group."
      >
        <button
          type="button"
          className="gc-btn gc-btn--ghost"
          onClick={() => {
            setFormError("");
            setLocationModal(true);
          }}
        >
          <MapPin size={17} />
          Add location
        </button>

        <button
          type="button"
          className="gc-btn gc-btn--primary"
          onClick={() => {
            setFormError("");
            setGroupModal(true);
          }}
          disabled={locations.length === 0}
        >
          <Plus size={17} />
          Create group
        </button>
      </PageHeader>

      <Feedback
        notice={notice}
        onClose={() => setNotice(null)}
      />

      <section className="gc-stats">
        <div className="gc-stat gc-stat--green">
          <div className="gc-stat-icon">
            <MapPin />
          </div>

          <div className="gc-stat-body">
            <p className="gc-stat-value">
              {locations.length}
            </p>
            <p className="gc-stat-label">Locations</p>
          </div>
        </div>

        <div className="gc-stat gc-stat--mint">
          <div className="gc-stat-icon">
            <Layers />
          </div>

          <div className="gc-stat-body">
            <p className="gc-stat-value">
              {groups.length}
            </p>
            <p className="gc-stat-label">Groups</p>
          </div>
        </div>

        <div className="gc-stat gc-stat--sage">
          <div className="gc-stat-icon">
            <Users />
          </div>

          <div className="gc-stat-body">
            <p className="gc-stat-value">
              {supervisors.length}
            </p>
            <p className="gc-stat-label">
              Active supervisors
            </p>
          </div>
        </div>
      </section>

      {loading ? (
        <section className="gc-card">
          <p className="gc-state">
            Loading locations and groups...
          </p>
        </section>
      ) : locations.length === 0 ? (
        <section className="gc-card">
          <div className="gc-state">
            <MapPin size={30} />
            <p>No locations have been created yet.</p>
            <p>
              Create your first location, for example Magusa
              or Lefkosia.
            </p>
          </div>
        </section>
      ) : (
        <div className="gc-location-list">
          {locations.map((location) => {
            const locationGroups = groups.filter(
              (group) => group.location_id === location.id
            );

            return (
              <section
                className="gc-card"
                key={location.id}
              >
                <div className="gc-card-head">
                  <h2 className="gc-card-title">
                    <MapPin size={20} />
                    {location.name}

                    <span className="gc-badge">
                      {locationGroups.length} groups
                    </span>
                  </h2>

                  <div className="gc-actions">
                    <button
                      type="button"
                      className="gc-btn gc-btn--ghost gc-btn--sm"
                      onClick={() => {
                        setSelectedLocation(location.id);
                        setFormError("");
                        setGroupModal(true);
                      }}
                    >
                      <Plus size={16} />
                      Add group
                    </button>

                    <button
                      type="button"
                      className="gc-btn gc-btn--sm gc-btn--danger"
                      onClick={() => removeLocation(location)}
                      disabled={
                        locationGroups.length > 0 || saving
                      }
                    >
                      <Trash2 size={15} />
                      Delete location
                    </button>
                  </div>
                </div>

                {locationGroups.length === 0 ? (
                  <p className="gc-state">
                    No groups in this location yet. Select Add
                    group to create one.
                  </p>
                ) : (
                  <div className="gc-table-wrap">
                    <table className="gc-table">
                      <thead>
                        <tr>
                          <th>Group name</th>
                          <th>Supervisor</th>
                          <th>Move to location</th>
                          <th className="gc-center">
                            Workers
                          </th>
                          <th className="gc-right">
                            Action
                          </th>
                        </tr>
                      </thead>

                      <tbody>
                        {locationGroups.map((group) => (
                          <tr key={group.id}>
                            <td
                              data-label="Group name"
                              className="gc-group-name"
                            >
                              {group.name}
                            </td>

                            <td data-label="Supervisor">
                              <select
                                className="gc-select gc-select--inline"
                                value={group.supervisor_id ?? ""}
                                onChange={(event) =>
                                  changeSupervisor(
                                    group,
                                    event.target.value
                                  )
                                }
                                disabled={saving}
                              >
                                <option value="">
                                  Unassigned
                                </option>

                                {supervisors.map(
                                  (supervisor) => (
                                    <option
                                      key={supervisor.id}
                                      value={supervisor.id}
                                    >
                                      {supervisor.full_name}
                                    </option>
                                  )
                                )}
                              </select>
                            </td>

                            <td data-label="Move to location">
                              <select
                                className="gc-select gc-select--inline"
                                value={location.id}
                                onChange={(event) =>
                                  changeGroupLocation(
                                    group,
                                    event.target.value
                                  )
                                }
                                disabled={saving}
                              >
                                {locations.map((item) => (
                                  <option
                                    key={item.id}
                                    value={item.id}
                                  >
                                    {item.name}
                                  </option>
                                ))}
                              </select>
                            </td>

                            <td
                              data-label="Workers"
                              className="gc-center"
                            >
                              {group.workerCount ?? 0}
                            </td>

                            <td
                              data-label="Action"
                              className="gc-right"
                            >
                              <div className="gc-group-actions">
                                <button
                                  type="button"
                                  className="gc-btn gc-btn--sm gc-btn--ghost"
                                  onClick={() =>
                                    openGroupAttendance(group)
                                  }
                                >
                                  <Eye size={15} />
                                  Attendance
                                </button>

                                <button
                                  type="button"
                                  className="gc-btn gc-btn--sm gc-btn--danger"
                                  onClick={() =>
                                    removeGroup(group)
                                  }
                                  disabled={saving}
                                >
                                  <Trash2 size={15} />
                                  {saving
                                    ? "Please wait..."
                                    : "Delete"}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* ======================================================
          CREATE LOCATION MODAL
      ====================================================== */}

      {locationModal && (
        <Modal
          title="Create location"
          onClose={closeLocationModal}
        >
          <form
            className="gc-form"
            onSubmit={submitLocation}
          >
            <Field
              label="Location name"
              id="location-name"
              hint="For example: Magusa or Lefkosia."
            >
              <input
                id="location-name"
                className="gc-input"
                value={locationName}
                onChange={(event) =>
                  setLocationName(event.target.value)
                }
                placeholder="Enter location name"
                autoFocus
              />
            </Field>

            {formError && (
              <p className="gc-form-error" role="alert">
                {formError}
              </p>
            )}

            <div className="gc-form-actions">
              <button
                type="button"
                className="gc-btn gc-btn--ghost"
                onClick={closeLocationModal}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="gc-btn gc-btn--primary"
                disabled={saving}
              >
                {saving ? "Creating..." : "Create location"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ======================================================
          CREATE GROUP MODAL
      ====================================================== */}

      {groupModal && (
        <Modal
          title="Create group"
          onClose={closeGroupModal}
        >
          <form
            className="gc-form"
            onSubmit={submitGroup}
          >
            <Field label="Group name" id="group-name">
              <input
                id="group-name"
                className="gc-input"
                value={groupName}
                onChange={(event) =>
                  setGroupName(event.target.value)
                }
                placeholder="For example: Group A"
                autoFocus
              />
            </Field>

            <Field label="Location" id="group-location">
              <select
                id="group-location"
                className="gc-select"
                value={selectedLocation}
                onChange={(event) =>
                  setSelectedLocation(event.target.value)
                }
              >
                <option value="">Select location</option>

                {locations.map((location) => (
                  <option
                    key={location.id}
                    value={location.id}
                  >
                    {location.name}
                  </option>
                ))}
              </select>
            </Field>

            <Field
              label="Supervisor (optional)"
              id="group-supervisor"
              hint="You can assign or change the supervisor later."
            >
              <select
                id="group-supervisor"
                className="gc-select"
                value={selectedSupervisor}
                onChange={(event) =>
                  setSelectedSupervisor(event.target.value)
                }
              >
                <option value="">Unassigned</option>

                {supervisors.map((supervisor) => (
                  <option
                    key={supervisor.id}
                    value={supervisor.id}
                  >
                    {supervisor.full_name}
                  </option>
                ))}
              </select>
            </Field>

            {formError && (
              <p className="gc-form-error" role="alert">
                {formError}
              </p>
            )}

            <div className="gc-form-actions">
              <button
                type="button"
                className="gc-btn gc-btn--ghost"
                onClick={closeGroupModal}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="gc-btn gc-btn--primary"
                disabled={
                  saving || locations.length === 0
                }
              >
                {saving ? "Creating..." : "Create group"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}