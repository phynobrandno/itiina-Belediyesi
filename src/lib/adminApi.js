import { supabase } from "./supabaseClient";

// ============================================================
// GRASSCUT PRO - OPTIMISED ADMIN API
// ============================================================

export const CURRENCY = "€";

export const money = (n) =>
  `${CURRENCY}${Number(n || 0).toLocaleString()}`;

export const formatMonth = (ym) => {
  if (!ym) return "";

  const [y, m] = ym.split("-").map(Number);

  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(
    "en-GB",
    {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }
  );
};

// ============================================================
// GENERAL UTILITIES
// ============================================================

const monthRange = (ym) => {
  if (!/^\d{4}-\d{2}$/.test(ym || "")) {
    throw new Error("Invalid month format. Use YYYY-MM.");
  }

  const [y, m] = ym.split("-").map(Number);

  if (m < 1 || m > 12) {
    throw new Error("Invalid month.");
  }

  return {
    start: `${ym}-01`,
    end: new Date(Date.UTC(y, m, 1))
      .toISOString()
      .slice(0, 10),
  };
};

const unwrap = ({ data, error }) => {
  if (error) {
    console.error("GrassCut Pro Supabase error:", error);
    throw error;
  }

  return data;
};

// Fetch large datasets without losing records
// to Supabase's normal response row limit.

export async function fetchAllRows(buildQuery) {
  const size = 1000;
  const rows = [];

  for (let from = 0; ; from += size) {
    const batch =
      unwrap(
        await buildQuery().range(from, from + size - 1)
      ) || [];

    rows.push(...batch);

    if (batch.length < size) {
      return rows;
    }
  }
}

// ============================================================
// ACCOUNT / PROFILE
// ============================================================

export async function fetchMyProfile() {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error) throw error;
  if (!user) return null;

  const profile = unwrap(
    await supabase
      .from("profiles")
      .select("id, full_name, email, phone, role, active")
      .eq("id", user.id)
      .maybeSingle()
  );

  return {
    ...(profile ?? {}),
    id: user.id,
    email: profile?.email ?? user.email,
  };
}

export async function updateMyProfile(
  id,
  { full_name, phone }
) {
  return unwrap(
    await supabase
      .from("profiles")
      .update({
        full_name,
        phone: phone || null,
      })
      .eq("id", id)
      .select("id, full_name, phone")
  );
}

export async function changePassword(newPassword) {
  const { error } = await supabase.auth.updateUser({
    password: newPassword,
  });

  if (error) throw error;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();

  if (error) throw error;
}

// ============================================================
// SUPERVISORS
// ============================================================

export async function fetchSupervisors() {
  const [profiles, groups] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, email, phone, role, active")
      .ilike("role", "supervisor")
      .order("full_name"),

    fetchAllRows(() =>
      supabase
        .from("groups")
        .select("id, name, supervisor_id")
        .order("name")
    ),
  ]);

  const supervisorProfiles = unwrap(profiles) || [];
  const allGroups = groups || [];

  const groupsBySupervisor = new Map();

  for (const group of allGroups) {
    if (!group.supervisor_id) continue;

    if (!groupsBySupervisor.has(group.supervisor_id)) {
      groupsBySupervisor.set(group.supervisor_id, []);
    }

    groupsBySupervisor.get(group.supervisor_id).push({
      id: group.id,
      name: group.name,
    });
  }

  return supervisorProfiles.map((supervisor) => ({
    id: supervisor.id,
    full_name: supervisor.full_name || "Unnamed Supervisor",
    email: supervisor.email || "",
    phone: supervisor.phone || "",
    role: supervisor.role,
    active: supervisor.active ?? true,
    groups: groupsBySupervisor.get(supervisor.id) || [],
  }));
}

