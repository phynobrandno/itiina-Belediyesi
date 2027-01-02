
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CalendarDays,
  Check,
  X,
  UserPlus,
  Users,
  RefreshCw,
  AlertCircle,
  Lock,
  ChevronLeft,
  ChevronRight,
  Printer,
  Download,
  PenLine,
  Trash2,
  Copy,
  Link2,
  MessageCircle,
  Search,
  UserRoundCog,
  Save,
} from "lucide-react";

import { supabase } from "../lib/supabaseClient";
import SupervisorHeader from "../component/SupervisorHeader";
import SupervisorSidebar from "../component/SupervisorSidebar";
import SupervisorFooter from "../component/SupervisorFooter";

import "./Attendance.css";

const COMPANY_STORAGE_KEY = "itina-belediyesi-company-settings";
const DEFAULT_COMPANY_NAME = "ITina Belediyesi";

function getCompanyName() {
  try {
    const saved = JSON.parse(
      window.localStorage.getItem(COMPANY_STORAGE_KEY) || "null"
    );

    return saved?.name?.trim() || DEFAULT_COMPANY_NAME;
  } catch {
    return DEFAULT_COMPANY_NAME;
  }
}

/* =====================================================
   PERSONAL INFORMATION TRANSLATION PROTECTION

   Use both translate="no" and notranslate.
   Employee names and worker codes should remain exactly
   as saved in Supabase.
===================================================== */

function ProtectedText({ children, className = "" }) {
  return (
    <span
      className={`notranslate ${className}`.trim()}
      translate="no"
    >
      {children}
    </span>
  );
}

/* =====================================================
   DATE HELPERS
===================================================== */

function getToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function getCurrentMonth() {
  return getToday().slice(0, 7);
}

function getMonthDates(month) {
  if (!month) return [];

  const [year, m] = month.split("-").map(Number);
  const count = new Date(year, m, 0).getDate();

  return Array.from({ length: count }, (_, i) =>
    `${month}-${String(i + 1).padStart(2, "0")}`
  );
}

