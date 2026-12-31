
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import Login from "./page/Login";
import AdminDashboard from "./page/AdminDashboard";

import SupervisorDashboard from "./page/SupervisorDashboard";
import Personel from "./page/Personel";
import Attendance from "./page/Attendance";
import AttendanceHistory from "./page/AttendanceHistory";

import WorkerSignature from "./page/WorkerSignature";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Login */}
        <Route
          path="/"
          element={<Login defaultRole="supervisor" />}
        />

        <Route
          path="/supervisor/Login"
          element={<Login defaultRole="supervisor" />}
        />

        <Route
          path="/admin/Login"
          element={<Login defaultRole="admin" />}
        />

        {/* Admin */}
        <Route
          path="/admin"
          element={<AdminDashboard />}
        />

        {/* Supervisor */}
        <Route
          path="/supervisor"
          element={<SupervisorDashboard />}
        />

        <Route
          path="/supervisor/personel"
          element={<Personel />}
        />

        <Route
          path="/supervisor/attendance"
          element={<Attendance />}
        />

        <Route
          path="/supervisor/attendance-records"
          element={<AttendanceHistory />}
        />

        {/* Public employee signature page */}
        <Route
          path="/worker-signature/:token"
          element={<WorkerSignature />}
        />

        {/* Fallback */}
        <Route
          path="*"
          element={<Navigate to="/" replace />}
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