export async function setSupervisorActive(id, active) {
  const { data, error } = await supabase
    .from("profiles")
    .update({ active })
    .eq("id", id)
    .ilike("role", "supervisor")
    .select("id, full_name, active");

  if (error) throw error;

  if (!data || data.length === 0) {
    throw new Error(
      "Supervisor was not updated. Check your permissions and supervisor ID."
    );
  }

  return data[0];
}

// ============================================================
// LOCATIONS
// ============================================================

export async function fetchLocations() {
  return (
    unwrap(
      await supabase
        .from("locations")
        .select("id, name, created_at")
        .order("name")
    ) || []
  );
}

export async function createLocation(name) {
  const cleanName = name.trim();

  if (!cleanName) {
    throw new Error("Please enter a location name.");
  }

  return unwrap(
    await supabase
      .from("locations")
      .insert({ name: cleanName })
      .select("id, name")
      .single()
  );
}

export async function deleteLocation(id) {
  const existingGroup = unwrap(
    await supabase
      .from("groups")
      .select("id")
      .eq("location_id", id)
      .limit(1)
  );

  if (existingGroup?.length > 0) {
    throw new Error(
      "This location still contains groups. Move or delete those groups first."
    );
  }

  return unwrap(
    await supabase
      .from("locations")
      .delete()
      .eq("id", id)
      .select("id")
  );
}

// ============================================================
// GROUPS
// ============================================================

export async function fetchGroups() {
  const [groupResult, supervisorResult, workers] =
    await Promise.all([
      supabase
        .from("groups")
        .select(
          "id, name, location_id, supervisor_id, created_at"
        )
        .order("name"),

      supabase
        .from("profiles")
        .select("id, full_name, active")
        .ilike("role", "supervisor")
        .order("full_name"),

      fetchAllRows(() =>
        supabase
          .from("workers")
          .select("id, group_id")
      ),
    ]);

  const groups = unwrap(groupResult) || [];
  const supervisors = unwrap(supervisorResult) || [];

  const workerCounts = new Map();

  for (const worker of workers) {
    if (!worker.group_id) continue;

    workerCounts.set(
      worker.group_id,
      (workerCounts.get(worker.group_id) || 0) + 1
    );
  }

  const supervisorMap = new Map(
    supervisors.map((supervisor) => [
      supervisor.id,
      supervisor.full_name,
    ])
  );

  return {
    supervisors,

    groups: groups.map((group) => ({
      ...group,
      supervisor:
        supervisorMap.get(group.supervisor_id) ?? null,
      workerCount: workerCounts.get(group.id) || 0,
    })),
  };
}

export async function createGroup({
  name,
  location_id,
  supervisor_id,
}) {
  if (!name?.trim()) {
    throw new Error("Please enter a group name.");
  }

  if (!location_id) {
    throw new Error("Please select a location.");
  }

  return unwrap(
    await supabase
      .from("groups")
      .insert({
        name: name.trim(),
        location_id,
        supervisor_id: supervisor_id || null,
      })
      .select()
      .single()
  );
}

// ============================================================
// ASSIGN / UNASSIGN SUPERVISOR
// ============================================================

export async function assignSupervisor(
  groupId,
  supervisorId
) {
  if (!groupId) {
    throw new Error("Group ID is missing.");
  }

  const selectedSupervisorId =
    supervisorId && String(supervisorId).trim()
      ? supervisorId
      : null;

  if (selectedSupervisorId !== null) {
    const { data: supervisor, error } = await supabase
      .from("profiles")
      .select("id, full_name, active")
      .eq("id", selectedSupervisorId)
      .ilike("role", "supervisor")
      .maybeSingle();

    if (error) {
      throw new Error(
        `Could not verify supervisor: ${error.message}`
      );
    }

    if (!supervisor) {
      throw new Error("Selected supervisor does not exist.");
    }

    if (supervisor.active === false) {
      throw new Error("This supervisor account is inactive.");
    }
  }

  const { data, error } = await supabase
    .from("groups")
    .update({
      supervisor_id: selectedSupervisorId,
    })
    .eq("id", groupId)
    .select("id, name, supervisor_id")
    .maybeSingle();

  if (error) {
    throw new Error(
      `Could not update group assignment: ${error.message}`
    );
  }

  if (!data) {
    throw new Error(
      "No group was updated. Check your permissions."
    );
  }

  if (data.supervisor_id !== selectedSupervisorId) {
    throw new Error(
      "The group assignment was not saved correctly."
    );
  }

  return data;
}

