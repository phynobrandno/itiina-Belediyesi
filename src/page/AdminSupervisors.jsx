
import { useCallback, useEffect, useState } from "react";
import {
  Users,
  ShieldCheck,
  RefreshCw,
  UserRound,
  UserCheck,
  Layers3,
} from "lucide-react";

import {
  PageHeader,
  Feedback,
  StatusPill,
} from "../component/AdminUI";

import {
  fetchSupervisors,
  fetchGroups,
  assignSupervisor,
  setSupervisorActive,
} from "../lib/adminApi";

import "./AdminSupervisors.css";

export default function AdminSupervisors() {
  const [supervisors, setSupervisors] = useState([]);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);
  const [savingGroup, setSavingGroup] = useState(null);
  const [savingSupervisor, setSavingSupervisor] = useState(null);

  // Load groups and supervisor accounts
  const load = useCallback(async (showLoading = false) => {
    if (showLoading) setLoading(true);

    try {
      const [supervisorData, groupData] = await Promise.all([
        fetchSupervisors(),
        fetchGroups(),
      ]);

      setSupervisors(supervisorData || []);
      setGroups(groupData?.groups || []);
    } catch (error) {
      setNotice({
        type: "error",
        title: "Loading failed",
        text: error.message || "Unable to load supervisor information.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(true);
  }, [load]);

  // Assign a supervisor to a group
  const handleAssign = async (groupId, supervisorId) => {
    setSavingGroup(groupId);

    try {
      await assignSupervisor(groupId, supervisorId || null);

      const selectedSupervisor = supervisors.find(
        (supervisor) => supervisor.id === supervisorId
      );

      setNotice({
        title: "Assignment successful",
        text: selectedSupervisor
          ? `${selectedSupervisor.full_name} is now assigned to this group.`
          : "The group supervisor has been removed.",
      });

      await load();
    } catch (error) {
      setNotice({
        type: "error",
        title: "Assignment failed",
        text: error.message || "Could not assign supervisor.",
      });
    } finally {
      setSavingGroup(null);
    }
  };

  // Activate or deactivate a supervisor
  const handleToggleStatus = async (supervisor) => {
    setSavingSupervisor(supervisor.id);

    try {
      await setSupervisorActive(
        supervisor.id,
        !supervisor.active
      );

      setNotice({
        title: supervisor.active
          ? "Supervisor deactivated"
          : "Supervisor activated",
        text: supervisor.full_name,
      });

      await load();
    } catch (error) {
      setNotice({
        type: "error",
        title: "Status update failed",
        text: error.message || "Could not update supervisor.",
      });
    } finally {
      setSavingSupervisor(null);
    }
  };

  const activeCount = supervisors.filter(
    (supervisor) => supervisor.active
  ).length;

  const assignedCount = groups.filter(
    (group) => group.supervisor_id
  ).length;

  return (
    <div className="admin-supervisors-page">

      <PageHeader
        title="Supervisors"
        subtitle="Assign supervisors to groups and manage supervisor accounts."
      >
        <button
          type="button"
          className="gc-btn gc-btn--secondary"
          onClick={() => load(true)}
          disabled={loading}
        >
          <RefreshCw
            size={16}
            className={loading ? "supervisor-spin" : ""}
          />
          Refresh
        </button>
      </PageHeader>

      <Feedback
        notice={notice}
        onClose={() => setNotice(null)}
      />

      {/* Statistics */}
      <div className="gc-stats-grid supervisor-stats">

        <div className="gc-card supervisor-stat-card">
          <div className="supervisor-stat-icon">
            <Users size={21} />
          </div>
          <div className="gc-stat-label">Total supervisors</div>
          <div className="gc-stat-value">{supervisors.length}</div>
        </div>

        <div className="gc-card supervisor-stat-card">
          <div className="supervisor-stat-icon">
            <UserCheck size={21} />
          </div>
          <div className="gc-stat-label">Active supervisors</div>
          <div className="gc-stat-value">{activeCount}</div>
        </div>

        <div className="gc-card supervisor-stat-card">
          <div className="supervisor-stat-icon">
            <Layers3 size={21} />
          </div>
          <div className="gc-stat-label">Assigned groups</div>
          <div className="gc-stat-value">{assignedCount}</div>
        </div>

        <div className="gc-card supervisor-stat-card">
          <div className="supervisor-stat-icon">
            <UserRound size={21} />
          </div>
          <div className="gc-stat-label">Unassigned groups</div>
          <div className="gc-stat-value">
            {Math.max(0, groups.length - assignedCount)}
          </div>
        </div>

      </div>

      {/* Group Assignments */}
      <section className="gc-card supervisor-section">

        <div className="gc-section-heading">
          <div>
            <h2>
              <Users size={20} />
              Group supervisor assignments
            </h2>
            <p>
              Select a supervisor's name to assign them to a group.
              Changes are saved automatically.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="supervisor-empty">
            <RefreshCw className="supervisor-spin" size={24} />
            <p>Loading groups...</p>
          </div>
        ) : groups.length === 0 ? (
          <div className="supervisor-empty">
            <Users size={30} />
            <p>No groups have been created yet.</p>
          </div>
        ) : (
          <div className="gc-table-wrap">
            <table className="gc-table supervisor-table">
              <thead>
                <tr>
                  <th>Group name</th>
                  <th>Current supervisor</th>
                  <th>Assign supervisor</th>
                </tr>
              </thead>

              <tbody>
                {groups.map((group) => {
                  const currentSupervisor =
                    group.supervisor ||
                    supervisors.find(
                      (s) => s.id === group.supervisor_id
                    )?.full_name ||
                    "Unassigned";

                  return (
                    <tr key={group.id}>

                      <td data-label="Group name">
                        <span className="supervisor-group-name notranslate" translate="no">
                          {group.name}
                        </span>
                      </td>

                      <td data-label="Current supervisor">
                        <div className="supervisor-current-name">
                          <UserRound size={16} />
                          <span>
                            {currentSupervisor === "Unassigned" ? (
                              currentSupervisor
                            ) : (
                              <span className="notranslate" translate="no">
                                {currentSupervisor}
                              </span>
                            )}
                          </span>
                        </div>
                      </td>

                      <td data-label="Assign supervisor">

                        <div className="supervisor-select-container">
                          <select
                            className="gc-input supervisor-select"
                            value={group.supervisor_id || ""}
                            disabled={
                              savingGroup === group.id ||
                              supervisors.length === 0
                            }
                            onChange={(e) =>
                              handleAssign(group.id, e.target.value)
                            }
                          >
                            <option value="">
                              Unassigned
                            </option>

                            {supervisors
                              .filter(
                                (supervisor) =>
                                  supervisor.active ||
                                  supervisor.id === group.supervisor_id
                              )
                              .map((supervisor) => (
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

                          {savingGroup === group.id && (
                            <span className="supervisor-saving">
                              Saving...
                            </span>
                          )}
                        </div>

                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Supervisor Accounts */}
      <section className="gc-card supervisor-section">

        <div className="gc-section-heading">
          <div>
            <h2>
              <ShieldCheck size={20} />
              Supervisor accounts
            </h2>
            <p>
              View supervisor names and manage their account status.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="supervisor-empty">
            <RefreshCw className="supervisor-spin" size={24} />
            <p>Loading supervisors...</p>
          </div>
        ) : supervisors.length === 0 ? (
          <div className="supervisor-empty">
            <UserRound size={30} />
            <p>No supervisor accounts found.</p>
          </div>
        ) : (
          <div className="gc-table-wrap">
            <table className="gc-table supervisor-table">
              <thead>
                <tr>
                  <th>Supervisor name</th>
                  <th>Assigned groups</th>
                  <th>Status</th>
                  <th className="gc-right">Action</th>
                </tr>
              </thead>

              <tbody>
                {supervisors.map((supervisor) => (
                  <tr key={supervisor.id}>

                    <td data-label="Supervisor name">
                      <div className="supervisor-person">
                        <div className="supervisor-avatar notranslate" translate="no">
                          {supervisor.full_name
                            ?.trim()
                            ?.charAt(0)
                            ?.toUpperCase() || "S"}
                        </div>

                        <span className="supervisor-person-name notranslate" translate="no">
                          {supervisor.full_name}
                        </span>
                      </div>
                    </td>

                    <td data-label="Assigned groups">
                      {supervisor.groups?.length > 0 ? (
                        <div className="supervisor-group-list">
                          {supervisor.groups.map((group) => (
                            <span key={group.id} className="notranslate" translate="no">
                              {group.name}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="supervisor-muted">
                          No group assigned
                        </span>
                      )}
                    </td>

                    <td data-label="Status">
                      <StatusPill
                        status={
                          supervisor.active ? "active" : "inactive"
                        }
                      />
                    </td>

                    <td
                      data-label="Action"
                      className="gc-right"
                    >
                      <button
                        type="button"
                        className={`gc-btn gc-btn--sm ${
                          supervisor.active
                            ? "gc-btn--danger"
                            : "gc-btn--primary"
                        }`}
                        disabled={
                          savingSupervisor === supervisor.id
                        }
                        onClick={() =>
                          handleToggleStatus(supervisor)
                        }
                      >
                        {savingSupervisor === supervisor.id
                          ? "Saving..."
                          : supervisor.active
                            ? "Deactivate"
                            : "Activate"}
                      </button>
                    </td>

                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

    </div>
  );
}
