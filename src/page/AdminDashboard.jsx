
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import {
  UserCog,
  Users,
  HardHat,
  Plus,
  UserPlus,
  Link2,
  BarChart3,
  Download,
  CheckCircle2,
  XCircle,
  CalendarDays,
  RefreshCw,
  MapPin,
  ClipboardCheck,
  AlertCircle,
  X,
  Eye,
  Layers,
} from "lucide-react";

import { supabase } from "../lib/supabaseClient";

import AdminSidebar from "../component/AdminSidebar";
import AdminHeader from "../component/AdminHeader";
import AdminFooter from "../component/AdminFooter";

import AdminSupervisors from "./AdminSupervisors";
import AdminGroups from "./AdminGroups";
import AdminAttendance from "./AdminAttendance";
import AdminAttendanceHistory from "./AdminAttendanceHistory";
import AdminApprovals from "./AdminApprovals";
import AdminReports from "./AdminReports";
import AdminSettings from "./AdminSettings";

import "./AdminDashboard.css";
import "./AdminPages.css";

// =====================================================
// DATE UTILITIES
// =====================================================

const getLocalDate = () => {
  const date = new Date();

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const getMonthStart = (month) => `${month}-01`;

const getNextMonthStart = (month) => {
  const [year, monthNumber] = month.split("-").map(Number);
  const date = new Date(year, monthNumber, 1);

  return `${date.getFullYear()}-${String(
    date.getMonth() + 1
  ).padStart(2, "0")}-01`;
};

const formatMonth = (month) => {
  if (!month) return "";

  const [year, monthNumber] = month.split("-").map(Number);

  return new Date(
    year,
    monthNumber - 1,
    1
  ).toLocaleDateString("en-GB", {
    month: "short",
    year: "numeric",
  });
};

const formatDate = (date) => {
  if (!date) return "Not available";

  return new Date(`${date}T00:00:00`).toLocaleDateString(
    "en-GB",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }
  );
};

// =====================================================
// EMPTY DASHBOARD
// =====================================================

const EMPTY_DASHBOARD = {
  supervisors: [],
  groups: [],
  workers: [],
  presentToday: 0,
  absentToday: 0,
  monthPresent: 0,
  monthAbsent: 0,
};

// =====================================================
// DASHBOARD DATA
// =====================================================

async function fetchAdminDashboard(month, today) {
  const monthStart = getMonthStart(month);
  const nextMonthStart = getNextMonthStart(month);

  const [
    supervisorsResult,
    groupsResult,
    workersResult,
    todayAttendanceResult,
    monthPresentResult,
    monthAbsentResult,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, role")
      .ilike("role", "supervisor"),

    supabase
      .from("groups")
      .select("id, name, supervisor_id, location_id"),

    supabase
      .from("workers")
      .select("id, group_id"),

    supabase
      .from("attendance")
      .select("worker_id, status")
      .eq("work_date", today),

    supabase
      .from("attendance")
      .select("id", {
        count: "exact",
        head: true,
      })
      .eq("status", "present")
      .gte("work_date", monthStart)
      .lt("work_date", nextMonthStart),

    supabase
      .from("attendance")
      .select("id", {
        count: "exact",
        head: true,
      })
      .eq("status", "absent")
      .gte("work_date", monthStart)
      .lt("work_date", nextMonthStart),
  ]);

  const results = [
    supervisorsResult,
    groupsResult,
    workersResult,
    todayAttendanceResult,
    monthPresentResult,
    monthAbsentResult,
  ];

  const failed = results.find((result) => result.error);

  if (failed?.error) {
    throw failed.error;
  }

  const supervisors = supervisorsResult.data || [];
  const groups = groupsResult.data || [];
  const workers = workersResult.data || [];
  const todayAttendance = todayAttendanceResult.data || [];

  const supervisorMap = new Map(
    supervisors.map((person) => [
      person.id,
      person.full_name,
    ])
  );

  const workerGroupMap = new Map();
  const workerCounts = new Map();

  for (const worker of workers) {
    workerGroupMap.set(worker.id, worker.group_id);

    if (worker.group_id) {
      workerCounts.set(
        worker.group_id,
        (workerCounts.get(worker.group_id) || 0) + 1
      );
    }
  }

  let presentToday = 0;
  let absentToday = 0;

  const groupPresentCounts = new Map();

  for (const record of todayAttendance) {
    const status = String(record.status || "").toLowerCase();

    if (status === "present") {
      presentToday++;

      const groupId = workerGroupMap.get(record.worker_id);

      if (groupId) {
        groupPresentCounts.set(
          groupId,
          (groupPresentCounts.get(groupId) || 0) + 1
        );
      }
    }

    if (status === "absent") {
      absentToday++;
    }
  }

  const groupsWithDetails = groups.map((group) => ({
    ...group,

    supervisor:
      supervisorMap.get(group.supervisor_id) || null,

    workers: workerCounts.get(group.id) || 0,

    presentToday:
      groupPresentCounts.get(group.id) || 0,
  }));

  return {
    supervisors,
    groups: groupsWithDetails,
    workers,
    presentToday,
    absentToday,
    monthPresent: monthPresentResult.count || 0,
    monthAbsent: monthAbsentResult.count || 0,
  };
}