export async function moveGroup(groupId, locationId) {
  if (!locationId) {
    throw new Error("Please select a location.");
  }

  return unwrap(
    await supabase
      .from("groups")
      .update({ location_id: locationId })
      .eq("id", groupId)
      .select()
  );
}

// ============================================================
// PERMANENTLY DELETE GROUP AND ITS RELATED RECORDS
// ============================================================

export async function deleteGroup(id) {
  if (!id) {
    throw new Error("Group ID is missing.");
  }

  // 1. Confirm that the group exists.

  const group = unwrap(
    await supabase
      .from("groups")
      .select("id, name")
      .eq("id", id)
      .maybeSingle()
  );

  if (!group) {
    throw new Error(
      "This group could not be found. It may already have been deleted."
    );
  }

  // 2. Get every employee assigned to this group.
  // fetchAllRows prevents Supabase's normal row limit
  // from leaving some employees behind.

  const workers = await fetchAllRows(() =>
    supabase
      .from("workers")
      .select("id")
      .eq("group_id", id)
      .order("id")
  );

  const workerIds = workers.map((worker) => worker.id);

  // 3. Delete monthly approvals for this group.

  const { error: approvalError } = await supabase
    .from("monthly_approvals")
    .delete()
    .eq("group_id", id);

  if (approvalError) {
    console.error(
      "Could not delete group monthly approvals:",
      approvalError
    );

    throw new Error(
      `Could not delete monthly approvals: ${approvalError.message}`
    );
  }

  // 4. Delete attendance records for all employees.
  // Split employee IDs into batches to avoid oversized queries.

  const batchSize = 500;

  for (let index = 0; index < workerIds.length; index += batchSize) {
    const workerBatch = workerIds.slice(
      index,
      index + batchSize
    );

    const { error: attendanceError } = await supabase
      .from("attendance")
      .delete()
      .in("worker_id", workerBatch);

    if (attendanceError) {
      console.error(
        "Could not delete group attendance:",
        attendanceError
      );

      throw new Error(
        `Could not delete employee attendance: ${attendanceError.message}`
      );
    }
  }

  // 5. Delete all employees belonging to this group.

  const { data: deletedWorkers, error: workerError } =
    await supabase
      .from("workers")
      .delete()
      .eq("group_id", id)
      .select("id");

  if (workerError) {
    console.error(
      "Could not delete group employees:",
      workerError
    );

    throw new Error(
      `Could not delete group employees: ${workerError.message}`
    );
  }

  // Check that every employee was actually deleted.
  // This also helps detect missing Supabase DELETE permissions.

  if ((deletedWorkers || []).length !== workerIds.length) {
    throw new Error(
      "Not all employees could be deleted. Check your Supabase workers DELETE policy."
    );
  }

  // 6. Delete the group last.
  // The location is deliberately not deleted.

  const { data: deletedGroup, error: groupError } =
    await supabase
      .from("groups")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();

  if (groupError) {
    console.error("Could not delete group:", groupError);

    throw new Error(
      `Could not delete the group: ${groupError.message}`
    );
  }

  if (!deletedGroup) {
    throw new Error(
      "The group was not deleted. Check your Supabase groups DELETE policy."
    );
  }

  return {
    id: deletedGroup.id,
    deletedWorkers: workerIds.length,
  };
}

// ============================================================
// MONTHLY APPROVALS
// ============================================================

