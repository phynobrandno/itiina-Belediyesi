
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
  PenLine,
  ShieldCheck,
  Clock,
  X,
} from "lucide-react";

import { supabase } from "../lib/supabaseClient";
import { PageHeader, Feedback, Modal, Field } from "../component/AdminUI";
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

/* =========================================================
   DATE HELPERS
========================================================= */

const formatDateKey = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const getMonthKey = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

const formatStatus = (status) => {
  if (status === "signed") return "Signed";
  if (status === "authorized") return "Authorized";
  if (status === "pending") return "Pending";

  return "Not submitted";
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

/* =========================================================
   PRINT HTML SAFETY
========================================================= */

const escapePrintHTML = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character];
  });

/* =========================================================
   MAIN COMPONENT
========================================================= */

export default function AdminGroups() {
  const [params, setParams] = useSearchParams();

  const [locations, setLocations] = useState([]);
  const [groups, setGroups] = useState([]);
  const [supervisors, setSupervisors] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  const [locationModal, setLocationModal] = useState(false);
  const [groupModal, setGroupModal] = useState(params.get("new") === "1");

  const [locationName, setLocationName] = useState("");
  const [groupName, setGroupName] = useState("");
  const [selectedLocation, setSelectedLocation] = useState("");
  const [selectedSupervisor, setSelectedSupervisor] = useState("");
  const [formError, setFormError] = useState("");

  const [attendanceGroup, setAttendanceGroup] = useState(null);

  const [attendanceMonth, setAttendanceMonth] = useState(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  );

  const [groupWorkers, setGroupWorkers] = useState([]);
  const [groupAttendance, setGroupAttendance] = useState([]);
  const [monthlySignatures, setMonthlySignatures] = useState([]);

  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [attendanceError, setAttendanceError] = useState("");
  const [sharing, setSharing] = useState(false);
  const [selectedSignature, setSelectedSignature] = useState(null);

  /* =========================================================
     LOAD LOCATIONS, GROUPS AND SUPERVISORS
  ========================================================= */

  const load = useCallback(async () => {
    setLoading(true);

    try {
      const [locationData, groupData] = await Promise.all([
        fetchLocations(),
        fetchGroups(),
      ]);

      const nextLocations = locationData || [];

      setLocations(nextLocations);
      setGroups(groupData?.groups || []);

      setSupervisors(
        (groupData?.supervisors || []).filter(
          (supervisor) => supervisor.active !== false
        )
      );

      setSelectedLocation((current) => {
        if (current && nextLocations.some((item) => item.id === current)) {
          return current;
        }

        return nextLocations[0]?.id || "";
      });
    } catch (error) {
      setNotice({
        type: "error",
        title: "Could not load data",
        text: error.message || "Please try again.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  /* =========================================================
     URL PARAMETERS
  ========================================================= */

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

  /* =========================================================
     MODALS
  ========================================================= */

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

  /* =========================================================
     CREATE LOCATION
  ========================================================= */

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
      setSelectedLocation(created.id);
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

  /* =========================================================
     CREATE GROUP
  ========================================================= */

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
        supervisor_id: selectedSupervisor || null,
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

  /* =========================================================
     CHANGE SUPERVISOR
  ========================================================= */

  const changeSupervisor = async (group, supervisorId) => {
    try {
      await assignSupervisor(group.id, supervisorId || null);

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

  /* =========================================================
     MOVE GROUP
  ========================================================= */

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

  /* =========================================================
     CLOSE ATTENDANCE
  ========================================================= */

  const closeGroupAttendance = () => {
    setAttendanceGroup(null);
    setGroupWorkers([]);
    setGroupAttendance([]);
    setMonthlySignatures([]);
    setAttendanceError("");
    setSelectedSignature(null);
    setAttendanceLoading(false);
  };

  /* =========================================================
     DELETE GROUP
  ========================================================= */

  const removeGroup = async (group) => {
    const workerCount = Number(group.workerCount || 0);

    const confirmed = window.confirm(
      `PERMANENTLY DELETE GROUP: ${group.name}?\n\n` +
        `This action will permanently delete:\n` +
        `• The group\n` +
        `• ${workerCount} assigned employee(s)\n` +
        `• Their attendance records\n` +
        `• Their monthly attendance signatures\n\n` +
        `The location itself will NOT be deleted.\n\n` +
        `This action cannot be undone. Are you sure?`
    );

    if (!confirmed) return;

    setSaving(true);
    setNotice(null);

    try {
      const result = await deleteGroup(group.id);

      setGroups((current) =>
        current.filter((item) => item.id !== group.id)
      );

      if (attendanceGroup?.id === group.id) {
        closeGroupAttendance();
      }

      setNotice({
        title: "Group permanently deleted",
        text: `${group.name} and ${result.deletedWorkers} employee(s) were deleted.`,
      });

      await load();
    } catch (error) {
      setNotice({
        type: "error",
        title: "Could not delete group",
        text: error.message || "An unexpected error occurred.",
      });
    } finally {
      setSaving(false);
    }
  };

  /* =========================================================
     DELETE LOCATION
  ========================================================= */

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

  /* =========================================================
     LOAD EMPLOYEES, ATTENDANCE AND MONTHLY SIGNATURES
  ========================================================= */

  const loadGroupAttendance = useCallback(async () => {
    if (!attendanceGroup?.id) return;

    setAttendanceLoading(true);
    setAttendanceError("");

    setGroupWorkers([]);
    setGroupAttendance([]);
    setMonthlySignatures([]);

    try {
      const year = attendanceMonth.getFullYear();
      const month = attendanceMonth.getMonth();

      const startDate = formatDateKey(new Date(year, month, 1));
      const endDate = formatDateKey(new Date(year, month + 1, 0));
      const monthKey = getMonthKey(attendanceMonth);

      const { data: workerData, error: workerError } = await supabase
        .from("workers")
        .select("id, worker_code, full_name, group_id")
        .eq("group_id", attendanceGroup.id)
        .order("full_name", { ascending: true });

      if (workerError) throw workerError;

      const workers = workerData || [];
      const workerIds = workers.map((worker) => worker.id);

      let attendanceData = [];
      let signatureData = [];

      if (workerIds.length > 0) {
        const { data, error } = await supabase
          .from("attendance")
          .select("id, worker_id, work_date, status")
          .in("worker_id", workerIds)
          .gte("work_date", startDate)
          .lte("work_date", endDate)
          .order("work_date", { ascending: true });

        if (error) throw error;

        attendanceData = data || [];

        const {
          data: signatures,
          error: signatureError,
        } = await supabase
          .from("monthly_attendance_signatures")
          .select(`
            id,
            worker_id,
            group_id,
            month_key,
            status,
            attendance_snapshot,
            signature_data,
            authorized_by,
            authorized_at,
            signed_at,
            created_at
          `)
          .eq("group_id", attendanceGroup.id)
          .eq("month_key", monthKey);

        if (signatureError) throw signatureError;

        signatureData = signatures || [];
      }

      setGroupWorkers(workers);
      setGroupAttendance(attendanceData);
      setMonthlySignatures(signatureData);
    } catch (error) {
      console.error("Group attendance error:", error);

      setAttendanceError(
        error.message || "Unable to load this group's attendance."
      );
    } finally {
      setAttendanceLoading(false);
    }
  }, [attendanceGroup, attendanceMonth]);

  useEffect(() => {
    if (attendanceGroup) {
      loadGroupAttendance();
    }
  }, [attendanceGroup, attendanceMonth, loadGroupAttendance]);

  /* =========================================================
     OPEN GROUP ATTENDANCE
  ========================================================= */

  const openGroupAttendance = (group) => {
    setGroupWorkers([]);
    setGroupAttendance([]);
    setMonthlySignatures([]);
    setSelectedSignature(null);
    setAttendanceError("");

    setAttendanceMonth(
      new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    );

    setAttendanceGroup(group);
  };

  /* =========================================================
     CHANGE MONTH
  ========================================================= */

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

  const monthLabel = attendanceMonth.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  const monthKey = getMonthKey(attendanceMonth);

  /* =========================================================
     ATTENDANCE LOOKUP
  ========================================================= */

  const attendanceByWorker = useMemo(() => {
    const result = {};

    groupAttendance.forEach((record) => {
      if (!result[record.worker_id]) {
        result[record.worker_id] = {};
      }

      result[record.worker_id][record.work_date] = record.status;
    });

    return result;
  }, [groupAttendance]);

  /* =========================================================
     TOTAL PRESENT DAYS PER EMPLOYEE
  ========================================================= */

  const presentDaysByWorker = useMemo(() => {
    const result = {};

    groupWorkers.forEach((worker) => {
      result[worker.id] = 0;
    });

    groupAttendance.forEach((record) => {
      if (record.status === "present") {
        result[record.worker_id] =
          (result[record.worker_id] || 0) + 1;
      }
    });

    return result;
  }, [groupWorkers, groupAttendance]);

  /* =========================================================
     SIGNATURE LOOKUP
  ========================================================= */

  const signatureByWorker = useMemo(() => {
    const result = {};

    monthlySignatures.forEach((signature) => {
      result[signature.worker_id] = signature;
    });

    return result;
  }, [monthlySignatures]);

  /* =========================================================
     ATTENDANCE TOTALS
  ========================================================= */

  const attendanceTotals = useMemo(() => {
    return groupAttendance.reduce(
      (totals, record) => {
        if (record.status === "present") totals.present += 1;
        if (record.status === "absent") totals.absent += 1;

        return totals;
      },
      { present: 0, absent: 0 }
    );
  }, [groupAttendance]);

  const notRecordedCount = Math.max(
    0,
    groupWorkers.length * daysInAttendanceMonth -
      attendanceTotals.present -
      attendanceTotals.absent
  );

  /* =========================================================
     SIGNATURE TOTALS
  ========================================================= */

  const signatureTotals = useMemo(() => {
    return monthlySignatures.reduce(
      (totals, item) => {
        if (item.status === "pending") totals.pending += 1;
        if (item.status === "authorized") totals.authorized += 1;
        if (item.status === "signed") totals.signed += 1;

        return totals;
      },
      { pending: 0, authorized: 0, signed: 0 }
    );
  }, [monthlySignatures]);

  /* =========================================================
     BUILD SHAREABLE ATTENDANCE REPORT
  ========================================================= */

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
      `Not recorded: ${notRecordedCount}`,
      `Signed: ${signatureTotals.signed}`,
      `Authorized: ${signatureTotals.authorized}`,
      `Pending: ${signatureTotals.pending}`,
      "",
      "EMPLOYEE ATTENDANCE",
      "----------------------------------------",
    ];

    groupWorkers.forEach((worker) => {
      const signature = signatureByWorker[worker.id];
      const totalPresent = presentDaysByWorker[worker.id] || 0;

      lines.push("");
      lines.push(
        `${worker.full_name} (${worker.worker_code || "No code"})`
      );
      lines.push(
        `Monthly signature: ${formatStatus(signature?.status)}`
      );
      lines.push(`Total Present: ${totalPresent} days`);

      for (let day = 1; day <= daysInAttendanceMonth; day++) {
        const dateKey = formatDateKey(
          new Date(
            attendanceMonth.getFullYear(),
            attendanceMonth.getMonth(),
            day
          )
        );

        const status = attendanceByWorker[worker.id]?.[dateKey];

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

  /* =========================================================
     PRINT ATTENDANCE
  ========================================================= */

  const printAttendance = () => {
    if (!attendanceGroup || attendanceLoading) return;

    if (attendanceError) {
      setNotice({
        type: "error",
        title: "Attendance not available",
        text: "Resolve the attendance loading error before printing.",
      });

      return;
    }

    if (groupWorkers.length === 0) {
      setNotice({
        type: "error",
        title: "Nothing to print",
        text: "There are no employees in this group.",
      });

      return;
    }

    const printWindow = window.open(
      "",
      "_blank",
      "width=1400,height=900"
    );

    if (!printWindow) {
      setNotice({
        type: "error",
        title: "Print window blocked",
        text: "Allow pop-ups for this website, then try printing again.",
      });

      return;
    }

    const safe = escapePrintHTML;

    const dayHeaders = Array.from(
      { length: daysInAttendanceMonth },
      (_, index) => {
        const day = index + 1;

        const date = new Date(
          attendanceMonth.getFullYear(),
          attendanceMonth.getMonth(),
          day
        );

        const weekday = date.toLocaleDateString("en-GB", {
          weekday: "short",
        });

        return `
          <th class="day-column">
            <span>${day}</span>
            <small>${safe(weekday)}</small>
          </th>
        `;
      }
    ).join("");

    const employeeRows = groupWorkers
      .map((worker) => {
        const signature = signatureByWorker[worker.id];
        const totalPresent = presentDaysByWorker[worker.id] || 0;

        const attendanceCells = Array.from(
          { length: daysInAttendanceMonth },
          (_, index) => {
            const day = index + 1;

            const dateKey = formatDateKey(
              new Date(
                attendanceMonth.getFullYear(),
                attendanceMonth.getMonth(),
                day
              )
            );

            const status =
              attendanceByWorker[worker.id]?.[dateKey];

            if (status === "present") {
              return `
                <td class="present">
                  <strong>P</strong>
                </td>
              `;
            }

            if (status === "absent") {
              return `
                <td class="absent">
                  <strong>A</strong>
                </td>
              `;
            }

            return `
              <td class="unrecorded">
                <span>—</span>
              </td>
            `;
          }
        ).join("");

        const signatureStatus = signature?.status || "missing";

        const signatureImage =
          signatureStatus === "signed" && signature?.signature_data
            ? `
              <img
                class="signature-image"
                src="${safe(signature.signature_data)}"
                alt="Employee signature"
              />
            `
            : "";

        return `
          <tr>
            <td class="employee-name">
              ${safe(worker.full_name)}
            </td>

            <td class="employee-code">
              ${safe(worker.worker_code || "—")}
            </td>

            ${attendanceCells}

            <td class="total-present">
              <strong>${totalPresent}</strong>
            </td>

            <td class="signature-column">
              <span class="signature-badge ${safe(signatureStatus)}">
                ${safe(formatStatus(signatureStatus))}
              </span>

              ${signatureImage}
            </td>
          </tr>
        `;
      })
      .join("");

    const generatedAt = new Date().toLocaleString("en-GB", {
      day: "2-digit",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    const reportHTML = `
      <!DOCTYPE html>
      <html lang="en">
        <head>
          <meta charset="UTF-8" />
          <meta
            name="viewport"
            content="width=device-width, initial-scale=1.0"
          />

          <title>
            ${safe(attendanceGroup.name)} - ${safe(monthLabel)} Attendance
          </title>

          <style>
            * {
              box-sizing: border-box;
            }

            html,
            body {
              margin: 0;
              padding: 0;
              background: #ffffff;
              color: #183c29;
              font-family: Arial, Helvetica, sans-serif;
            }

            body {
              padding: 22px;
            }

            .report {
              width: 100%;
              margin: 0 auto;
            }

            .report-header {
              text-align: center;
              padding: 0 0 17px;
              border-bottom: 2px solid #17613e;
              margin-bottom: 17px;
            }

            .brand {
              color: #17613e;
              font-size: 13px;
              font-weight: 800;
              letter-spacing: 2px;
              margin-bottom: 9px;
            }

            h1 {
              margin: 0;
              color: #183c29;
              font-size: 25px;
              font-weight: 800;
            }

            h2 {
              margin: 7px 0 5px;
              color: #496052;
              font-size: 16px;
              font-weight: 700;
            }

            .report-month {
              margin: 0;
              color: #718078;
              font-size: 13px;
            }

            .summary {
              display: grid;
              grid-template-columns: repeat(5, 1fr);
              gap: 9px;
              margin-bottom: 18px;
            }

            .summary-card {
              padding: 11px;
              border: 1px solid #dce8de;
              border-radius: 7px;
              background: #f5faf6;
              text-align: center;
            }

            .summary-card strong {
              display: block;
              color: #17613e;
              font-size: 20px;
              margin-bottom: 4px;
            }

            .summary-card span {
              color: #637368;
              font-size: 10px;
            }

            .table-heading {
              margin: 0 0 9px;
              color: #183c29;
              font-size: 14px;
              font-weight: 800;
            }

            .table-wrap {
              width: 100%;
            }

            table {
              width: 100%;
              border-collapse: collapse;
              table-layout: auto;
              font-size: 8px;
            }

            thead {
              display: table-header-group;
            }

            tr {
              break-inside: avoid;
              page-break-inside: avoid;
            }

            th {
              padding: 5px 2px;
              border: 1px solid #bdcbbf;
              background: #eaf3ec;
              color: #244b32;
              text-align: center;
              font-weight: 800;
              vertical-align: middle;
            }

            th:first-child,
            td:first-child {
              text-align: left;
            }

            td {
              padding: 5px 2px;
              border: 1px solid #d5ded6;
              color: #344a39;
              text-align: center;
              vertical-align: middle;
            }

            .employee-name {
              min-width: 105px;
              font-weight: 700;
              text-align: left;
              overflow-wrap: anywhere;
            }

            .employee-code {
              min-width: 55px;
              color: #718078;
            }

            .total-present {
              min-width: 65px;
              background: #e4f5e9;
              color: #147746;
              font-weight: 800;
              text-align: center;
            }

            .day-column {
              min-width: 18px;
            }

            .day-column span,
            .day-column small {
              display: block;
            }

            .day-column small {
              margin-top: 2px;
              font-size: 7px;
              font-weight: 500;
            }

            td.present {
              background: #e4f5e9;
              color: #147746;
            }

            td.absent {
              background: #fff0ef;
              color: #bd3d3d;
            }

            td.unrecorded {
              background: #f6f7f6;
              color: #89948c;
            }

            .signature-column {
              min-width: 100px;
            }

            .signature-badge {
              display: inline-block;
              padding: 4px 6px;
              border-radius: 20px;
              font-size: 8px;
              font-weight: 700;
              white-space: nowrap;
            }

            .signature-badge.signed {
              background: #e4f5e9;
              color: #147746;
            }

            .signature-badge.authorized {
              background: #e6f0ff;
              color: #245c98;
            }

            .signature-badge.pending {
              background: #fff1d2;
              color: #96600d;
            }

            .signature-badge.missing {
              background: #edf0ed;
              color: #737d75;
            }

            .signature-image {
              display: block;
              width: 85px;
              height: 32px;
              margin: 5px auto 0;
              object-fit: contain;
            }

            .legend {
              display: flex;
              flex-wrap: wrap;
              gap: 15px;
              margin-top: 13px;
              color: #637368;
              font-size: 9px;
            }

            .legend span {
              display: inline-flex;
              align-items: center;
              gap: 5px;
            }

            .legend-mark {
              display: inline-grid;
              place-items: center;
              width: 17px;
              height: 17px;
              border-radius: 4px;
              font-weight: 800;
            }

            .legend-present {
              background: #e4f5e9;
              color: #147746;
            }

            .legend-absent {
              background: #fff0ef;
              color: #bd3d3d;
            }

            .legend-unrecorded {
              background: #f0f2f0;
              color: #737d75;
            }

            .report-footer {
              display: flex;
              justify-content: space-between;
              gap: 12px;
              margin-top: 18px;
              padding-top: 9px;
              border-top: 1px solid #dce5dd;
              color: #718078;
              font-size: 9px;
            }

            @page {
              size: A3 landscape;
              margin: 10mm;
            }

            @media print {
              html,
              body {
                width: 100%;
                background: #fff !important;
                -webkit-print-color-adjust: exact;
                print-color-adjust: exact;
              }

              body {
                padding: 0;
              }

              .report {
                width: 100%;
              }

              .summary-card,
              th,
              td,
              .signature-badge,
              .legend-mark {
                -webkit-print-color-adjust: exact;
                print-color-adjust: exact;
              }
            }
          </style>
        </head>

        <body>
          <main class="report">
            <header class="report-header">
              <div class="brand">ITINA BELEDIYESI</div>

              <h1>${safe(attendanceGroup.name)}</h1>

              <h2>Monthly Employee Attendance Report</h2>

              <p class="report-month">${safe(monthLabel)}</p>
            </header>

            <section class="summary">
              <div class="summary-card">
                <strong>${groupWorkers.length}</strong>
                <span>Employees</span>
              </div>

              <div class="summary-card">
                <strong>${attendanceTotals.present}</strong>
                <span>Present records</span>
              </div>

              <div class="summary-card">
                <strong>${attendanceTotals.absent}</strong>
                <span>Absent records</span>
              </div>

              <div class="summary-card">
                <strong>${notRecordedCount}</strong>
                <span>Not recorded</span>
              </div>

              <div class="summary-card">
                <strong>${signatureTotals.signed}</strong>
                <span>Signed</span>
              </div>
            </section>

            <h3 class="table-heading">
              Employee daily attendance
            </h3>

            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Code</th>
                    ${dayHeaders}
                    <th>Total Present</th>
                    <th>Monthly signature</th>
                  </tr>
                </thead>

                <tbody>
                  ${employeeRows}
                </tbody>
              </table>
            </div>

            <div class="legend">
              <span>
                <b class="legend-mark legend-present">P</b>
                Present
              </span>

              <span>
                <b class="legend-mark legend-absent">A</b>
                Absent
              </span>

              <span>
                <b class="legend-mark legend-unrecorded">—</b>
                Not recorded
              </span>

              <span>
                Monthly signature status is shown in the last column.
              </span>
            </div>

            <footer class="report-footer">
              <span>
                ITina Belediyesi · ${safe(attendanceGroup.name)} · ${safe(monthKey)}
              </span>

              <span>
                Generated: ${safe(generatedAt)}
              </span>
            </footer>
          </main>
        </body>
      </html>
    `;

    try {
      printWindow.document.open();
      printWindow.document.write(reportHTML);
      printWindow.document.close();

      const waitForReport = async () => {
        try {
          if (printWindow.document.fonts?.ready) {
            await printWindow.document.fonts.ready;
          }

          const images = Array.from(
            printWindow.document.images || []
          );

          await Promise.all(
            images.map((image) => {
              if (image.complete) return Promise.resolve();

              return new Promise((resolve) => {
                image.onload = resolve;
                image.onerror = resolve;
              });
            })
          );
        } catch (error) {
          console.warn("Print preparation warning:", error);
        }

        if (printWindow.closed) return;

        printWindow.focus();

        printWindow.setTimeout(() => {
          if (!printWindow.closed) {
            printWindow.print();
          }
        }, 500);
      };

      printWindow.onafterprint = () => {
        printWindow.close();
      };

      waitForReport();
    } catch (error) {
      console.error("Attendance print error:", error);

      printWindow.close();

      setNotice({
        type: "error",
        title: "Could not prepare attendance report",
        text: error.message || "Please try again.",
      });
    }
  };

  /* =========================================================
     SHARE ATTENDANCE
  ========================================================= */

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
        window.prompt("Copy the attendance report below:", report);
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

  /* =========================================================
     ATTENDANCE VIEW
  ========================================================= */

  if (attendanceGroup) {
    return (
      <div className="gc-attendance-print-area">
        <PageHeader
          title="Group Attendance"
          subtitle="Monthly employee attendance and signature records."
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

        <Feedback
          notice={notice}
          onClose={() => setNotice(null)}
        />

        <section className="gc-stats gc-no-print">
          <div className="gc-stat gc-stat--green">
            <div className="gc-stat-icon">
              <Users />
            </div>

            <div className="gc-stat-body">
              <p className="gc-stat-value">{groupWorkers.length}</p>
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

          <div className="gc-stat gc-stat--mint">
            <div className="gc-stat-icon">
              <PenLine />
            </div>

            <div className="gc-stat-body">
              <p className="gc-stat-value">
                {signatureTotals.signed}/{groupWorkers.length}
              </p>
              <p className="gc-stat-label">Employees signed</p>
            </div>
          </div>
        </section>

        <section className="gc-card gc-group-attendance">
          <div className="gc-attendance-report-heading">
            <span className="gc-report-brand">
              ITINA BELEDIYESI
            </span>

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
                groupWorkers.length === 0 ||
                Boolean(attendanceError)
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
                {groupWorkers.length} employees in {attendanceGroup.name}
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

          <div className="gc-signature-overview gc-no-print">
            <div>
              <span className="gc-signature-overview-icon pending">
                <Clock size={19} />
              </span>

              <div>
                <strong>{signatureTotals.pending}</strong>
                <span>Pending authorization</span>
              </div>
            </div>

            <div>
              <span className="gc-signature-overview-icon authorized">
                <ShieldCheck size={19} />
              </span>

              <div>
                <strong>{signatureTotals.authorized}</strong>
                <span>Awaiting employee signature</span>
              </div>
            </div>

            <div>
              <span className="gc-signature-overview-icon signed">
                <CheckCircle2 size={19} />
              </span>

              <div>
                <strong>{signatureTotals.signed}</strong>
                <span>Signed by employees</span>
              </div>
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
              <strong>{notRecordedCount}</strong>
              <span>Not recorded</span>
            </div>

            <div>
              <strong>{signatureTotals.signed}</strong>
              <span>Signed</span>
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

            <span>
              <PenLine size={16} />
              Monthly signature
            </span>
          </div>

          {attendanceError && (
            <div className="gc-attendance-error" role="alert">
              <strong>Could not load attendance</strong>

              <p>{attendanceError}</p>

              <button
                type="button"
                className="gc-btn gc-btn--ghost gc-btn--sm"
                onClick={loadGroupAttendance}
              >
                <RefreshCw size={15} />
                Try again
              </button>
            </div>
          )}

          {attendanceLoading ? (
            <div className="gc-state">
              <RefreshCw
                className="gc-attendance-spin"
                size={28}
              />

              <p>Loading group attendance...</p>
            </div>
          ) : !attendanceError && groupWorkers.length === 0 ? (
            <div className="gc-state">
              <Users size={30} />
              <p>No employees are assigned to this group.</p>
            </div>
          ) : !attendanceError ? (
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
                            title={date.toLocaleDateString("en-US", {
                              weekday: "long",
                              month: "long",
                              day: "numeric",
                            })}
                          >
                            <span>{day}</span>

                            <small>
                              {date.toLocaleDateString("en-US", {
                                weekday: "short",
                              })}
                            </small>
                          </th>
                        );
                      }
                    )}

                    {/* TOTAL PRESENT IS NOW NEXT TO MONTHLY SIGNATURE */}
                    <th className="gc-total-present-heading">
                      Total Present
                    </th>

                    <th className="gc-signature-heading">
                      Monthly signature
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {groupWorkers.map((worker) => {
                    const signature = signatureByWorker[worker.id];
                    const totalPresent =
                      presentDaysByWorker[worker.id] || 0;

                    return (
                      <tr key={worker.id}>
                        <td
                          className="gc-attendance-employee"
                          data-label="Employee"
                        >
                          <strong
                            className="notranslate"
                            translate="no"
                          >
                            {worker.full_name}
                          </strong>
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
                              attendanceByWorker[worker.id]?.[dateKey];

                            return (
                              <td
                                key={dateKey}
                                className="gc-attendance-cell"
                                title={`${worker.full_name} - ${dateKey}: ${status || "Not recorded"}`}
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

                        {/* TOTAL PRESENT CELL IS IMMEDIATELY BEFORE SIGNATURE */}
                        <td
                          className="gc-total-present-cell"
                          data-label="Total Present"
                        >
                          <strong>{totalPresent}</strong>
                          <small>days</small>
                        </td>

                        <td
                          className="gc-signature-cell"
                          data-label="Monthly signature"
                        >
                          <div className="gc-signature-status-cell">
                            <span
                              className={`gc-signature-badge ${signature?.status || "missing"}`}
                            >
                              {signature?.status === "signed" && (
                                <CheckCircle2 size={13} />
                              )}

                              {signature?.status === "authorized" && (
                                <ShieldCheck size={13} />
                              )}

                              {signature?.status === "pending" && (
                                <Clock size={13} />
                              )}

                              {formatStatus(signature?.status)}
                            </span>

                            {signature?.status === "signed" &&
                              signature.signature_data && (
                                <img
                                  src={signature.signature_data}
                                  alt="Employee signature"
                                  className="gc-signature-image"
                                />
                              )}

                            {signature && (
                              <button
                                type="button"
                                className="gc-btn gc-btn--sm gc-btn--ghost gc-no-print"
                                onClick={() =>
                                  setSelectedSignature({
                                    ...signature,
                                    worker,
                                  })
                                }
                              >
                                <Eye size={14} />
                                Details
                              </button>
                            )}

                            {signature?.status === "authorized" && (
                              <small className="gc-signature-hint">
                                Waiting for employee
                              </small>
                            )}

                            {signature?.status === "pending" && (
                              <small className="gc-signature-hint">
                                Waiting for supervisor
                              </small>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : null}

          <div className="gc-attendance-footnote">
            <span>
              Group:{" "}
              <span className="notranslate" translate="no">
                {attendanceGroup.name}
              </span>
            </span>
            <span>Report month: {monthLabel}</span>
            <span>Month key: {monthKey}</span>
          </div>
        </section>

        {/* SIGNATURE DETAILS MODAL */}

        {selectedSignature && (
          <Modal
            title="Monthly attendance signature"
            onClose={() => setSelectedSignature(null)}
          >
            <div className="gc-signature-detail">
              <div className="gc-signature-detail-person">
                <div>
                  <strong
                    className="notranslate"
                    translate="no"
                  >
                    {selectedSignature.worker.full_name}
                  </strong>

                  <span>
                    Employee code:{" "}
                    {selectedSignature.worker.worker_code || "N/A"}
                  </span>
                </div>

                <span
                  className={`gc-signature-badge ${selectedSignature.status}`}
                >
                  {formatStatus(selectedSignature.status)}
                </span>
              </div>

              <div className="gc-signature-detail-grid">
                <div>
                  <span>Group</span>
                  <strong className="notranslate" translate="no">
                    {attendanceGroup.name}
                  </strong>
                </div>

                <div>
                  <span>Month</span>
                  <strong>{selectedSignature.month_key}</strong>
                </div>

                <div>
                  <span>Authorized at</span>
                  <strong>
                    {formatTimestamp(selectedSignature.authorized_at)}
                  </strong>
                </div>

                <div>
                  <span>Signed at</span>
                  <strong>
                    {formatTimestamp(selectedSignature.signed_at)}
                  </strong>
                </div>
              </div>

              {selectedSignature.status === "signed" &&
              selectedSignature.signature_data ? (
                <div className="gc-signature-detail-image">
                  <p>Employee signature</p>

                  <img
                    src={selectedSignature.signature_data}
                    alt="Employee monthly signature"
                  />

                  <span>
                    <CheckCircle2 size={15} />
                    Signature recorded
                  </span>
                </div>
              ) : (
                <div className="gc-signature-not-signed">
                  <Clock size={25} />

                  <strong>No employee signature yet</strong>

                  <p>
                    {selectedSignature.status === "pending"
                      ? "This record is waiting for supervisor authorization."
                      : "The attendance has been authorized and is waiting for the employee to sign."}
                  </p>
                </div>
              )}

              <div className="gc-form-actions">
                <button
                  type="button"
                  className="gc-btn gc-btn--ghost"
                  onClick={() => setSelectedSignature(null)}
                >
                  <X size={16} />
                  Close
                </button>
              </div>
            </div>
          </Modal>
        )}
      </div>
    );
  }

  /* =========================================================
     LOCATIONS AND GROUPS VIEW
  ========================================================= */

  return (
    <>
      <PageHeader
        title="Locations & Groups"
        subtitle="Organise your workforce by location and manage employee attendance."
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
            <p className="gc-stat-value">{locations.length}</p>
            <p className="gc-stat-label">Locations</p>
          </div>
        </div>

        <div className="gc-stat gc-stat--mint">
          <div className="gc-stat-icon">
            <Layers />
          </div>

          <div className="gc-stat-body">
            <p className="gc-stat-value">{groups.length}</p>
            <p className="gc-stat-label">Groups</p>
          </div>
        </div>

        <div className="gc-stat gc-stat--sage">
          <div className="gc-stat-icon">
            <Users />
          </div>

          <div className="gc-stat-body">
            <p className="gc-stat-value">{supervisors.length}</p>
            <p className="gc-stat-label">Active supervisors</p>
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
              Create your first location, for example Magusa or Lefkosia.
            </p>
          </div>
        </section>
      ) : (
        <div className="gc-location-list">
          {locations.map((location) => {
            const locationGroups = groups.filter(
              (group) => group.location_id === location.id
            );

            const locationWorkers = locationGroups.reduce(
              (total, group) =>
                total + Number(group.workerCount || 0),
              0
            );

            return (
              <section
                className="gc-card gc-location-card"
                key={location.id}
              >
                <div className="gc-card-head">
                  <div className="gc-location-heading">
                    <span className="gc-location-icon">
                      <MapPin size={20} />
                    </span>

                    <div>
                      <h2 className="gc-card-title">
                        {location.name}
                      </h2>

                      <p className="gc-location-meta">
                        {locationGroups.length} groups ·{" "}
                        {locationWorkers} employees
                      </p>
                    </div>
                  </div>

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
                      Delete
                    </button>
                  </div>
                </div>

                {locationGroups.length === 0 ? (
                  <div className="gc-empty-groups">
                    <Layers size={25} />

                    <p>No groups in this location yet.</p>

                    <span>
                      Select Add group to create your first group.
                    </span>
                  </div>
                ) : (
                  <div className="gc-group-cards">
                    {locationGroups.map((group) => {
                      const assignedSupervisor = supervisors.find(
                        (item) => item.id === group.supervisor_id
                      );

                      return (
                        <article
                          className="gc-group-card"
                          key={group.id}
                        >
                          <div className="gc-group-card-top">
                            <div className="gc-group-card-icon">
                              <Users size={22} />
                            </div>

                            <span className="gc-group-card-count">
                              <Users size={14} />
                              {group.workerCount ?? 0} employees
                            </span>
                          </div>

                          <div className="gc-group-card-content">
                            <h3 className="notranslate" translate="no">
                              {group.name}
                            </h3>

                            <p className="gc-group-card-location">
                              <MapPin size={14} />
                              <span className="notranslate" translate="no">
                                {location.name}
                              </span>
                            </p>

                            <div className="gc-group-card-supervisor">
                              <span>Supervisor</span>

                              <strong>
                                {assignedSupervisor?.full_name ? (
                                  <span
                                    className="notranslate"
                                    translate="no"
                                  >
                                    {assignedSupervisor.full_name}
                                  </span>
                                ) : (
                                  "Unassigned"
                                )}
                              </strong>
                            </div>

                            <div className="gc-group-card-controls">
                              <label>Assign supervisor</label>

                              <select
                                className="gc-select"
                                value={group.supervisor_id || ""}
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

                                {supervisors.map((supervisor) => (
                                  <option
                                    key={supervisor.id}
                                    value={supervisor.id}
                                    className="notranslate"
                                    translate="no"
                                  >
                                    {supervisor.full_name}
                                  </option>
                                ))}
                              </select>

                              <label>Move group</label>

                              <select
                                className="gc-select"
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
                            </div>
                          </div>

                          <div className="gc-group-card-actions">
                            <button
                              type="button"
                              className="gc-btn gc-btn--primary"
                              onClick={() =>
                                openGroupAttendance(group)
                              }
                            >
                              <Eye size={16} />
                              View Attendance
                            </button>

                            <button
                              type="button"
                              className="gc-btn gc-btn--danger gc-btn--sm"
                              onClick={() => removeGroup(group)}
                              disabled={saving}
                              title="Delete group"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* CREATE LOCATION MODAL */}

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

      {/* CREATE GROUP MODAL */}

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

            <Field
              label="Location"
              id="group-location"
            >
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
                    className="notranslate"
                    translate="no"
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
                disabled={saving || locations.length === 0}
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