// =====================================================
// STAT CARD
// =====================================================

function StatCard({ icon: Icon, value, label, tint, note }) {
  return (
    <div className={`gc-stat gc-stat--${tint}`}>
      <div className="gc-stat-icon">
        <Icon size={22} />
      </div>

      <div className="gc-stat-body">
        <p className="gc-stat-value">{value}</p>

        <p className="gc-stat-label">
          {label}
          {note && <small> {note}</small>}
        </p>
      </div>
    </div>
  );
}

// =====================================================
// QUICK ACTION
// =====================================================

function QuickAction({ to, icon: Icon, children, primary }) {
  return (
    <Link
      to={to}
      className={`gc-btn ${
        primary ? "gc-btn--primary" : "gc-btn--ghost"
      }`}
    >
      <Icon size={17} />
      {children}
    </Link>
  );
}

// =====================================================
// GROUP DIRECTORY POPUP
// =====================================================

function GroupDirectoryModal({ groups, onClose }) {
  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [onClose]);

  return (
    <div
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "rgba(10, 30, 20, 0.55)",
        backdropFilter: "blur(5px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "20px",
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="gc-group-directory-title"
        style={{
          width: "100%",
          maxWidth: "720px",
          maxHeight: "85vh",
          overflow: "hidden",
          background: "#ffffff",
          borderRadius: "20px",
          boxShadow: "0 25px 80px rgba(0,0,0,0.2)",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* POPUP HEADER */}

        <div
          style={{
            padding: "22px 24px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottom: "1px solid #e8eee9",
            gap: "15px",
          }}
        >
          <div style={{ display: "flex", gap: "13px", alignItems: "center" }}>
            <div
              style={{
                width: "44px",
                height: "44px",
                borderRadius: "13px",
                background: "#e8f4ec",
                color: "#17613e",
                display: "grid",
                placeItems: "center",
                flexShrink: 0,
              }}
            >
              <Layers size={23} />
            </div>

            <div>
              <h2
                id="gc-group-directory-title"
                style={{
                  margin: 0,
                  fontSize: "19px",
                  color: "#173d2b",
                }}
              >
                Group Directory
              </h2>

              <p
                style={{
                  margin: "5px 0 0",
                  color: "#829087",
                  fontSize: "13px",
                }}
              >
                {groups.length} registered groups
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close group directory"
            style={{
              width: "38px",
              height: "38px",
              border: "1px solid #e5ebe6",
              borderRadius: "10px",
              background: "#fff",
              color: "#52645a",
              display: "grid",
              placeItems: "center",
              cursor: "pointer",
              flexShrink: 0,
            }}
          >
            <X size={19} />
          </button>
        </div>

        {/* GROUP LIST */}

        <div
          style={{
            padding: "20px 24px",
            overflowY: "auto",
          }}
        >
          {groups.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                padding: "45px 15px",
                color: "#829087",
              }}
            >
              <Users
                size={35}
                style={{ marginBottom: "12px", color: "#a9b9ae" }}
              />

              <h3 style={{ margin: "0 0 7px", color: "#294d39" }}>
                No groups yet
              </h3>

              <p style={{ margin: 0, fontSize: "13px" }}>
                Create your first group to see it here.
              </p>
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
                gap: "13px",
              }}
            >
              {groups.map((group) => (
                <div
                  key={group.id}
                  style={{
                    border: "1px solid #e5eee7",
                    borderRadius: "14px",
                    padding: "17px",
                    background: "#fbfdfb",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      justifyContent: "space-between",
                      gap: "10px",
                    }}
                  >
                    <div style={{ display: "flex", gap: "10px" }}>
                      <div
                        style={{
                          width: "36px",
                          height: "36px",
                          borderRadius: "10px",
                          background: "#e8f4ec",
                          color: "#17613e",
                          display: "grid",
                          placeItems: "center",
                          flexShrink: 0,
                        }}
                      >
                        <Users size={18} />
                      </div>

                      <div>
                        <h3
                          style={{
                            margin: "2px 0 5px",
                            fontSize: "15px",
                            color: "#19442f",
                          }}
                        >
                          <span className="notranslate" translate="no">
                            {group.name}
                          </span>
                        </h3>

                        <span
                          style={{
                            fontSize: "12px",
                            color: "#849188",
                          }}
                        >
                          {group.supervisor || "No supervisor assigned"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: "9px",
                      marginTop: "17px",
                    }}
                  >
                    <div
                      style={{
                        background: "#f0f5f1",
                        borderRadius: "9px",
                        padding: "10px",
                      }}
                    >
                      <span
                        style={{
                          display: "block",
                          fontSize: "11px",
                          color: "#849188",
                        }}
                      >
                        Employees
                      </span>

                      <strong
                        style={{
                          display: "block",
                          marginTop: "3px",
                          fontSize: "18px",
                          color: "#19442f",
                        }}
                      >
                        {group.workers}
                      </strong>
                    </div>

                    <div
                      style={{
                        background: "#edf7ef",
                        borderRadius: "9px",
                        padding: "10px",
                      }}
                    >
                      <span
                        style={{
                          display: "block",
                          fontSize: "11px",
                          color: "#849188",
                        }}
                      >
                        Present today
                      </span>

                      <strong
                        style={{
                          display: "block",
                          marginTop: "3px",
                          fontSize: "18px",
                          color: "#168047",
                        }}
                      >
                        {group.presentToday}
                      </strong>
                    </div>
                  </div>

                  <Link
                    to="/admin?page=groups"
                    onClick={onClose}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "7px",
                      width: "100%",
                      marginTop: "13px",
                      padding: "10px",
                      borderRadius: "9px",
                      background: "#17613e",
                      color: "#fff",
                      textDecoration: "none",
                      fontSize: "13px",
                      fontWeight: 600,
                    }}
                  >
                    <Eye size={15} />
                    Manage group
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* POPUP FOOTER */}

        <div
          style={{
            padding: "15px 24px",
            borderTop: "1px solid #e8eee9",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "12px",
            flexWrap: "wrap",
          }}
        >
          <span style={{ fontSize: "12px", color: "#849188" }}>
            Group information from your database
          </span>

          <Link
            to="/admin?page=groups"
            onClick={onClose}
            className="gc-btn gc-btn--primary"
          >
            <Layers size={16} />
            Manage all groups
          </Link>
        </div>
      </div>
    </div>
  );
}