export async function fetchApprovals() {
  const [approvals, groups, supervisors] = await Promise.all([
    fetchAllRows(() =>
      supabase
        .from("monthly_approvals")
        .select(
          "id, group_id, month, status, submitted_at, reviewed_at"
        )
        .order("submitted_at", { ascending: false })
    ),

    supabase
      .from("groups")
      .select("id, name, supervisor_id"),

    supabase
      .from("profiles")
      .select("id, full_name")
      .ilike("role", "supervisor"),
  ]);

  const groupList = unwrap(groups) || [];
  const supervisorList = unwrap(supervisors) || [];

  const groupMap = new Map(
    groupList.map((group) => [group.id, group])
  );

  const supervisorMap = new Map(
    supervisorList.map((supervisor) => [
      supervisor.id,
      supervisor.full_name,
    ])
  );

  return approvals.map((approval) => {
    const group = groupMap.get(approval.group_id);

    return {
      ...approval,
      groupName: group?.name ?? "Deleted group",
      supervisor: group
        ? supervisorMap.get(group.supervisor_id) ?? null
        : null,
    };
  });
}

export async function setApprovalStatus(id, status) {
  return unwrap(
    await supabase
      .from("monthly_approvals")
      .update({
        status,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select()
  );
}

// ============================================================
// MONTHLY REPORTS
// ============================================================

export async function fetchMonthlyReport(month) {
  const { start, end } = monthRange(month);

  const [
    groupResult,
    supervisorResult,
    workers,
    attendance,
    approvals,
  ] = await Promise.all([
    supabase
      .from("groups")
      .select("id, name, supervisor_id")
      .order("name"),

    supabase
      .from("profiles")
      .select("id, full_name")
      .ilike("role", "supervisor"),

    fetchAllRows(() =>
      supabase
        .from("workers")
        .select(
          "id, worker_code, full_name, group_id, daily_wage"
        )
        .order("full_name")
    ),

    fetchAllRows(() =>
      supabase
        .from("attendance")
        .select("worker_id, work_date")
        .eq("status", "present")
        .gte("work_date", start)
        .lt("work_date", end)
    ),

    supabase
      .from("monthly_approvals")
      .select("group_id, status")
      .eq("month", month),
  ]);

  const groups = unwrap(groupResult) || [];
  const supervisors = unwrap(supervisorResult) || [];
  const approvalList = unwrap(approvals) || [];

  const supervisorMap = new Map(
    supervisors.map((supervisor) => [
      supervisor.id,
      supervisor.full_name,
    ])
  );

  const approvalMap = new Map(
    approvalList.map((approval) => [
      approval.group_id,
      approval.status,
    ])
  );

  const daysByWorker = new Map();

  for (const record of attendance) {
    daysByWorker.set(
      record.worker_id,
      (daysByWorker.get(record.worker_id) || 0) + 1
    );
  }

  const workersByGroup = new Map();

  for (const worker of workers) {
    if (!workersByGroup.has(worker.group_id)) {
      workersByGroup.set(worker.group_id, []);
    }

    const days = daysByWorker.get(worker.id) || 0;

    workersByGroup.get(worker.group_id).push({
      ...worker,
      days,
      salary: days * Number(worker.daily_wage || 0),
    });
  }

  let totalDays = 0;
  let totalSalary = 0;

  const reportGroups = groups.map((group) => {
    const members = workersByGroup.get(group.id) || [];

    const groupDays = members.reduce(
      (sum, worker) => sum + worker.days,
      0
    );

    const groupSalary = members.reduce(
      (sum, worker) => sum + worker.salary,
      0
    );

    totalDays += groupDays;
    totalSalary += groupSalary;

    return {
      id: group.id,
      name: group.name,

      supervisor:
        supervisorMap.get(group.supervisor_id) ?? null,

      status:
        approvalMap.get(group.id) ?? "not submitted",

      workers: members,
      days: groupDays,
      salary: groupSalary,
    };
  });

  return {
    groups: reportGroups,

    totals: {
      workers: workers.length,
      days: totalDays,
      salary: totalSalary,
    },
  };
}