function shiftMonth(month, amount) {
  const [year, monthNumber] = month.split("-").map(Number);
  const shifted = new Date(year, monthNumber - 1 + amount, 1);

  return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, "0")}`;
}

function getMonthWeeks(month) {
  const dates = getMonthDates(month);
  const weeks = [];
  let week = [];

  dates.forEach((date) => {
    const [y, m, d] = date.split("-").map(Number);

    if (new Date(y, m - 1, d).getDay() === 1 && week.length) {
      weeks.push(week);
      week = [];
    }

    week.push(date);
  });

  if (week.length) weeks.push(week);
  return weeks;
}

function formatMonth(month) {
  if (!month) return "";

  const [y, m] = month.split("-").map(Number);

  return new Date(y, m - 1, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

function formatDate(date) {
  if (!date) return "";

  const [y, m, d] = date.slice(0, 10).split("-").map(Number);

  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function getWeekday(date) {
  const [y, m, d] = date.split("-").map(Number);

  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: "short",
  });
}

function getDayNumber(date) {
  return Number(date.slice(-2));
}

function createSecureToken() {
  const bytes = new Uint8Array(32);
  window.crypto.getRandomValues(bytes);

  return Array.from(bytes, (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
}

async function hashSigningToken(token) {
  const data = new TextEncoder().encode(token);
  const hash = await window.crypto.subtle.digest("SHA-256", data);

  return Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
}

function getErrorMessage(error) {
  if (!error) return "An unexpected error occurred.";

  return [
    error.message,
    error.details,
    error.hint,
    error.code ? `Code: ${error.code}` : "",
  ]
    .filter(Boolean)
    .join(" — ");
}

/* =====================================================
   WORKER ORDERING
===================================================== */

function sortWorkersByCreationDate(workers) {
  return [...workers].sort((a, b) => {
    const dateA = new Date(a.created_at || 0).getTime();
    const dateB = new Date(b.created_at || 0).getTime();

    if (dateA !== dateB) {
      return dateA - dateB;
    }

    return String(a.id).localeCompare(String(b.id));
  });
}

/* =====================================================
   ATTENDANCE COMPONENT
===================================================== */

function Attendance() {
  const navigate = useNavigate();

  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [groups, setGroups] = useState([]);
  const [selectedGroup, setSelectedGroup] = useState("");

  const [workers, setWorkers] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [monthlySignatures, setMonthlySignatures] = useState([]);

  const [today, setToday] = useState(getToday());
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth());
  const [selectedWeekIndex, setSelectedWeekIndex] = useState(0);
  const currentMonth = today.slice(0, 7);

  const [workerName, setWorkerName] = useState("");

  /* WORKER MANAGEMENT */

  const [showWorkerManagement, setShowWorkerManagement] = useState(false);
  const [workerSearch, setWorkerSearch] = useState("");
  const [selectedManageWorker, setSelectedManageWorker] = useState(null);
  const [editWorkerName, setEditWorkerName] = useState("");
  const [editingWorker, setEditingWorker] = useState(false);
  const [deletingWorker, setDeletingWorker] = useState(false);

  const [loading, setLoading] = useState(true);
  const [addingWorker, setAddingWorker] = useState(false);
  const [savingCell, setSavingCell] = useState("");
  const [submittingAttendance, setSubmittingAttendance] = useState(false);
  const [attendanceSubmitPrompt, setAttendanceSubmitPrompt] = useState(null);
  const [savingSignature, setSavingSignature] = useState(false);
  const [generatingLinkFor, setGeneratingLinkFor] = useState("");
  const [unauthorizingWorker, setUnauthorizingWorker] = useState("");

  const [signingWorker, setSigningWorker] = useState(null);

  const [employeeSigningLinks, setEmployeeSigningLinks] = useState({});

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const signatureCanvasRef = useRef(null);
  const signatureDrawingRef = useRef(false);
  const signatureHasInkRef = useRef(false);
  const attendanceSheetRef = useRef(null);

  const monthDates = useMemo(
    () => getMonthDates(selectedMonth),
    [selectedMonth]
  );

  const monthWeeks = useMemo(
    () => getMonthWeeks(selectedMonth),
    [selectedMonth]
  );

  const currentWeek = monthWeeks[selectedWeekIndex] || [];

  const selectedGroupName =
    groups.find((g) => g.id === selectedGroup)?.name || "";

  /* WORKER SEARCH RESULTS */

  const filteredWorkers = useMemo(() => {
    const query = workerSearch.trim().toLowerCase();

    if (!query) return [];

    return workers.filter((worker) =>
      worker.full_name.toLowerCase().includes(query)
    );
  }, [workers, workerSearch]);

  /* =====================================================
     AUTOMATIC DATE UPDATE
  ===================================================== */

  useEffect(() => {
    const interval = setInterval(() => {
      const current = getToday();

      setToday(current);
    }, 30000);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const index = monthWeeks.findIndex((week) =>
      week.includes(today)
    );

    setSelectedWeekIndex(index >= 0 ? index : 0);
  }, [selectedMonth, today, monthWeeks]);

  /* =====================================================
     LOAD GROUPS
  ===================================================== */

  const loadGroups = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        navigate("/supervisor/Login", { replace: true });
        return;
      }

      const { data, error: groupError } = await supabase
        .from("groups")
        .select("id, name")
        .eq("supervisor_id", user.id)
        .order("name");

      if (groupError) throw groupError;

      setGroups(data || []);

      if (data?.length) {
        setSelectedGroup((current) =>
          current && data.some((g) => g.id === current)
            ? current
            : data[0].id
        );
      } else {
        setSelectedGroup("");
        setWorkers([]);
        setAttendance([]);
        setMonthlySignatures([]);
      }
    } catch (err) {
      console.error("Loading groups:", err);
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  /* =====================================================
     LOAD WORKERS AND ATTENDANCE
===================================================== */

  const loadWorkersAndAttendance = useCallback(async () => {
    if (!selectedGroup) {
      setWorkers([]);
      setAttendance([]);
      setMonthlySignatures([]);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const { data: workerData, error: workerError } =
        await supabase
          .from("workers")
          .select("id, worker_code, full_name, group_id, daily_wage, created_at")
          .eq("group_id", selectedGroup)
          .order("created_at", { ascending: true })
          .order("id", { ascending: true });

      if (workerError) throw workerError;

      const loadedWorkers = sortWorkersByCreationDate(workerData || []);

      setWorkers(loadedWorkers);

      if (!loadedWorkers.length) {
        setAttendance([]);
        setMonthlySignatures([]);
        return;
      }

      const workerIds = loadedWorkers.map((w) => w.id);
      const firstDate = `${selectedMonth}-01`;

      const [year, month] = selectedMonth.split("-").map(Number);
      const lastDay = new Date(year, month, 0).getDate();

      const monthLastDate =
        `${selectedMonth}-${String(lastDay).padStart(2, "0")}`;

      const lastDate = today < monthLastDate ? today : monthLastDate;

      const [attendanceResult, signatureResult] = await Promise.all([
        supabase
          .from("attendance")
          .select("id, worker_id, work_date, status")
          .in("worker_id", workerIds)
          .gte("work_date", firstDate)
          .lte("work_date", lastDate),

        supabase
          .from("monthly_attendance_signatures")
          .select("*")
          .in("worker_id", workerIds)
          .eq("month_key", selectedMonth),
      ]);

      if (attendanceResult.error) throw attendanceResult.error;
      if (signatureResult.error) throw signatureResult.error;

      setAttendance(
        (attendanceResult.data || []).filter(
          (r) => r.work_date <= today
        )
      );

      setMonthlySignatures(signatureResult.data || []);
    } catch (err) {
      console.error("Loading attendance:", err);
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedGroup, selectedMonth, today]);

  useEffect(() => {
    loadWorkersAndAttendance();
  }, [loadWorkersAndAttendance]);

  /* =====================================================
     WORKER MANAGEMENT
  ===================================================== */

  function openWorkerManagement() {
    setShowWorkerManagement((current) => !current);
    setWorkerSearch("");
    setSelectedManageWorker(null);
    setEditWorkerName("");
    setError("");
    setSuccess("");
  }

  function selectWorkerToManage(worker) {
    setSelectedManageWorker(worker);
    setEditWorkerName(worker.full_name);
    setWorkerSearch(worker.full_name);
    setError("");
    setSuccess("");
  }

  function cancelWorkerSelection() {
    setSelectedManageWorker(null);
    setWorkerSearch("");
    setEditWorkerName("");
    setError("");
  }

  async function handleUpdateWorkerName(event) {
    event.preventDefault();

    if (!selectedManageWorker) return;

    const newName = editWorkerName.trim();

    if (!newName) {
      setError("Please enter the employee's name.");
      return;
    }

    if (newName === selectedManageWorker.full_name) {
      setError("No name changes have been made.");
      return;
    }

    setEditingWorker(true);
    setError("");
    setSuccess("");

    try {
      const { data, error: updateError } = await supabase
        .from("workers")
        .update({ full_name: newName })
        .eq("id", selectedManageWorker.id)
        .eq("group_id", selectedGroup)
        .select("id, worker_code, full_name, group_id, daily_wage, created_at")
        .single();

      if (updateError) throw updateError;

      setWorkers((current) =>
        sortWorkersByCreationDate(
          current.map((worker) =>
            worker.id === data.id ? data : worker
          )
        )
      );

      setSelectedManageWorker(data);
      setEditWorkerName(data.full_name);
      setWorkerSearch(data.full_name);

      setSuccess(`Employee name updated to ${newName}.`);
    } catch (err) {
      console.error("Updating worker name:", err);
      setError(getErrorMessage(err));
    } finally {
      setEditingWorker(false);
    }
  }

  async function handleDeleteWorker() {
    if (!selectedManageWorker) return;

    const confirmed = window.confirm(
      `Are you sure you want to delete ${selectedManageWorker.full_name}?\n\nThis will also delete their attendance records and monthly signatures. This action cannot be undone.`
    );

    if (!confirmed) return;

    setDeletingWorker(true);
    setError("");
    setSuccess("");

    const workerId = selectedManageWorker.id;
    const deletedName = selectedManageWorker.full_name;

    try {
      const { error: signatureDeleteError } = await supabase
        .from("monthly_attendance_signatures")
        .delete()
        .eq("worker_id", workerId);

      if (signatureDeleteError) throw signatureDeleteError;

      const { error: attendanceDeleteError } = await supabase
        .from("attendance")
        .delete()
        .eq("worker_id", workerId);

      if (attendanceDeleteError) throw attendanceDeleteError;

      const { error: workerDeleteError } = await supabase
        .from("workers")
        .delete()
        .eq("id", workerId)
        .eq("group_id", selectedGroup);

      if (workerDeleteError) throw workerDeleteError;

      setWorkers((current) =>
        current.filter((worker) => worker.id !== workerId)
      );

      setAttendance((current) =>
        current.filter((record) => record.worker_id !== workerId)
      );

      setMonthlySignatures((current) =>
        current.filter((record) => record.worker_id !== workerId)
      );

      setEmployeeSigningLinks((current) => {
        const updated = { ...current };
        delete updated[workerId];
        return updated;
      });

      if (signingWorker?.id === workerId) {
        setSigningWorker(null);
      }

      setSelectedManageWorker(null);
      setWorkerSearch("");
      setEditWorkerName("");

      setSuccess(`${deletedName} has been deleted successfully.`);
    } catch (err) {
      console.error("Deleting worker:", err);
      setError(getErrorMessage(err));
    } finally {
      setDeletingWorker(false);
    }
  }

  /* =====================================================
     SIGNATURE HELPERS
  ===================================================== */

  function getWorkerSignature(workerId) {
    return monthlySignatures.find(
      (r) =>
        r.worker_id === workerId &&
        r.month_key === selectedMonth
    );
  }

  function isAttendanceLocked(workerId, date) {
    const record = getWorkerSignature(workerId);

    if (record?.status !== "signed") return false;

    const signedDate = record.signed_at?.slice(0, 10);

    return signedDate ? date <= signedDate : true;
  }

  /* =====================================================
     ATTENDANCE STATUS
  ===================================================== */

  function getStatus(workerId, date) {
    if (date > today) return "";

    return (
      attendance.find(
        (r) =>
          r.worker_id === workerId &&
          r.work_date === date
      )?.status || ""
    );
  }

  function getWorkerTotals(workerId) {
    const records = attendance.filter(
      (r) =>
        r.worker_id === workerId &&
        r.work_date <= today
    );

    return {
      present: records.filter((r) => r.status === "present").length,
      absent: records.filter((r) => r.status === "absent").length,
    };
  }

  /* =====================================================
     DAILY TOTAL PRESENT
  ===================================================== */

  function getDailyPresentTotal(date) {
    if (date > today) return 0;

    return workers.filter(
      (worker) => getStatus(worker.id, date) === "present"
    ).length;
  }

  function getDisplayedDatesPresentTotal(dates) {
    return dates.reduce(
      (total, date) => total + getDailyPresentTotal(date),
      0
    );
  }

  /* =====================================================
     MARK ATTENDANCE
  ===================================================== */

  async function markAttendance(workerId, date) {
    if (date > today) {
      setError("Future dates cannot be marked.");
      return;
    }

    if (isAttendanceLocked(workerId, date)) {
      setError("This date is locked because the employee has signed.");
      return;
    }

    const currentStatus = getStatus(workerId, date);

    const nextStatus =
      currentStatus === "present" ? "absent" : "present";

    const cellKey = `${workerId}-${date}`;

    setSavingCell(cellKey);
    setError("");
    setSuccess("");

    try {
      const { data, error: saveError } = await supabase
        .from("attendance")
        .upsert(
          {
            worker_id: workerId,
            work_date: date,
            status: nextStatus,
          },
          { onConflict: "worker_id,work_date" }
        )
        .select()
        .single();

      if (saveError) throw saveError;

      setAttendance((current) => [
        ...current.filter(
          (r) =>
            !(r.worker_id === workerId && r.work_date === date)
        ),
        data,
      ]);
    } catch (err) {
      console.error("Saving attendance:", err);
      setError(getErrorMessage(err));
    } finally {
      setSavingCell("");
    }
  }

  async function handleSubmitAttendance() {
    if (!selectedGroup || loading || submittingAttendance || savingCell) return;

    const workersById = new Map(workers.map((worker) => [worker.id, worker]));
    const unmarkedRecords = workers.flatMap((worker) =>
      monthDates
        .filter(
          (date) =>
            date <= today &&
            !getStatus(worker.id, date) &&
            !isAttendanceLocked(worker.id, date)
        )
        .map((date) => ({
          worker_id: worker.id,
          work_date: date,
          status: "absent",
        }))
    );

    if (!unmarkedRecords.length) {
      setSuccess(
        `All eligible attendance dates in ${formatMonth(selectedMonth)} are already marked.`
      );
      setError("");
      return;
    }

    const unmarkedByWorker = new Map();
    unmarkedRecords.forEach((record) => {
      const worker = workersById.get(record.worker_id);
      if (!worker) return;
      const entry = unmarkedByWorker.get(worker.id) || {
        id: worker.id,
        name: worker.full_name,
        days: [],
      };
      entry.days.push(getDayNumber(record.work_date));
      unmarkedByWorker.set(worker.id, entry);
    });

    setAttendanceSubmitPrompt({
      records: unmarkedRecords,
      month: selectedMonth,
      groupId: selectedGroup,
      workers: Array.from(unmarkedByWorker.values()),
    });
    setError("");
  }

  async function confirmAttendanceSubmission() {
    if (!attendanceSubmitPrompt || submittingAttendance) return;
    if (attendanceSubmitPrompt.groupId !== selectedGroup) {
      setAttendanceSubmitPrompt(null);
      setError("The selected group changed. Please review attendance again.");
      return;
    }

    setSubmittingAttendance(true);
    setError("");
    setSuccess("");

    try {
      const { data, error: saveError } = await supabase
        .from("attendance")
        .upsert(attendanceSubmitPrompt.records, {
          onConflict: "worker_id,work_date",
          ignoreDuplicates: true,
        })
        .select("id, worker_id, work_date, status");

      if (saveError) throw saveError;

      const savedRecords = data || [];
      setAttendance((current) => [
        ...current.filter(
          (record) =>
            !savedRecords.some(
              (saved) =>
                saved.worker_id === record.worker_id &&
                saved.work_date === record.work_date
            )
        ),
        ...savedRecords,
      ]);

      setSuccess(
        `${savedRecords.length} attendance day${savedRecords.length === 1 ? "" : "s"} marked absent for ${formatMonth(attendanceSubmitPrompt.month)}.`
      );
      setAttendanceSubmitPrompt(null);
    } catch (err) {
      console.error("Submitting attendance:", err);
      setError(getErrorMessage(err));
    } finally {
      setSubmittingAttendance(false);
    }
  }

  function continueToManualAttendance() {
    setAttendanceSubmitPrompt(null);
    attendanceSheetRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  /* =====================================================
     ADD WORKER
  ===================================================== */

  async function handleAddWorker(event) {
    event.preventDefault();

    const name = workerName.trim();

    if (!name || !selectedGroup) return;

    setAddingWorker(true);
    setError("");
    setSuccess("");

    try {
      const { data, error: insertError } = await supabase
        .from("workers")
        .insert({
          full_name: name,
          group_id: selectedGroup,
        })
        .select("id, worker_code, full_name, group_id, daily_wage, created_at")
        .single();

      if (insertError) throw insertError;

      setWorkers((current) =>
        sortWorkersByCreationDate([...current, data])
      );

      setWorkerName("");
      setSuccess(`${name} added successfully.`);
    } catch (err) {
      console.error("Adding worker:", err);
      setError(getErrorMessage(err));
    } finally {
      setAddingWorker(false);
    }
  }

  /* =====================================================
     REFRESH
  ===================================================== */

  async function handleRefresh() {
    setToday(getToday());
    setError("");
    setSuccess("");

    await loadWorkersAndAttendance();
  }

  function changeMonth(amount) {
    setSelectedMonth((current) => {
      const nextMonth = shiftMonth(current, amount);
      return nextMonth > currentMonth ? current : nextMonth;
    });
    setSelectedWeekIndex(0);
    setAttendanceSubmitPrompt(null);
    setError("");
    setSuccess("");
  }

  /* =====================================================
     BUILD ATTENDANCE SNAPSHOT
  ===================================================== */

  function buildMonthlySnapshot(worker) {
    const dates = monthDates.filter((date) => date <= today);

    const days = dates.map((date) => {
      const status = getStatus(worker.id, date);

      return {
        date,
        status: status || "unmarked",
        worked: status === "present",
      };
    });

    const present = days.filter(
      (day) => day.status === "present"
    ).length;

    const absent = days.filter(
      (day) => day.status === "absent"
    ).length;

    const unmarked = days.filter(
      (day) => day.status === "unmarked"
    ).length;

    return {
      worker: {
        id: worker.id,
        worker_code: worker.worker_code || null,
        full_name: worker.full_name,
      },
      group: {
        id: selectedGroup,
        name: selectedGroupName,
      },
      month_key: selectedMonth,
      generated_at: new Date().toISOString(),
      signed_through_date: today,
      days,
      totals: {
        worked_days: present,
        present,
        absent,
        unmarked,
      },
    };
  }

  /* =====================================================
     AUTHORIZE EMPLOYEE
  ===================================================== */

  async function authorizeMonthlySignature(worker) {
    const existing = getWorkerSignature(worker.id);

    if (existing?.status === "signed") {
      setError(`${worker.full_name} has already signed.`);
      return;
    }

    if (existing?.status === "authorized") {
      setError(`${worker.full_name} is already authorized.`);
      return;
    }

    setSavingSignature(true);
    setError("");
    setSuccess("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw authError || new Error("Session expired. Log in again.");
      }

      const authorization = {
        worker_id: worker.id,
        group_id: selectedGroup,
        month_key: selectedMonth,
        status: "authorized",
        attendance_snapshot: buildMonthlySnapshot(worker),
        authorized_by: user.id,
        authorized_at: new Date().toISOString(),
      };

      let savedRecord;

      if (existing) {
        const { data, error: updateError } = await supabase
          .from("monthly_attendance_signatures")
          .update(authorization)
          .eq("id", existing.id)
          .eq("status", "pending")
          .select()
          .single();

        if (updateError) throw updateError;

        savedRecord = data;
      } else {
        const { data, error: insertError } = await supabase
          .from("monthly_attendance_signatures")
          .insert(authorization)
          .select()
          .single();

        if (insertError) throw insertError;

        savedRecord = data;
      }

      setMonthlySignatures((current) => [
        ...current.filter((r) => r.worker_id !== worker.id),
        savedRecord,
      ]);

      setSuccess(
        `${worker.full_name} is authorized. They can now sign on this phone or through a signing link.`
      );
    } catch (err) {
      console.error("Authorizing signature:", err);
      setError(getErrorMessage(err));
    } finally {
      setSavingSignature(false);
    }
  }

  /* =====================================================
     UNAUTHORIZE EMPLOYEE
  ===================================================== */

  async function unauthorizeMonthlySignature(worker) {
    const existing = getWorkerSignature(worker.id);

    if (!existing) {
      setError("No signing authorization was found for this employee.");
      return;
    }

    if (existing.status === "signed") {
      setError(
        `${worker.full_name} has already signed. A completed signature cannot be unauthorized.`
      );
      return;
    }

    if (existing.status !== "authorized") {
      setError(`${worker.full_name} is not currently authorized.`);
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to unauthorize ${worker.full_name}?\n\nTheir attendance records will remain unchanged, but their signing authorization will be removed. Any existing signing link will no longer be available from this page.`
    );

    if (!confirmed) return;

    setUnauthorizingWorker(worker.id);
    setError("");
    setSuccess("");

    try {
      const { data, error: deleteError } = await supabase
        .from("monthly_attendance_signatures")
        .delete()
        .eq("id", existing.id)
        .eq("worker_id", worker.id)
        .eq("month_key", selectedMonth)
        .eq("status", "authorized")
        .select("id");

      if (deleteError) throw deleteError;

      if (!data || data.length === 0) {
        throw new Error(
          "The authorization was not removed. It may have already changed. Refresh and try again."
        );
      }

      setMonthlySignatures((current) =>
        current.filter((record) => record.id !== existing.id)
      );

      setEmployeeSigningLinks((current) => {
        const updated = { ...current };
        delete updated[worker.id];
        return updated;
      });

      setSuccess(
        `${worker.full_name} has been unauthorized successfully. Their attendance records have not been changed.`
      );
    } catch (err) {
      console.error("Unauthorizing employee signature:", err);
      setError(getErrorMessage(err));
    } finally {
      setUnauthorizingWorker("");
    }
  }

  /* =====================================================
     GENERATE EMPLOYEE SIGNING LINK
  ===================================================== */

  async function generateEmployeeSigningLink(worker) {
    const record = getWorkerSignature(worker.id);

    if (!record || record.status !== "authorized") {
      setError("Authorize this employee before generating a link.");
      return;
    }

    if (
      !window.crypto?.subtle ||
      !window.crypto?.getRandomValues
    ) {
      setError("Secure signing links require HTTPS.");
      return;
    }

    setGeneratingLinkFor(worker.id);
    setError("");
    setSuccess("");

    try {
      const token = createSecureToken();
      const tokenHash = await hashSigningToken(token);

      const expiresAt = new Date(
        Date.now() + 7 * 24 * 60 * 60 * 1000
      ).toISOString();

      const { data, error: rpcError } = await supabase.rpc(
        "create_monthly_employee_signing_link",
        {
          p_worker_id: worker.id,
          p_month_key: selectedMonth,
          p_token_hash: tokenHash,
          p_expires_at: expiresAt,
        }
      );

      if (rpcError) {
        console.error("Signing link RPC error:", rpcError);
        throw new Error(getErrorMessage(rpcError));
      }

      if (!data) {
        throw new Error(
          "The database did not return a signing-link ID."
        );
      }

      const signingUrl =
        `${window.location.origin}/worker-signature/${token}`;

      setEmployeeSigningLinks((current) => ({
        ...current,
        [worker.id]: {
          url: signingUrl,
          expiresAt,
        },
      }));

      setSuccess(
        `Signing link generated successfully for ${worker.full_name}.`
      );
    } catch (err) {
      console.error("Generating signing link:", err);
      setError(getErrorMessage(err));
    } finally {
      setGeneratingLinkFor("");
    }
  }

  /* =====================================================
     COPY SIGNING LINK
  ===================================================== */

  async function copyEmployeeSigningLink(workerId) {
    const url = employeeSigningLinks[workerId]?.url;

    if (!url) return;

    try {
      await navigator.clipboard.writeText(url);
      setSuccess("Signing link copied successfully.");
    } catch (err) {
      console.error("Copy link:", err);
      setError("Unable to copy the link. Select and copy it manually.");
    }
  }

  /* =====================================================
     SIGNATURE CANVAS
  ===================================================== */

  function startSignature(worker) {
    const record = getWorkerSignature(worker.id);

    if (!record || record.status !== "authorized") {
      setError("Authorize this employee before signing.");
      return;
    }

    setError("");
    setSuccess("");
    signatureHasInkRef.current = false;
    setSigningWorker(worker);
  }

  useEffect(() => {
    if (!signingWorker || !signatureCanvasRef.current) return;

    const canvas = signatureCanvasRef.current;
    const context = canvas.getContext("2d");

    context.clearRect(0, 0, canvas.width, canvas.height);
    context.lineWidth = 3;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = "#174f3b";

    signatureHasInkRef.current = false;
  }, [signingWorker]);

  function getSignaturePoint(event) {
    const canvas = signatureCanvasRef.current;
    const rect = canvas.getBoundingClientRect();

    return {
      x: (event.clientX - rect.left) *
        (canvas.width / rect.width),
      y: (event.clientY - rect.top) *
        (canvas.height / rect.height),
    };
  }

  function handleSignaturePointerDown(event) {
    const canvas = signatureCanvasRef.current;
    if (!canvas) return;

    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);

    const point = getSignaturePoint(event);
    const context = canvas.getContext("2d");

    context.beginPath();
    context.moveTo(point.x, point.y);

    signatureDrawingRef.current = true;
    signatureHasInkRef.current = true;
  }

  function handleSignaturePointerMove(event) {
    if (
      !signatureDrawingRef.current ||
      !signatureCanvasRef.current
    ) return;

    event.preventDefault();

    const point = getSignaturePoint(event);
    const context = signatureCanvasRef.current.getContext("2d");

    context.lineTo(point.x, point.y);
    context.stroke();
  }

  function handleSignaturePointerUp() {
    signatureDrawingRef.current = false;
  }

  function clearSignatureCanvas() {
    const canvas = signatureCanvasRef.current;
    if (!canvas) return;

    canvas.getContext("2d").clearRect(
      0,
      0,
      canvas.width,
      canvas.height
    );

    signatureHasInkRef.current = false;
  }

  /* =====================================================
     SAVE SIGNATURE
  ===================================================== */

  async function saveMonthlySignature() {
    if (!signingWorker || !signatureCanvasRef.current) return;

    if (!signatureHasInkRef.current) {
      setError("Please draw the employee's signature first.");
      return;
    }

    const record = getWorkerSignature(signingWorker.id);

    if (!record || record.status !== "authorized") {
      setError("This employee is not authorized to sign.");
      setSigningWorker(null);
      return;
    }

    setSavingSignature(true);
    setError("");
    setSuccess("");

    try {
      const signatureData =
        signatureCanvasRef.current.toDataURL("image/png");

      const signedAt = new Date().toISOString();

      const { data, error: saveError } = await supabase
        .from("monthly_attendance_signatures")
        .update({
          status: "signed",
          signature_data: signatureData,
          signed_at: signedAt,
        })
        .eq("id", record.id)
        .eq("status", "authorized")
        .select()
        .single();

      if (saveError) throw saveError;

      setMonthlySignatures((current) =>
        current.map((r) =>
          r.id === data.id ? data : r
        )
      );

      setSigningWorker(null);

      setSuccess(
        `${signingWorker.full_name} signed successfully. ${buildMonthlySnapshot(signingWorker).totals.worked_days} worked days confirmed.`
      );
    } catch (err) {
      console.error("Saving employee signature:", err);
      setError(getErrorMessage(err));
    } finally {
      setSavingSignature(false);
    }
  }

  /* =====================================================
     PRINT
  ===================================================== */

  function handlePrintAttendance() {
    if (!workers.length) {
      setError("There are no workers to print.");
      return;
    }

    window.print();
  }

  /* =====================================================
     DOWNLOAD CSV
  ===================================================== */

  function handleDownloadAttendance() {
    if (!workers.length) {
      setError("There are no workers to download.");
      return;
    }

    const dates = monthDates.filter((date) => date <= today);

    const headers = [
      "Worker Name",
      ...dates,
      "Total Worked Days",
      "Total Absent Days",
      "Signature Status",
    ];

    const rows = workers.map((worker) => {
      const totals = getWorkerTotals(worker.id);
      const signature = getWorkerSignature(worker.id);

      return [
        worker.full_name,
        ...dates.map((date) => {
          const status = getStatus(worker.id, date);

          return status === "present"
            ? "Present"
            : status === "absent"
              ? "Absent"
              : "No record";
        }),
        totals.present,
        totals.absent,
        signature?.status || "Not authorized",
      ];
    });

    const escapeCsv = (value) =>
      `"${String(value ?? "").replace(/"/g, '""')}"`;

    const csv = [headers, ...rows]
      .map((row) => row.map(escapeCsv).join(","))
      .join("\r\n");

    const blob = new Blob(["\uFEFF", csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    const safeName =
      selectedGroupName.replace(/[^a-z0-9-_]+/gi, "-") || "group";

    link.href = url;
    link.download =
      `${safeName}-attendance-${selectedMonth}.csv`;

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    URL.revokeObjectURL(url);
  }

  /* =====================================================
     WEEK NAVIGATION
  ===================================================== */

  function showPreviousWeek() {
    setSelectedWeekIndex((current) =>
      Math.max(0, current - 1)
    );
  }

  function showNextWeek() {
    setSelectedWeekIndex((current) =>
      Math.min(monthWeeks.length - 1, current + 1)
    );
  }

  /* =====================================================
     LOGOUT
  ===================================================== */

  async function handleLogout() {
    await supabase.auth.signOut();
    navigate("/supervisor/Login", { replace: true });
  }

  /* =====================================================
     SUMMARY
  ===================================================== */

  const presentCount = attendance.filter(
    (r) => r.status === "present" && r.work_date <= today
  ).length;

  const absentCount = attendance.filter(
    (r) => r.status === "absent" && r.work_date <= today
  ).length;

  const markedCount = presentCount + absentCount;

  const totalPossible =
    workers.length * Number(today.slice(-2));

  /* =====================================================
     ATTENDANCE TABLE
  ===================================================== */

  function renderAttendanceTable(dates, compact = false) {
    return (
      <table
        className={`attendance-table ${
          compact
            ? "attendance-week-table"
            : "attendance-month-table"
        }`}
      >
        <thead>
          <tr>
            <th className="attendance-worker-column">
              Worker Name
            </th>

            {dates.map((date) => (
              <th
                key={date}
                className={
                  date === today ? "attendance-today-column" : ""
                }
              >
                {compact ? (
                  <>
                    <span className="attendance-weekday">
                      {getWeekday(date)}
                    </span>
                    <strong>{getDayNumber(date)}</strong>
                  </>
                ) : (
                  getDayNumber(date)
                )}

                {date === today && (
                  <span className="attendance-today-label">
                    Today
                  </span>
                )}
              </th>
            ))}

            <th
              className="attendance-sign-column"
              style={{ width: "68px", minWidth: "68px" }}
            >
              Signature
            </th>

            <th className="attendance-total-column">
              Present
            </th>
          </tr>
        </thead>

        <tbody>
          {workers.map((worker) => {
            const totals = getWorkerTotals(worker.id);
            const signature = getWorkerSignature(worker.id);

            const signed = signature?.status === "signed";
            const authorized = signature?.status === "authorized";

            return (
              <tr key={worker.id}>
                <td className="attendance-worker-name">
                  <ProtectedText>{worker.full_name}</ProtectedText>
                </td>

                {dates.map((date) => {
                  const isFuture = date > today;
                  const signedLocked =
                    isAttendanceLocked(worker.id, date);

                  const locked = isFuture || signedLocked;
                  const status = getStatus(worker.id, date);

                  const cellKey = `${worker.id}-${date}`;
                  const saving = savingCell === cellKey;

                  return (
                    <td
                      key={date}
                      className={
                        date === today
                          ? "attendance-today-column"
                          : ""
                      }
                    >
                      <button
                        type="button"
                        className={`attendance-cell-button ${
                          status === "present"
                            ? "is-present"
                            : status === "absent"
                              ? "is-absent"
                              : ""
                        } ${locked ? "is-locked" : ""}`}
                        onClick={() =>
                          markAttendance(worker.id, date)
                        }
                        disabled={saving || locked}
                        title={
                          signedLocked
                            ? "Locked after employee signature"
                            : isFuture
                              ? "Future date"
                              : "Click to update attendance"
                        }
                      >
                        {saving ? (
                          <span>...</span>
                        ) : status === "present" ? (
                          <span className="attendance-status-sticker present-sticker">
                            <Check size={17} />
                          </span>
                        ) : status === "absent" ? (
                          <span className="attendance-status-sticker absent-sticker">
                            <X size={17} />
                          </span>
                        ) : locked ? (
                          <span className="attendance-locked-icon">
                            <Lock size={11} />
                          </span>
                        ) : null}
                      </button>
                    </td>
                  );
                })}

                <td
                  className="attendance-sign-column"
                  style={{
                    width: "68px",
                    minWidth: "68px",
                    maxWidth: "68px",
                    padding: "2px",
                    textAlign: "center",
                    verticalAlign: "middle",
                  }}
                >
                  {signed && signature?.signature_data ? (
                    <img
                      src={signature.signature_data}
                      alt="Employee signature"
                      title="Employee signed their attendance"
                      style={{
                        display: "block",
                        width: "58px",
                        height: "28px",
                        maxWidth: "100%",
                        objectFit: "contain",
                        objectPosition: "center",
                        margin: "0 auto",
                      }}
                    />
                  ) : signed ? (
                    <span
                      className="attendance-signature-badge is-signed"
                      title="Employee signed"
                      style={{
                        display: "inline-flex",
                        justifyContent: "center",
                        padding: "3px 5px",
                        fontSize: "10px",
                      }}
                    >
                      <Check size={12} />
                    </span>
                  ) : authorized ? (
                    <button
                      type="button"
                      className="attendance-signature-action"
                      onClick={() => startSignature(worker)}
                      title="Collect employee signature"
                      style={{
                        width: "58px",
                        minWidth: "0",
                        minHeight: "27px",
                        padding: "3px",
                        justifyContent: "center",
                        fontSize: "10px",
                        gap: "3px",
                        margin: "0 auto",
                      }}
                    >
                      <PenLine size={12} />
                      Sign
                    </button>
                  ) : (
                    <span
                      title="Authorization is available in the Employee Attendance Signatures section below"
                      style={{
                        color: "#a5b2ac",
                        fontSize: "13px",
                      }}
                    >
                      —
                    </span>
                  )}
                </td>

                <td className="attendance-total-cell">
                  {totals.present}
                </td>
              </tr>
            );
          })}

          <tr className="attendance-daily-total-row">
            <td className="attendance-worker-name attendance-daily-total-label">
              TOTAL PRESENT
            </td>

            {dates.map((date) => (
              <td
                key={date}
                className={
                  date === today ? "attendance-today-column" : ""
                }
              >
                <strong className="attendance-daily-total-number">
                  {getDailyPresentTotal(date)}
                </strong>
              </td>
            ))}

            <td className="attendance-sign-column">—</td>

            <td className="attendance-total-cell attendance-daily-grand-total"></td>
          </tr>
        </tbody>
      </table>
    );
  }

  /* =====================================================
     PAGE UI
  ===================================================== */

  return (
    <div className="supervisor-app">
      <SupervisorHeader
        onMenuToggle={() =>
          setSidebarOpen((open) => !open)
        }
        onSignOut={handleLogout}
      />

      <SupervisorSidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <main className="supervisor-main-content attendance-page">

        <div className="attendance-page-header">
          <div>
            <span className="attendance-eyebrow">
              SUPERVISOR WORKSPACE
            </span>

            <h1>Attendance Management</h1>

            <p>
              Record, manage and verify your workers' attendance.
            </p>
          </div>

          <button
            type="button"
            className="attendance-refresh-button"
            onClick={handleRefresh}
            disabled={loading}
          >
            <RefreshCw size={17} />
            Refresh
          </button>
        </div>

        {error && (
          <div className="attendance-message attendance-error">
            <AlertCircle size={18} />
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError("")}
              aria-label="Dismiss error"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {success && (
          <div className="attendance-message attendance-success">
            <Check size={18} />
            <span>{success}</span>
            <button
              type="button"
              onClick={() => setSuccess("")}
              aria-label="Dismiss success"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* GROUP */}

        <section className="attendance-toolbar">
          <div className="attendance-filter">
            <label htmlFor="attendance-group">
              Select Group
            </label>

            <select
              id="attendance-group"
              value={selectedGroup}
              onChange={(e) => {
                setSelectedGroup(e.target.value);
                setAttendanceSubmitPrompt(null);
                setSelectedManageWorker(null);
                setWorkerSearch("");
                setEditWorkerName("");
              }}
              disabled={loading || submittingAttendance || groups.length === 0}
            >
              {groups.length === 0 ? (
                <option value="">No assigned groups</option>
              ) : (
                groups.map((group) => (
                  <option
                    key={group.id}
                    value={group.id}
                    className="notranslate"
                    translate="no"
                  >
                    {group.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="attendance-filter">
            <label>Attendance Month</label>

            <div className="attendance-month-input" aria-label="Attendance month">
              <button
                type="button"
                className="attendance-month-nav"
                onClick={() => changeMonth(-1)}
                disabled={loading || submittingAttendance || Boolean(savingCell)}
                aria-label={`Go to previous month, ${formatMonth(shiftMonth(selectedMonth, -1))}`}
                title="Previous month"
              >
                <ChevronLeft size={18} />
              </button>
              <CalendarDays size={18} />
              <strong aria-live="polite">{formatMonth(selectedMonth)}</strong>
              <button
                type="button"
                className="attendance-month-nav"
                onClick={() => changeMonth(1)}
                disabled={
                  loading ||
                  submittingAttendance ||
                  Boolean(savingCell) ||
                  selectedMonth >= currentMonth
                }
                aria-label={`Go to next month, ${formatMonth(shiftMonth(selectedMonth, 1))}`}
                title="Next month"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        </section>

        {/* SUMMARY */}

        <section className="attendance-summary">
          <div className="attendance-summary-card">
            <div className="attendance-summary-icon total-icon">
              <Users size={22} />
            </div>
            <div>
              <span>Total Workers</span>
              <strong>{workers.length}</strong>
            </div>
          </div>

          <div className="attendance-summary-card">
            <div className="attendance-summary-icon present-icon">
              <Check size={22} />
            </div>
            <div>
              <span>Present Days</span>
              <strong>{presentCount}</strong>
            </div>
          </div>

          <div className="attendance-summary-card">
            <div className="attendance-summary-icon absent-icon">
              <X size={22} />
            </div>
            <div>
              <span>Absent Days</span>
              <strong>{absentCount}</strong>
            </div>
          </div>

          <div className="attendance-summary-card">
            <div className="attendance-summary-icon marked-icon">
              <CalendarDays size={22} />
            </div>
            <div>
              <span>Marked Days</span>
              <strong>{markedCount} / {totalPossible}</strong>
            </div>
          </div>
        </section>

        {/* ADD WORKER */}

        <section className="attendance-worker-section">
          <div className="attendance-section-heading">
            <div>
              <h2>Add Worker</h2>
              <p>Add a worker to your assigned group.</p>
            </div>
          </div>

          <form
            className="attendance-add-worker-form"
            onSubmit={handleAddWorker}
          >
            <div className="attendance-worker-input">
              <Users size={19} />

              <input
                type="text"
                placeholder="Enter worker's full name"
                value={workerName}
                onChange={(e) => setWorkerName(e.target.value)}
                required
                disabled={!selectedGroup}
              />
            </div>

            <button
              type="submit"
              disabled={addingWorker || !selectedGroup}
            >
              <UserPlus size={18} />
              {addingWorker ? "Adding..." : "Add Worker"}
            </button>
          </form>

          {/* MANAGE WORKERS */}

          <div className="attendance-manage-workers">
            <button
              type="button"
              className="attendance-manage-toggle"
              onClick={openWorkerManagement}
              disabled={!selectedGroup || workers.length === 0}
            >
              <UserRoundCog size={18} />
              {showWorkerManagement
                ? "Close Worker Management"
                : "Manage Workers"}
              <span className="attendance-manage-count">
                {workers.length}
              </span>
            </button>

            {showWorkerManagement && (
              <div className="attendance-manage-panel">
                <div className="attendance-manage-heading">
                  <div>
                    <h3>Edit or Delete Worker</h3>
                    <p>
                      Search for an employee in{" "}
                      <ProtectedText>{selectedGroupName}</ProtectedText>,
                      then select their name.
                    </p>
                  </div>
                </div>

                <div className="attendance-manage-search">
                  <Search size={19} />

                  <input
                    type="text"
                    placeholder="Search worker by name..."
                    value={workerSearch}
                    onChange={(e) => {
                      setWorkerSearch(e.target.value);
                      setSelectedManageWorker(null);
                      setEditWorkerName("");
                    }}
                    autoComplete="off"
                  />

                  {workerSearch && (
                    <button
                      type="button"
                      onClick={cancelWorkerSelection}
                      aria-label="Clear search"
                    >
                      <X size={17} />
                    </button>
                  )}
                </div>

                {workerSearch.trim() && !selectedManageWorker && (
                  <div className="attendance-manage-results">
                    {filteredWorkers.length > 0 ? (
                      filteredWorkers.map((worker) => (
                        <button
                          type="button"
                          key={worker.id}
                          className="attendance-manage-result"
                          onClick={() => selectWorkerToManage(worker)}
                        >
                          <span className="attendance-manage-avatar notranslate" translate="no">
                            {worker.full_name.charAt(0).toUpperCase()}
                          </span>

                          <span className="attendance-manage-result-info">
                            <strong className="notranslate" translate="no">
                              {worker.full_name}
                            </strong>
                            <small>
                              {worker.worker_code ? (
                                <ProtectedText>
                                  {worker.worker_code}
                                </ProtectedText>
                              ) : (
                                "Employee"
                              )}
                            </small>
                          </span>

                          <ChevronRight size={18} />
                        </button>
                      ))
                    ) : (
                      <div className="attendance-manage-no-results">
                        <Search size={22} />
                        <span>
                          No worker found matching "
                          <ProtectedText>{workerSearch}</ProtectedText>".
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {selectedManageWorker && (
                  <form
                    className="attendance-manage-edit-form"
                    onSubmit={handleUpdateWorkerName}
                  >
                    <div className="attendance-manage-selected">
                      <div className="attendance-manage-avatar notranslate" translate="no">
                        {selectedManageWorker.full_name
                          .charAt(0)
                          .toUpperCase()}
                      </div>

                      <div>
                        <strong>Selected Employee</strong>
                        <span className="notranslate" translate="no">
                          {selectedManageWorker.full_name}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={cancelWorkerSelection}
                        aria-label="Deselect worker"
                      >
                        <X size={17} />
                      </button>
                    </div>

                    <label htmlFor="edit-worker-name">
                      Employee Full Name
                    </label>

                    <input
                      id="edit-worker-name"
                      type="text"
                      value={editWorkerName}
                      onChange={(e) =>
                        setEditWorkerName(e.target.value)
                      }
                      placeholder="Enter new employee name"
                      required
                    />

                    <div className="attendance-manage-actions">
                      <button
                        type="submit"
                        className="attendance-manage-save"
                        disabled={
                          editingWorker ||
                          deletingWorker ||
                          !editWorkerName.trim()
                        }
                      >
                        {editingWorker ? (
                          <RefreshCw size={16} />
                        ) : (
                          <Save size={16} />
                        )}
                        {editingWorker ? "Saving..." : "Save Name"}
                      </button>

                      <button
                        type="button"
                        className="attendance-manage-delete"
                        onClick={handleDeleteWorker}
                        disabled={editingWorker || deletingWorker}
                      >
                        {deletingWorker ? (
                          <RefreshCw size={16} />
                        ) : (
                          <Trash2 size={16} />
                        )}
                        {deletingWorker ? "Deleting..." : "Delete Worker"}
                      </button>
                    </div>
                  </form>
                )}

                {!workerSearch.trim() && !selectedManageWorker && (
                  <div className="attendance-manage-hint">
                    <Search size={22} />
                    <p>
                      Start typing a worker's name to find and select
                      the employee you want to manage.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* ATTENDANCE SHEET */}

        <section className="attendance-sheet-section" ref={attendanceSheetRef}>
          <div className="attendance-sheet-heading">
            <div>
              <h2>{formatMonth(selectedMonth)} Attendance</h2>

              <p>
                <ProtectedText>{selectedGroupName}</ProtectedText>
                {" · "}
                Today: {formatDate(today)}
              </p>
            </div>

            <div className="attendance-sheet-actions">
              <button
                type="button"
                className="attendance-export-button attendance-submit-button"
                onClick={handleSubmitAttendance}
                disabled={
                  loading ||
                  submittingAttendance ||
                  Boolean(savingCell) ||
                  workers.length === 0
                }
              >
                {submittingAttendance ? (
                  <RefreshCw size={15} className="attendance-loading-icon" />
                ) : (
                  <Save size={15} />
                )}
                {submittingAttendance
                  ? "Submitting..."
                  : "Submit Monthly Attendance"}
              </button>

              <button
                type="button"
                className="attendance-export-button attendance-print-button"
                onClick={handlePrintAttendance}
                disabled={loading || workers.length === 0}
              >
                <Printer size={15} />
                Print
              </button>

              <button
                type="button"
                className="attendance-export-button attendance-download-button"
                onClick={handleDownloadAttendance}
                disabled={loading || workers.length === 0}
              >
                <Download size={15} />
                Download CSV
              </button>
            </div>

            <div className="attendance-sheet-legend">
              <span><b className="legend-present">✓</b> Present</span>
              <span><b className="legend-absent">✕</b> Absent</span>
              <span><Lock size={13} /> Locked dates</span>
            </div>
          </div>

          {attendanceSubmitPrompt && (
            <div
              className="attendance-submit-review"
              role="region"
              aria-labelledby="attendance-submit-review-title"
              aria-live="polite"
            >
              <div className="attendance-submit-review-heading">
                <AlertCircle size={21} />
                <div>
                  <h3 id="attendance-submit-review-title">
                    Attendance needs review
                  </h3>
                  <p>
                    {attendanceSubmitPrompt.records.length}{" "}
                    {attendanceSubmitPrompt.records.length === 1
                      ? "attendance date"
                      : "attendance dates"}{" "}
                    without a mark{" "}
                    for {attendanceSubmitPrompt.workers.length}{" "}
                    {attendanceSubmitPrompt.workers.length === 1 ? "worker" : "workers"}{" "}
                    in {formatMonth(attendanceSubmitPrompt.month)}.
                  </p>
                </div>
              </div>

              <p className="attendance-submit-review-instructions">
                Review the day numbers below. Choose <strong>Mark manually</strong>{" "}
                to update them in the attendance table, or choose{" "}
                <strong>Okay, mark absent</strong> to set all of them to absent.
                Future and locked dates are not included.
              </p>

              <ul className="attendance-submit-review-list">
                {attendanceSubmitPrompt.workers.map(({ id, name, days }) => (
                  <li key={id}>
                    <ProtectedText>{name}</ProtectedText>
                    <span>Days: {days.join(", ")}</span>
                  </li>
                ))}
              </ul>

              <div className="attendance-submit-review-actions">
                <button
                  type="button"
                  className="attendance-review-manual"
                  onClick={continueToManualAttendance}
                  disabled={submittingAttendance}
                >
                  Mark manually
                </button>
                <button
                  type="button"
                  className="attendance-review-confirm"
                  onClick={confirmAttendanceSubmission}
                  disabled={submittingAttendance}
                >
                  {submittingAttendance ? (
                    <RefreshCw size={15} className="attendance-loading-icon" />
                  ) : (
                    <Check size={15} />
                  )}
                  {submittingAttendance ? "Submitting..." : "Okay, mark absent"}
                </button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="attendance-empty-state">
              <RefreshCw className="attendance-loading-icon" size={25} />
              <p>Loading attendance...</p>
            </div>
          ) : groups.length === 0 ? (
            <div className="attendance-empty-state">
              <Users size={32} />
              <h3>No Group Assigned</h3>
              <p>Contact your administrator to assign you to a group.</p>
            </div>
          ) : workers.length === 0 ? (
            <div className="attendance-empty-state">
              <Users size={32} />
              <h3>No Workers Yet</h3>
              <p>Add workers to begin recording attendance.</p>
            </div>
          ) : (
            <>
              <div className="attendance-month-view">
                <div className="attendance-table-wrapper">
                  {renderAttendanceTable(monthDates)}
                </div>
              </div>

              <div className="attendance-week-view">
                <div className="attendance-week-navigation">
                  <button
                    type="button"
                    onClick={showPreviousWeek}
                    disabled={selectedWeekIndex === 0}
                  >
                    <ChevronLeft size={18} />
                    Previous
                  </button>

                  <div className="attendance-week-title">
                    <strong>
                      Week {selectedWeekIndex + 1} of {monthWeeks.length}
                    </strong>
                    <span>
                      {currentWeek.length
                        ? `${currentWeek[0]} – ${currentWeek[currentWeek.length - 1]}`
                        : ""}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={showNextWeek}
                    disabled={
                      selectedWeekIndex >= monthWeeks.length - 1
                    }
                  >
                    Next
                    <ChevronRight size={18} />
                  </button>
                </div>

                {renderAttendanceTable(currentWeek, true)}

                <div className="attendance-week-dots">
                  {monthWeeks.map((week, index) => (
                    <button
                      key={week[0]}
                      type="button"
                      className={
                        index === selectedWeekIndex ? "active" : ""
                      }
                      onClick={() => setSelectedWeekIndex(index)}
                      aria-label={`Show week ${index + 1}`}
                    />
                  ))}
                </div>
              </div>
            </>
          )}

          <p className="attendance-instruction">
            Future dates are locked. Once an employee signs, dates up
            to their signing date are locked. Later dates remain
            available for attendance recording.
          </p>
        </section>

        {/* EMPLOYEE SIGNATURE MANAGEMENT */}

        <section className="attendance-signature-section">
          <div className="attendance-signature-heading">
            <div>
              <span>EMPLOYEE VERIFICATION</span>
              <h2>Employee Attendance Signatures</h2>
              <p>
                Authorize employees and collect their signatures.
                Employees can sign on your phone or through a secure
                link on their own phone.
              </p>
            </div>

            <div className="attendance-signature-month">
              {formatMonth(selectedMonth)}
            </div>
          </div>

          <p className="attendance-signature-note">
            Only days marked Present count as worked days. Absent and
            days without an attendance mark are not included in the worked-day total.
          </p>

          {workers.length === 0 ? (
            <p className="attendance-signature-empty">
              Add workers to begin verification.
            </p>
          ) : (
            <div className="attendance-signature-list">
              {workers.map((worker) => {
                const record = getWorkerSignature(worker.id);

                const signed = record?.status === "signed";
                const authorized = record?.status === "authorized";
                const totals = getWorkerTotals(worker.id);

                const isUnauthorizing =
                  unauthorizingWorker === worker.id;

                return (
                  <article
                    className="attendance-signature-worker"
                    key={worker.id}
                  >
                    <div className="attendance-signature-person">
                      <strong className="notranslate" translate="no">
                        {worker.full_name}
                      </strong>

                      <span>
                        {worker.worker_code ? (
                          <ProtectedText>{worker.worker_code}</ProtectedText>
                        ) : (
                          "Employee"
                        )}
                        {" · "}
                        <ProtectedText>{selectedGroupName}</ProtectedText>
                      </span>

                      <small>
                        Worked days: <strong>{totals.present}</strong>
                        {" · "}
                        Absent days: {totals.absent}
                      </small>

                      {record?.signed_at && (
                        <small>
                          Signed: {new Date(
                            record.signed_at
                          ).toLocaleString()}
                        </small>
                      )}

                      {record?.authorized_at && !signed && (
                        <small>
                          Authorized: {new Date(
                            record.authorized_at
                          ).toLocaleString()}
                        </small>
                      )}
                    </div>

                    <div className="attendance-signature-status">
                      <span
                        className={`attendance-signature-badge ${
                          signed
                            ? "is-signed"
                            : authorized
                              ? "is-authorized"
                              : ""
                        }`}
                      >
                        {signed
                          ? "Signed"
                          : authorized
                            ? "Awaiting signature"
                            : "Not authorized"}
                      </span>

                      {signed ? (
                        <button
                          type="button"
                          className="attendance-signature-done"
                          disabled
                        >
                          <Check size={16} />
                          Completed
                        </button>
                      ) : authorized ? (
                        <>
                          <button
                            type="button"
                            className="attendance-signature-action"
                            onClick={() => startSignature(worker)}
                            disabled={isUnauthorizing || savingSignature}
                          >
                            <PenLine size={16} />
                            Sign on this phone
                          </button>

                          <button
                            type="button"
                            className="attendance-signature-action"
                            onClick={() =>
                              generateEmployeeSigningLink(worker)
                            }
                            disabled={
                              generatingLinkFor === worker.id ||
                              isUnauthorizing
                            }
                          >
                            <Link2 size={16} />
                            {generatingLinkFor === worker.id
                              ? "Generating..."
                              : "Generate sign link"}
                          </button>

                          <button
                            type="button"
                            className="attendance-signature-action"
                            onClick={() =>
                              unauthorizeMonthlySignature(worker)
                            }
                            disabled={
                              savingSignature ||
                              loading ||
                              isUnauthorizing ||
                              generatingLinkFor === worker.id
                            }
                            style={{
                              border: "1px solid #efb3b3",
                              background: "#fff5f5",
                              color: "#a83232",
                            }}
                          >
                            {isUnauthorizing ? (
                              <RefreshCw size={16} />
                            ) : (
                              <X size={16} />
                            )}
                            {isUnauthorizing
                              ? "Unauthorizing..."
                              : "Unauthorize signing"}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="attendance-signature-action"
                          onClick={() =>
                            authorizeMonthlySignature(worker)
                          }
                          disabled={savingSignature || loading}
                        >
                          <Check size={16} />
                          Authorize signing
                        </button>
                      )}
                    </div>

                    {employeeSigningLinks[worker.id]?.url &&
                      !signed &&
                      authorized && (
                        <div className="attendance-employee-link-panel">
                          <label>Employee signing link</label>

                          <input
                            type="text"
                            readOnly
                            value={employeeSigningLinks[worker.id].url}
                            onFocus={(e) => e.target.select()}
                            className="notranslate"
                            translate="no"
                          />

                          <div className="attendance-employee-link-actions">
                            <button
                              type="button"
                              className="attendance-signature-action"
                              onClick={() =>
                                copyEmployeeSigningLink(worker.id)
                              }
                            >
                              <Copy size={15} />
                              Copy link
                            </button>

                            <a
                              className="attendance-signature-action"
                              href={`https://wa.me/?text=${encodeURIComponent(
                                `*${getCompanyName()}*\nHello ${worker.full_name}, please review and sign your ${formatMonth(selectedMonth)} attendance. Your link is: ${employeeSigningLinks[worker.id].url}`
                              )}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <MessageCircle size={15} />
                              WhatsApp
                            </a>
                          </div>

                          <small>
                            Expires: {new Date(
                              employeeSigningLinks[worker.id].expiresAt
                            ).toLocaleString()}
                          </small>
                        </div>
                      )}
                  </article>
                );
              })}
            </div>
          )}

          <p className="attendance-signature-note">
            Each employee can sign once per month. After signing,
            the attendance snapshot up to the signing date is locked.
          </p>
        </section>
      </main>

      {/* SIGNATURE BOARD MODAL */}

      {signingWorker && (
        <div
          className="attendance-signature-overlay"
          role="presentation"
          onClick={(event) => {
            if (
              event.target === event.currentTarget &&
              !savingSignature
            ) {
              setSigningWorker(null);
            }
          }}
        >
          <section
            className="attendance-signature-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="attendance-signature-title"
          >
            <div className="attendance-signature-modal-heading">
              <div>
                <span>EMPLOYEE SIGN-OFF</span>

                <h2
                  id="attendance-signature-title"
                  className="notranslate"
                  translate="no"
                >
                  {signingWorker.full_name}
                </h2>

                <p>
                  <ProtectedText>{selectedGroupName}</ProtectedText>
                  {" · "}
                  {formatMonth(selectedMonth)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSigningWorker(null)}
                disabled={savingSignature}
                aria-label="Close signature board"
              >
                <X size={20} />
              </button>
            </div>

            <div className="attendance-signature-review">
              <h3>Attendance review</h3>

              <div className="attendance-signature-review-grid">
                <div>
                  <span>Days worked</span>
                  <strong>
                    {getWorkerTotals(signingWorker.id).present}
                  </strong>
                </div>

                <div>
                  <span>Days absent</span>
                  <strong>
                    {getWorkerTotals(signingWorker.id).absent}
                  </strong>
                </div>

                <div>
                  <span>No record</span>
                  <strong>
                    {Math.max(
                      0,
                      Number(today.slice(-2)) -
                        getWorkerTotals(signingWorker.id).present -
                        getWorkerTotals(signingWorker.id).absent
                    )}
                  </strong>
                </div>
              </div>

              <p>
                The employee confirms the attendance recorded up to{" "}
                {formatDate(today)}.
              </p>
            </div>

            <p className="attendance-signature-prompt">
              Ask the employee to review the attendance figures
              before signing below using their finger, mouse or stylus.
            </p>

            <div className="attendance-signature-canvas-wrap">
              <canvas
                ref={signatureCanvasRef}
                className="attendance-signature-canvas"
                width={900}
                height={260}
                onPointerDown={handleSignaturePointerDown}
                onPointerMove={handleSignaturePointerMove}
                onPointerUp={handleSignaturePointerUp}
                onPointerCancel={handleSignaturePointerUp}
                onPointerLeave={handleSignaturePointerUp}
              />

              <span>Employee signature</span>
            </div>

            <div className="attendance-signature-modal-actions">
              <button
                type="button"
                className="attendance-signature-clear"
                onClick={clearSignatureCanvas}
                disabled={savingSignature}
              >
                <Trash2 size={16} />
                Clear
              </button>

              <button
                type="button"
                className="attendance-signature-cancel"
                onClick={() => setSigningWorker(null)}
                disabled={savingSignature}
              >
                Cancel
              </button>

              <button
                type="button"
                className="attendance-signature-save"
                onClick={saveMonthlySignature}
                disabled={savingSignature}
              >
                <Check size={17} />
                {savingSignature ? "Saving..." : "Confirm and sign"}
              </button>
            </div>
          </section>
        </div>
      )}

      <SupervisorFooter />
    </div>
  );
}

export default Attendance;
