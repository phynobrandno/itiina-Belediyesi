
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  Download,
  FileDown,
  MapPin,
  Printer,
  RefreshCw,
  Search,
  Users,
  X,
  XCircle,
} from "lucide-react";

import { supabase } from "../lib/supabaseClient";
import "./AdminReports.css";

const PAGE_SIZE = 1000;
const WORKER_BATCH_SIZE = 200;

/* =========================================================
   PROTECT NAMES, EMAILS AND OTHER PERSONAL DATA FROM TRANSLATION
========================================================= */

function ProtectedText({ children, className = "" }) {
  return (
    <span
      translate="no"
      className={`notranslate ${className}`.trim()}
    >
      {children}
    </span>
  );
}

function getCurrentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function getMonthRange(monthValue) {
  const [year, month] = monthValue.split("-").map(Number);
  const lastDay = new Date(year, month, 0).getDate();

  return {
    start: `${year}-${String(month).padStart(2, "0")}-01`,
    end: `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`,
  };
}

function formatMonth(value) {
  if (!value) return "";

  const [year, month] = value.split("-").map(Number);

  return new Date(year, month - 1, 1).toLocaleDateString("en", {
    month: "long",
    year: "numeric",
  });
}

function formatDate(value) {
  if (!value) return "";

  const [year, month, day] = value.split("-").map(Number);

  return new Date(year, month - 1, day).toLocaleDateString("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function normaliseStatus(status) {
  return String(status || "").trim().toLowerCase();
}

function escapeCSV(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character];
  });
}