// =====================================================
// ADMIN HOME
// =====================================================

function AdminHome({ month }) {
  const today = getLocalDate();

  const [groupsModalOpen, setGroupsModalOpen] = useState(false);

  const {
    data,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery({
    queryKey: ["admin-dashboard", month, today],

    queryFn: () => fetchAdminDashboard(month, today),

    staleTime: 60 * 1000,

    gcTime: 5 * 60 * 1000,

    retry: 1,

    refetchOnWindowFocus: false,
  });

  const dashboard = data || EMPTY_DASHBOARD;

  const attendanceRate = useMemo(() => {
    const total =
      dashboard.monthPresent + dashboard.monthAbsent;

    if (!total) return 0;

    return Math.round(
      (dashboard.monthPresent / total) * 100
    );
  }, [
    dashboard.monthPresent,
    dashboard.monthAbsent,
  ]);

  if (isLoading) {
    return (
      <div className="gc-home-loading">
        <RefreshCw className="gc-home-spin" size={27} />
        <p>Loading administration dashboard...</p>
      </div>
    );
  }

  return (
    <>
      {/* DASHBOARD HEADING */}

      <div className="gc-home-heading">
        <div>
          <span className="gc-home-eyebrow">
            ITINA BELEDIYESI / OVERVIEW
          </span>

          <h1>Dashboard Overview</h1>

          <p>
            Monitor your workforce, groups, supervisors and attendance.
          </p>
        </div>

        <button
          type="button"
          className="gc-home-refresh"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          <RefreshCw
            size={16}
            className={isFetching ? "gc-home-spin" : ""}
          />

          {isFetching ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {/* ERROR */}

      {error && (
        <div className="gc-home-error">
          <AlertCircle size={18} />
          <span>
            {error.message || "Unable to load dashboard information."}
          </span>
        </div>
      )}

      {/* STATISTICS */}

      <section className="gc-stats">
        <StatCard
          icon={UserCog}
          value={dashboard.supervisors.length}
          label="Supervisors"
          tint="green"
        />

        <StatCard
          icon={Users}
          value={dashboard.groups.length}
          label="Groups"
          tint="mint"
        />

        <StatCard
          icon={HardHat}
          value={dashboard.workers.length}
          label="Workers"
          note="(all groups)"
          tint="sage"
        />
      </section>

      {/* ATTENDANCE SUMMARY */}

      <section className="gc-home-attendance">
        <div className="gc-home-section-heading">
          <div>
            <span>ATTENDANCE MONITORING</span>

            <h2>Attendance Overview</h2>

            <p>
              {formatMonth(month)} attendance statistics.
            </p>
          </div>

          <div className="gc-home-month">
            <CalendarDays size={16} />
            {formatMonth(month)}
          </div>
        </div>

        <div className="gc-home-attendance-grid">
          <div className="gc-home-attendance-card">
            <span>Present Today</span>

            <strong className="present">
              {dashboard.presentToday}
            </strong>

            <small>Employees recorded present</small>
          </div>

          <div className="gc-home-attendance-card">
            <span>Absent Today</span>

            <strong className="absent">
              {dashboard.absentToday}
            </strong>

            <small>Employees recorded absent</small>
          </div>

          <div className="gc-home-attendance-card">
            <span>Monthly Present</span>

            <strong className="present">
              {dashboard.monthPresent}
            </strong>

            <small>Present attendance entries</small>
          </div>

          <div className="gc-home-attendance-card">
            <span>Monthly Absent</span>

            <strong className="absent">
              {dashboard.monthAbsent}
            </strong>

            <small>Absent attendance entries</small>
          </div>
        </div>

        <div className="gc-home-rate">
          <div>
            <strong>Monthly attendance rate</strong>
            <span>{attendanceRate}%</span>
          </div>

          <div className="gc-home-rate-track">
            <div
              style={{
                width: `${attendanceRate}%`,
              }}
            />
          </div>
        </div>
      </section>

      {/* GROUPS AND QUICK ACTIONS */}

      <div className="gc-grid">
        {/* LEFT COLUMN */}

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "20px",
            minWidth: 0,
          }}
        >
          {/* EXISTING GROUPS OVERVIEW */}

          <section className="gc-card">
            <div className="gc-card-head">
              <h2 className="gc-card-title">
                <Users />
                Groups overview
              </h2>

              <Link
                to="/admin?page=groups&new=1"
                className="gc-btn gc-btn--primary"
              >
                <Plus />
                Create group
              </Link>
            </div>

            <div className="gc-table-wrap">
              <table className="gc-table">
                <thead>
                  <tr>
                    <th>Group</th>
                    <th>Supervisor</th>
                    <th className="gc-center">Workers</th>
                    <th className="gc-center">Present today</th>
                    <th className="gc-right">Action</th>
                  </tr>
                </thead>

                <tbody>
                  {dashboard.groups.map((group) => (
                    <tr key={group.id}>
                      <td
                        data-label="Group"
                        className="gc-group-name"
                      >
                        <span className="notranslate" translate="no">
                          {group.name}
                        </span>
                      </td>

                      <td data-label="Supervisor">
                        {group.supervisor ? (
                          <span
                            className="notranslate"
                            translate="no"
                          >
                            {group.supervisor}
                          </span>
                        ) : (
                          <span className="gc-badge">
                            Unassigned
                          </span>
                        )}
                      </td>

                      <td
                        data-label="Workers"
                        className="gc-center"
                      >
                        {group.workers}
                      </td>

                      <td
                        data-label="Present today"
                        className="gc-center"
                      >
                        {group.supervisor
                          ? `${group.presentToday} / ${group.workers}`
                          : "–"}
                      </td>

                      <td
                        data-label="Action"
                        className="gc-right"
                      >
                        <Link
                          to="/admin?page=groups"
                          className="gc-link-btn"
                        >
                          View
                        </Link>
                      </td>
                    </tr>
                  ))}

                  {dashboard.groups.length === 0 && (
                    <tr>
                      <td colSpan="5">
                        <div className="gc-home-empty">
                          No groups have been created yet.
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* NEW GROUP DIRECTORY CARD */}

          <section
            className="gc-card"
            style={{
              padding: "23px",
              overflow: "hidden",
              position: "relative",
              background:
                "linear-gradient(135deg, #ffffff 0%, #f0f7f1 100%)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "15px",
                flexWrap: "wrap",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "13px",
                }}
              >
                <div
                  style={{
                    width: "48px",
                    height: "48px",
                    borderRadius: "14px",
                    background: "#e4f2e8",
                    color: "#17613e",
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  <Layers size={24} />
                </div>

                <div>
                  <h2
                    style={{
                      margin: 0,
                      fontSize: "17px",
                      color: "#19442f",
                    }}
                  >
                    Group Directory
                  </h2>

                  <p
                    style={{
                      margin: "5px 0 0",
                      fontSize: "13px",
                      color: "#849188",
                    }}
                  >
                    View and access all registered groups.
                  </p>
                </div>
              </div>

              <span
                style={{
                  padding: "7px 12px",
                  borderRadius: "20px",
                  background: "#e6f3e9",
                  color: "#17613e",
                  fontSize: "12px",
                  fontWeight: 700,
                }}
              >
                {dashboard.groups.length} Groups
              </span>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "15px",
                flexWrap: "wrap",
                marginTop: "22px",
                paddingTop: "17px",
                borderTop: "1px solid #e3ece5",
              }}
            >
              <div>
                <strong
                  style={{
                    display: "block",
                    color: "#294d39",
                    fontSize: "14px",
                  }}
                >
                  All your groups in one place
                </strong>

                <span
                  style={{
                    display: "block",
                    marginTop: "5px",
                    fontSize: "12px",
                    color: "#849188",
                  }}
                >
                  Open the directory to see group details.
                </span>
              </div>

              <button
                type="button"
                onClick={() => setGroupsModalOpen(true)}
                className="gc-btn gc-btn--primary"
                style={{
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "9px",
                }}
              >
                <Eye size={17} />
                View all groups
              </button>
            </div>
          </section>
        </div>

        {/* SIDE COLUMN */}

        <div className="gc-side">
          <section className="gc-card gc-card-pad">
            <h2 className="gc-card-title">
              Quick actions
            </h2>

            <div className="gc-actions">
              <QuickAction
                to="/admin?page=supervisors&new=1"
                icon={UserPlus}
                primary
              >
                Assign supervisor
              </QuickAction>

              <QuickAction
                to="/admin?page=groups&new=1"
                icon={Plus}
              >
                Create group
              </QuickAction>

              <QuickAction
                to="/admin?page=groups"
                icon={Link2}
              >
                Manage groups
              </QuickAction>

              <QuickAction
                to="/admin?page=reports"
                icon={BarChart3}
              >
                View reports
              </QuickAction>

              <QuickAction
                to="/admin?page=reports"
                icon={Download}
              >
                Export data
              </QuickAction>
            </div>
          </section>

          {/* ATTENDANCE ACTIVITY */}

          <section className="gc-card gc-card-pad">
            <h2 className="gc-card-title">
              <ClipboardCheck size={19} />
              Attendance activity
            </h2>

            <p className="gc-home-activity-text">
              Attendance recorded by supervisors is automatically
              available in the attendance records page.
            </p>

            <div className="gc-home-activity-stats">
              <div>
                <CheckCircle2 size={17} />
                <span>Present</span>
                <strong>{dashboard.monthPresent}</strong>
              </div>

              <div>
                <XCircle size={17} />
                <span>Absent</span>
                <strong>{dashboard.monthAbsent}</strong>
              </div>
            </div>

            <Link
              to="/admin?page=approvals"
              className="gc-home-view-attendance"
            >
              View attendance records
              <ClipboardCheck size={16} />
            </Link>
          </section>
        </div>
      </div>

      {/* GROUP DIRECTORY POPUP */}

      {groupsModalOpen && (
        <GroupDirectoryModal
          groups={dashboard.groups}
          onClose={() => setGroupsModalOpen(false)}
        />
      )}

      {/* FOOTER INFORMATION */}

      <div className="gc-home-bottom">
        <div>
          <MapPin size={16} />
          <span>
            {dashboard.groups.length} registered groups
          </span>
        </div>

        <div>
          <Users size={16} />
          <span>
            {dashboard.workers.length} registered employees
          </span>
        </div>

        <div>
          <CalendarDays size={16} />
          <span>{formatDate(today)}</span>
        </div>
      </div>
    </>
  );
}

// =====================================================
// ADMIN PAGES
// =====================================================

const PAGES = {
  dashboard: AdminHome,
  supervisors: AdminSupervisors,
  groups: AdminGroups,
  attendance: AdminAttendance,
  "attendance-history": AdminAttendanceHistory,
  approvals: AdminApprovals,
  reports: AdminReports,
  settings: AdminSettings,
};

// =====================================================
// ADMIN DASHBOARD LAYOUT
// =====================================================

export default function AdminDashboard() {
  const [params] = useSearchParams();
  const navigate = useNavigate();

  const requested = params.get("page");

  const page = Object.hasOwn(PAGES, requested)
    ? requested
    : "dashboard";

  const Page = PAGES[page];

  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [month, setMonth] = useState(() => {
    const date = new Date();

    return `${date.getFullYear()}-${String(
      date.getMonth() + 1
    ).padStart(2, "0")}`;
  });

  const [profile, setProfile] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // =====================================================
  // AUTHENTICATED ADMIN
  // =====================================================

  useEffect(() => {
    let active = true;

    const loadAdmin = async () => {
      try {
        const {
          data: { user: currentUser },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;

        if (!currentUser) {
          navigate("/admin/Login", { replace: true });
          return;
        }

        if (!active) return;

        setUser(currentUser);

        const fallback = {
          id: currentUser.id,
          email: currentUser.email,
          role: "admin",
          full_name:
            currentUser.user_metadata?.full_name || "Admin",
        };

        try {
          const { data: fetchedProfile, error } = await supabase
            .from("profiles")
            .select(
              "id, full_name, email, phone, role, active"
            )
            .eq("id", currentUser.id)
            .maybeSingle();

          if (error) throw error;

          if (!active) return;

          const safeProfile = {
            ...fallback,
            ...(fetchedProfile || {}),
          };

          if (
            safeProfile.role &&
            safeProfile.role.toLowerCase() !== "admin"
          ) {
            await supabase.auth.signOut();

            navigate("/supervisor/Login", {
              replace: true,
            });

            return;
          }

          setProfile(safeProfile);
        } catch (profileError) {
          console.error(
            "Could not load admin profile:",
            profileError
          );

          if (active) {
            setProfile(fallback);
          }
        }
      } catch (error) {
        console.error(
          "Admin authentication error:",
          error
        );

        if (active) {
          navigate("/admin/Login", {
            replace: true,
          });
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadAdmin();

    return () => {
      active = false;
    };
  }, [navigate]);

  // =====================================================
  // LOGOUT
  // =====================================================

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error("Logout error:", error);
      return;
    }

    navigate("/admin/Login", {
      replace: true,
    });
  };

  // =====================================================
  // CLOSE MOBILE SIDEBAR WHEN PAGE CHANGES
  // =====================================================

  useEffect(() => {
    setSidebarOpen(false);
    window.scrollTo(0, 0);
  }, [page]);

  // =====================================================
  // LOADING
  // =====================================================

  if (loading) {
    return (
      <div className="gc-boot">
        Loading admin dashboard...
      </div>
    );
  }

  if (!user || !profile) {
    return null;
  }

  // =====================================================
  // RENDER
  // =====================================================

  return (
    <div className="gc-app">
      <AdminSidebar
        page={page}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="gc-main-col">
        <AdminHeader
          adminName={profile.full_name || "Admin"}
          month={month}
          onMonthChange={setMonth}
          onMenuClick={() => setSidebarOpen(true)}
          onSignOut={handleLogout}
        />

        <main className="gc-content">
          <Page
            month={month}
            profile={profile}
          />
        </main>

        <AdminFooter page={page} />
      </div>
    </div>
  );
}
