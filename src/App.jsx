
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

// Login
import Login from "./page/Login";

// Admin
import AdminDashboard from "./page/AdminDashboard";

// Supervisor
import SupervisorDashboard from "./page/SupervisorDashboard";
import Personel from "./page/Personel";
import Attendance from "./page/Attendance";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Main homepage: Supervisor Login */}
        <Route
          path="/"
          element={<Login defaultRole="supervisor" />}
        />

        {/* Supervisor Login */}
        <Route
          path="/supervisor/Login"
          element={<Login defaultRole="supervisor" />}
        />

        {/* Admin Login */}
        <Route
          path="/admin/Login"
          element={<Login defaultRole="admin" />}
        />

        {/* Admin Dashboard */}
        <Route
          path="/admin"
          element={<AdminDashboard />}
        />

        {/* Supervisor Dashboard */}
        <Route
          path="/supervisor"
          element={<SupervisorDashboard />}
        />

        {/* Supervisor Personnel */}
        <Route
          path="/supervisor/personel"
          element={<Personel />}
        />

        {/* Supervisor Attendance */}
        <Route
          path="/supervisor/attendance"
          element={<Attendance />}
        />

        {/* Unknown routes */}
        <Route
          path="*"
          element={<Navigate to="/" replace />}
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