function downloadCSV(filename, rows) {
  const csv = rows.map((row) => row.map(escapeCSV).join(",")).join("\n");
  const blob = new Blob(["\uFEFF" + csv], {
    type: "text/csv;charset=utf-8;",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);
}

async function fetchAllRows(table, columns, configureQuery) {
  let allRows = [];
  let from = 0;

  while (true) {
    let query = supabase.from(table).select(columns);

    if (configureQuery) {
      query = configureQuery(query);
    }

    const { data, error } = await query.range(
      from,
      from + PAGE_SIZE - 1
    );

    if (error) throw error;

    const rows = data || [];
    allRows = allRows.concat(rows);

    if (rows.length < PAGE_SIZE) break;

    from += PAGE_SIZE;
  }

  return allRows;
}

function getAttendanceSummary(records) {
  const present = records.filter(
    (record) => normaliseStatus(record.status) === "present"
  ).length;

  const absent = records.filter(
    (record) => normaliseStatus(record.status) === "absent"
  ).length;

  return {
    present,
    absent,
    recorded: present + absent,
  };
}

function printContent(title, content) {
  const printWindow = window.open("", "_blank", "width=1000,height=800");

  if (!printWindow) {
    alert("Please allow pop-ups to print this report.");
    return;
  }

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8" />
        <title>${escapeHTML(title)}</title>
        <style>
          body {
            font-family: Arial, sans-serif;
            padding: 30px;
            color: #183629;
          }

          h1, h2, h3 {
            color: #14583e;
          }

          table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 15px;
          }

          th, td {
            border: 1px solid #dce5df;
            padding: 10px;
            text-align: left;
          }

          th {
            background: #edf4ef;
          }

          .present {
            color: #16834a;
            font-weight: bold;
          }

          .absent {
            color: #c0392b;
            font-weight: bold;
          }

          .notranslate {
            translate: no;
          }

          @media print {
            body {
              padding: 0;
            }
          }
        </style>
      </head>
      <body>${content}</body>
    </html>
  `);

  printWindow.document.close();
  printWindow.focus();

  setTimeout(() => printWindow.print(), 300);
}

function buildGroupPrintHTML(group) {
  const employeeRows = group.workers
    .map(
      (worker, index) => `
        <tr>
          <td>${index + 1}</td>
          <td><span translate="no" class="notranslate">${escapeHTML(worker.worker_code || "—")}</span></td>
          <td><span translate="no" class="notranslate">${escapeHTML(worker.full_name || "Unnamed employee")}</span></td>
          <td>${worker.summary.present}</td>
          <td>${worker.summary.absent}</td>
          <td>${worker.summary.recorded}</td>
        </tr>
      `
    )
    .join("");

  return `
    <h1>Grasscut Pro - Attendance Report</h1>
    <h2><span translate="no" class="notranslate">${escapeHTML(group.name)}</span></h2>
    <p>Location: <span translate="no" class="notranslate">${escapeHTML(group.locationName)}</span></p>
    <p>Month: ${formatMonth(group.month)}</p>
    <p>Total employees: ${group.workers.length}</p>
    <table>
      <thead>
        <tr>
          <th>No.</th>
          <th>Employee Code</th>
          <th>Employee Name</th>
          <th>Days Worked</th>
          <th>Days Absent</th>
          <th>Recorded Days</th>
        </tr>
      </thead>
      <tbody>${employeeRows}</tbody>
    </table>
  `;
}

function getCalendarDays(monthValue) {
  const [year, month] = monthValue.split("-").map(Number);
  const firstDay = new Date(year, month - 1, 1);
  const daysInMonth = new Date(year, month, 0).getDate();

  // Monday = 0, Tuesday = 1 ... Sunday = 6
  const mondayOffset = (firstDay.getDay() + 6) % 7;

  const cells = [];

  for (let i = 0; i < mondayOffset; i++) {
    cells.push(null);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    cells.push(day);
  }

  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  return cells;
}

function getDateKey(monthValue, day) {
  return `${monthValue}-${String(day).padStart(2, "0")}`;
}

function AdminReports() {
  const [locations, setLocations] = useState([]);
  const [groups, setGroups] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [attendance, setAttendance] = useState([]);

  const [selectedLocation, setSelectedLocation] = useState("");
  const [month, setMonth] = useState(getCurrentMonth());

  const [searchInput, setSearchInput] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  const [selectedWorker, setSelectedWorker] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadReport = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const [locationRows, groupRows, workerRows] = await Promise.all([
        fetchAllRows("locations", "id, name"),
        fetchAllRows("groups", "id, name, location_id"),
        fetchAllRows("workers", "id, worker_code, full_name, group_id"),
      ]);

      setLocations(locationRows);
      setGroups(groupRows);
      setWorkers(workerRows);

      const { start, end } = getMonthRange(month);
      const workerIds = workerRows.map((worker) => worker.id);

      let attendanceRows = [];

      for (
        let index = 0;
        index < workerIds.length;
        index += WORKER_BATCH_SIZE
      ) {
        const batch = workerIds.slice(
          index,
          index + WORKER_BATCH_SIZE
        );

        const batchRows = await fetchAllRows(
          "attendance",
          "id, worker_id, work_date, status",
          (query) =>
            query
              .in("worker_id", batch)
              .gte("work_date", start)
              .lte("work_date", end)
              .order("work_date", { ascending: true })
        );

        attendanceRows = attendanceRows.concat(batchRows);
      }

      setAttendance(attendanceRows);
    } catch (err) {
      console.error("Admin reports error:", err);
      setError(err.message || "Unable to load attendance report.");
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const locationNameById = useMemo(
    () =>
      new Map(
        locations.map((location) => [location.id, location.name])
      ),
    [locations]
  );

  const attendanceByWorker = useMemo(() => {
    const map = new Map();

    attendance.forEach((record) => {
      if (!map.has(record.worker_id)) {
        map.set(record.worker_id, []);
      }

      map.get(record.worker_id).push(record);
    });

    return map;
  }, [attendance]);

  const groupReports = useMemo(() => {
    return groups.map((group) => {
      const groupWorkers = workers
        .filter((worker) => worker.group_id === group.id)
        .map((worker) => {
          const records = attendanceByWorker.get(worker.id) || [];

          return {
            ...worker,
            records,
            summary: getAttendanceSummary(records),
          };
        });

      return {
        ...group,
        locationName:
          locationNameById.get(group.location_id) || "Unknown location",
        month,
        workers: groupWorkers,
      };
    });
  }, [groups, workers, attendanceByWorker, locationNameById, month]);

  const availableLocations = useMemo(() => {
    const usedLocationIds = new Set(
      groups.map((group) => group.location_id)
    );

    return locations
      .filter((location) => usedLocationIds.has(location.id))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [locations, groups]);

  const selectedLocationName =
    locationNameById.get(selectedLocation) || "";

  const visibleGroups = useMemo(() => {
    if (!selectedLocation) return [];

    const term = searchTerm.trim().toLowerCase();

    return groupReports
      .filter((group) => group.location_id === selectedLocation)
      .map((group) => {
        if (!term || group.name.toLowerCase().includes(term)) {
          return group;
        }

        const matchingWorkers = group.workers.filter((worker) =>
          (worker.full_name || "").toLowerCase().includes(term)
        );

        if (!matchingWorkers.length) return null;

        return {
          ...group,
          workers: matchingWorkers,
        };
      })
      .filter(Boolean);
  }, [groupReports, selectedLocation, searchTerm]);

  const locationEmployeeCount = groupReports
    .filter((group) => group.location_id === selectedLocation)
    .reduce((total, group) => total + group.workers.length, 0);

  const locationGroupCount = groupReports.filter(
    (group) => group.location_id === selectedLocation
  ).length;

  const totalDaysWorked = visibleGroups.reduce(
    (total, group) =>
      total +
      group.workers.reduce(
        (sum, worker) => sum + worker.summary.present,
        0
      ),
    0
  );

  const calendarDays = useMemo(
    () => getCalendarDays(month),
    [month]
  );

  function handleSearch(event) {
    event.preventDefault();
    setSearchTerm(searchInput.trim());
  }

  function clearSearch() {
    setSearchInput("");
    setSearchTerm("");
  }

  function downloadGroup(group) {
    const rows = [
      [
        "Employee Code",
        "Employee Name",
        "Days Worked",
        "Days Absent",
        "Recorded Days",
      ],
      ...group.workers.map((worker) => [
        worker.worker_code || "",
        worker.full_name || "",
        worker.summary.present,
        worker.summary.absent,
        worker.summary.recorded,
      ]),
    ];

    downloadCSV(
      `${group.name.replace(/[^a-z0-9]/gi, "_")}_${month}_attendance.csv`,
      rows
    );
  }

  function downloadAllGroups() {
    const rows = [
      [
        "Location",
        "Group",
        "Employee Code",
        "Employee Name",
        "Days Worked",
        "Days Absent",
        "Recorded Days",
      ],
    ];

    visibleGroups.forEach((group) => {
      group.workers.forEach((worker) => {
        rows.push([
          group.locationName,
          group.name,
          worker.worker_code || "",
          worker.full_name || "",
          worker.summary.present,
          worker.summary.absent,
          worker.summary.recorded,
        ]);
      });
    });

    downloadCSV(
      `${selectedLocationName.replace(/[^a-z0-9]/gi, "_")}_${month}_attendance.csv`,
      rows
    );
  }

  function printAllGroups() {
    const content = visibleGroups
      .map(buildGroupPrintHTML)
      .join("<hr style='margin:35px 0;' />");

    printContent(
      `${selectedLocationName} Attendance Report`,
      content
    );
  }

  function openWorkerAttendance(worker, group) {
    setSelectedWorker({
      ...worker,
      groupName: group.name,
      locationName: group.locationName,
    });
  }

  function downloadWorkerAttendance(worker) {
    const rows = [
      ["Date", "Status"],
      ...worker.records.map((record) => [
        record.work_date,
        normaliseStatus(record.status),
      ]),
    ];

    downloadCSV(
      `${worker.full_name.replace(/[^a-z0-9]/gi, "_")}_${month}.csv`,
      rows
    );
  }

  function printWorkerAttendance(worker) {
    const rows = worker.records
      .map(
        (record) => `
          <tr>
            <td>${formatDate(record.work_date)}</td>
            <td class="${normaliseStatus(record.status)}">
              ${escapeHTML(normaliseStatus(record.status).toUpperCase())}
            </td>
          </tr>
        `
      )
      .join("");

    printContent(
      `${worker.full_name} Attendance`,
      `
        <h1>Employee Attendance Record</h1>
        <h2><span translate="no" class="notranslate">${escapeHTML(worker.full_name)}</span></h2>
        <p>Employee code: <span translate="no" class="notranslate">${escapeHTML(worker.worker_code || "—")}</span></p>
        <p>Group: <span translate="no" class="notranslate">${escapeHTML(worker.groupName)}</span></p>
        <p>Location: <span translate="no" class="notranslate">${escapeHTML(worker.locationName)}</span></p>
        <p>Month: ${formatMonth(month)}</p>
        <p>Days worked: ${worker.summary.present}</p>
        <p>Days absent: ${worker.summary.absent}</p>
        <table>
          <thead><tr><th>Date</th><th>Status</th></tr></thead>
          <tbody>${rows || "<tr><td colspan='2'>No records</td></tr>"}</tbody>
        </table>
      `
    );
  }

  return (
    <main className="admin-reports-page">
      <div className="admin-reports-heading">
        <div>
          <span className="admin-reports-eyebrow">
            GRASSCUT PRO / ADMINISTRATION
          </span>

          <h1>Attendance Reports</h1>

          <p>
            Select a location to view its groups and employee attendance.
          </p>
        </div>

        <button
          type="button"
          className="report-refresh-button"
          onClick={loadReport}
          disabled={loading}
        >
          <RefreshCw size={17} />
          Refresh
        </button>
      </div>

      <section className="report-location-selector">
        <div className="report-location-title">
          <MapPin size={20} />

          <div>
            <h2>Select a location</h2>
            <p>
              Choose a location to open its groups and attendance report.
            </p>
          </div>
        </div>

        <select
          value={selectedLocation}
          onChange={(event) => {
            setSelectedLocation(event.target.value);
            clearSearch();
          }}
          disabled={loading}
          aria-label="Select group location"
        >
          <option value="">Choose a location...</option>

          {availableLocations.map((location) => (
            <option
              key={location.id}
              value={location.id}
              translate="no"
              className="notranslate"
            >
              {location.name}
            </option>
          ))}
        </select>
      </section>

      {error && (
        <div className="report-error">
          <XCircle size={18} />
          <span>{error}</span>

          <button type="button" onClick={loadReport}>
            Try again
          </button>
        </div>
      )}

      {loading && (
        <div className="report-loading">
          <RefreshCw size={24} className="report-spinning" />
          <p>Loading locations, groups and attendance...</p>
        </div>
      )}

      {!loading && !error && availableLocations.length === 0 && (
        <div className="report-empty">
          <MapPin size={30} />
          <h3>No locations found</h3>
          <p>Create a location and assign groups to it first.</p>
        </div>
      )}

      {!loading && !error && !selectedLocation && availableLocations.length > 0 && (
        <div className="report-location-prompt">
          <MapPin size={34} />
          <h2>Select a location to continue</h2>
          <p>
            Your groups and their attendance records will appear here after
            you select a location above.
          </p>
        </div>
      )}

      {!loading && !error && selectedLocation && (
        <>
          <section className="report-selected-location">
            <div>
              <span className="report-section-eyebrow">
                SELECTED LOCATION
              </span>

              <h2>
                <MapPin size={22} />
                <ProtectedText>{selectedLocationName}</ProtectedText>
              </h2>

              <p>{formatMonth(month)} attendance report</p>
            </div>

            <div className="report-month-control">
              <label htmlFor="report-month">
                <CalendarDays size={16} />
                Report month
              </label>

              <input
                id="report-month"
                type="month"
                value={month}
                onChange={(event) => setMonth(event.target.value)}
              />
            </div>
          </section>

          <section className="report-search-section">
            <form className="report-search-form" onSubmit={handleSearch}>
              <div className="report-search-input-wrap">
                <Search size={19} />

                <input
                  type="search"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Search group or employee name..."
                  aria-label="Search groups or employees"
                />

                {searchInput && (
                  <button
                    type="button"
                    className="report-search-clear"
                    onClick={clearSearch}
                    aria-label="Clear search"
                  >
                    <X size={17} />
                  </button>
                )}
              </div>

              <button type="submit" className="report-search-button">
                <Search size={17} />
                Search
              </button>
            </form>

            <div className="report-search-note">
              Search by group name or employee name in this location.
            </div>
          </section>

          <section className="report-summary-grid">
            <article className="report-summary-card">
              <div className="report-summary-icon">
                <Users size={21} />
              </div>

              <div>
                <span>Employees</span>
                <strong>{locationEmployeeCount}</strong>
              </div>
            </article>

            <article className="report-summary-card">
              <div className="report-summary-icon">
                <MapPin size={21} />
              </div>

              <div>
                <span>Groups</span>
                <strong>{locationGroupCount}</strong>
              </div>
            </article>

            <article className="report-summary-card">
              <div className="report-summary-icon">
                <CheckCircle2 size={21} />
              </div>

              <div>
                <span>Days Worked</span>
                <strong>{totalDaysWorked}</strong>
              </div>
            </article>
          </section>

          <div className="report-main-actions">
            <div>
              <h2>
                Groups at <ProtectedText>{selectedLocationName}</ProtectedText>
              </h2>

              <p>
                {visibleGroups.length} matching group
                {visibleGroups.length === 1 ? "" : "s"}
              </p>
            </div>

            <div className="report-main-action-buttons">
              <button
                type="button"
                onClick={printAllGroups}
                disabled={!visibleGroups.length}
              >
                <Printer size={16} />
                Print All
              </button>

              <button
                type="button"
                onClick={downloadAllGroups}
                disabled={!visibleGroups.length}
              >
                <Download size={16} />
                Download All
              </button>
            </div>
          </div>

          {visibleGroups.length === 0 ? (
            <div className="report-empty">
              <Search size={30} />
              <h3>No matching groups or employees</h3>
              <p>
                Try another name or clear the search to see all groups at this
                location.
              </p>

              {searchTerm && (
                <button type="button" onClick={clearSearch}>
                  Clear search
                </button>
              )}
            </div>
          ) : (
            <div className="report-groups-list">
              {visibleGroups.map((group) => (
                <section className="report-group-card" key={group.id}>
                  <div className="report-group-heading">
                    <div className="report-group-title">
                      <div className="report-group-icon">
                        <Users size={20} />
                      </div>

                      <div>
                        <span>GROUP</span>

                        <h3>
                          <ProtectedText>{group.name}</ProtectedText>
                        </h3>

                        <p>
                          <MapPin size={14} />
                          <ProtectedText>{group.locationName}</ProtectedText>
                        </p>
                      </div>
                    </div>

                    <div className="report-group-actions">
                      <button
                        type="button"
                        onClick={() =>
                          printContent(
                            `${group.name} Attendance`,
                            buildGroupPrintHTML(group)
                          )
                        }
                      >
                        <Printer size={16} />
                        Print Group
                      </button>

                      <button
                        type="button"
                        onClick={() => downloadGroup(group)}
                      >
                        <FileDown size={16} />
                        Download Group
                      </button>
                    </div>
                  </div>

                  <div className="report-group-count">
                    <Users size={16} />
                    {group.workers.length} employee
                    {group.workers.length === 1 ? "" : "s"}
                  </div>

                  {group.workers.length === 0 ? (
                    <div className="report-no-employees">
                      No employees assigned to this group.
                    </div>
                  ) : (
                    <div className="report-table-wrapper">
                      <table className="report-table">
                        <thead>
                          <tr>
                            <th>No.</th>
                            <th>Employee Code</th>
                            <th>Employee Name</th>
                            <th>Days Worked</th>
                            <th>Action</th>
                          </tr>
                        </thead>

                        <tbody>
                          {group.workers.map((worker, index) => (
                            <tr key={worker.id}>
                              <td>{index + 1}</td>

                              <td>
                                <ProtectedText>
                                  {worker.worker_code || "—"}
                                </ProtectedText>
                              </td>

                              <td className="report-employee-name">
                                {worker.full_name ? (
                                  <ProtectedText>
                                    {worker.full_name}
                                  </ProtectedText>
                                ) : (
                                  "Unnamed employee"
                                )}
                              </td>

                              <td>
                                <span className="report-days-worked">
                                  <CheckCircle2 size={15} />
                                  {worker.summary.present}
                                </span>
                              </td>

                              <td>
                                <button
                                  type="button"
                                  className="report-view-button"
                                  onClick={() =>
                                    openWorkerAttendance(worker, group)
                                  }
                                >
                                  View Attendance
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              ))}
            </div>
          )}
        </>
      )}

      {/* EMPLOYEE MONTHLY CALENDAR MODAL */}

      {selectedWorker && (
        <div
          className="report-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedWorker(null);
            }
          }}
        >
          <section
            className="report-worker-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-worker-modal-title"
          >
            <div className="report-worker-modal-heading">
              <div>
                <span>FULL ATTENDANCE RECORD</span>

                <h2 id="report-worker-modal-title">
                  <ProtectedText>{selectedWorker.full_name}</ProtectedText>
                </h2>

                <p>
                  <ProtectedText>
                    {selectedWorker.worker_code || "No employee code"}
                  </ProtectedText>
                  {" · "}
                  <ProtectedText>{selectedWorker.groupName}</ProtectedText>
                </p>

                <p>
                  <ProtectedText>{selectedWorker.locationName}</ProtectedText>
                </p>
              </div>

              <button
                type="button"
                className="report-modal-close"
                onClick={() => setSelectedWorker(null)}
                aria-label="Close attendance record"
              >
                <X size={21} />
              </button>
            </div>

            <div className="report-worker-month">
              <CalendarDays size={18} />
              <strong>{formatMonth(month)}</strong>
            </div>

            <div className="report-worker-stats">
              <div className="worker-stat-present">
                <span>Days Worked</span>
                <strong>{selectedWorker.summary.present}</strong>
              </div>

              <div className="worker-stat-absent">
                <span>Days Not Worked</span>
                <strong>{selectedWorker.summary.absent}</strong>
              </div>

              <div>
                <span>Recorded Days</span>
                <strong>{selectedWorker.summary.recorded}</strong>
              </div>
            </div>

            <div className="report-calendar-heading">
              <div>
                <h3>Monthly Attendance Calendar</h3>
                <p>Green tick means worked. Red cross means absent.</p>
              </div>
            </div>

            <div className="report-calendar">
              <div className="report-calendar-weekdays">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(
                  (day) => (
                    <div key={day}>{day}</div>
                  )
                )}
              </div>

              <div className="report-calendar-grid">
                {calendarDays.map((day, index) => {
                  if (!day) {
                    return (
                      <div
                        className="report-calendar-cell report-calendar-blank"
                        key={`blank-${index}`}
                      />
                    );
                  }

                  const dateKey = getDateKey(month, day);

                  const record = selectedWorker.records.find(
                    (item) => item.work_date === dateKey
                  );

                  const status = record
                    ? normaliseStatus(record.status)
                    : "";

                  return (
                    <div
                      className={`report-calendar-cell ${
                        status === "present"
                          ? "calendar-day-present"
                          : status === "absent"
                            ? "calendar-day-absent"
                            : "calendar-day-unrecorded"
                      }`}
                      key={dateKey}
                    >
                      <span className="report-calendar-date">{day}</span>

                      {status === "present" ? (
                        <CheckCircle2
                          className="calendar-status-icon"
                          size={21}
                        />
                      ) : status === "absent" ? (
                        <XCircle
                          className="calendar-status-icon"
                          size={21}
                        />
                      ) : (
                        <span className="calendar-no-record">—</span>
                      )}

                      <span className="calendar-status-label">
                        {status === "present"
                          ? "Worked"
                          : status === "absent"
                            ? "Absent"
                            : "No record"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="report-calendar-legend">
              <div>
                <CheckCircle2 size={17} />
                <span>Present / Worked</span>
              </div>

              <div>
                <XCircle size={17} />
                <span>Absent / Not worked</span>
              </div>

              <div>
                <span className="legend-no-record">—</span>
                <span>No attendance record</span>
              </div>
            </div>

            <div className="report-worker-record-heading">
              <h3>Recorded Attendance Details</h3>
              <span>{selectedWorker.records.length} records</span>
            </div>

            {selectedWorker.records.length === 0 ? (
              <div className="report-worker-empty">
                <Clock3 size={27} />
                <p>No attendance records found for this month.</p>
              </div>
            ) : (
              <div className="report-worker-record-list">
                {selectedWorker.records.map((record) => {
                  const status = normaliseStatus(record.status);
                  const isPresent = status === "present";

                  return (
                    <div className="report-worker-record" key={record.id}>
                      <div className="report-worker-record-date">
                        <CalendarDays size={17} />
                        <span>{formatDate(record.work_date)}</span>
                      </div>

                      <span
                        className={
                          isPresent
                            ? "report-status report-status-present"
                            : "report-status report-status-absent"
                        }
                      >
                        {isPresent ? (
                          <CheckCircle2 size={15} />
                        ) : (
                          <XCircle size={15} />
                        )}
                        {status || "Unknown"}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="report-worker-modal-actions">
              <button
                type="button"
                onClick={() => printWorkerAttendance(selectedWorker)}
              >
                <Printer size={16} />
                Print Record
              </button>

              <button
                type="button"
                onClick={() => downloadWorkerAttendance(selectedWorker)}
              >
                <Download size={16} />
                Download Record
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

export default AdminReports;
