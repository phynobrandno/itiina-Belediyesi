
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import "./Login.css";

function Login({ defaultRole = "supervisor" }) {
  const navigate = useNavigate();

  const activeTab = defaultRole;

  const [isRegistering, setIsRegistering] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));

    setError("");
    setSuccess("");
  };

  // CHECK PROFILE AND REDIRECT BASED ON THE DATABASE ROLE
  const redirectUser = async (user) => {
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id, full_name, role, active")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) throw profileError;

    if (!profile) {
      await supabase.auth.signOut();
      throw new Error(
        "Your account profile was not found. Please contact the administrator."
      );
    }

    if (!profile.active) {
      await supabase.auth.signOut();
      throw new Error(
        "Your account is currently inactive. Please contact the administrator."
      );
    }

    const userRole = profile.role?.toLowerCase();

    if (userRole === "admin") {
      navigate("/admin", { replace: true });
    } else if (userRole === "supervisor") {
      navigate("/supervisor", { replace: true });
    } else {
      await supabase.auth.signOut();
      throw new Error("Your account has an invalid role.");
    }
  };

  // LOGIN
  const handleLogin = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");
    setLoading(true);

    try {
      const { data, error: loginError } =
        await supabase.auth.signInWithPassword({
          email: formData.email.trim(),
          password: formData.password,
        });

      if (loginError) throw loginError;

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("id, full_name, role, active")
        .eq("id", data.user.id)
        .maybeSingle();

      if (profileError) throw profileError;

      if (!profile) {
        await supabase.auth.signOut();

        throw new Error(
          "Your account profile was not found. Please contact the administrator."
        );
      }

      if (!profile.active) {
        await supabase.auth.signOut();

        throw new Error(
          "Your account is inactive. Please contact the administrator."
        );
      }

      const userRole = profile.role?.toLowerCase();

      // Verify that the account belongs on this login page.
      if (userRole !== activeTab) {
        await supabase.auth.signOut();

        throw new Error(
          activeTab === "admin"
            ? "This account is not an Admin account."
            : "This account is not a Supervisor account."
        );
      }

      await redirectUser(data.user);
    } catch (err) {
      setError(err.message || "Login failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // SUPERVISOR REGISTRATION ONLY
  const handleRegister = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (activeTab !== "supervisor") {
      setError("Admin registration is not available.");
      return;
    }

    if (!formData.fullName.trim()) {
      setError("Please enter your full name.");
      return;
    }

    if (formData.password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const { data, error: signupError } =
        await supabase.auth.signUp({
          email: formData.email.trim(),
          password: formData.password,
          options: {
            data: {
              full_name: formData.fullName.trim(),
            },
          },
        });

      if (signupError) throw signupError;

      setFormData({
        fullName: "",
        email: "",
        password: "",
        confirmPassword: "",
      });

      setIsRegistering(false);

      // If email confirmation is disabled, Supabase may
      // automatically create a session.
      if (data.session && data.user) {
        await redirectUser(data.user);
        return;
      }

      setSuccess(
        "Your supervisor account has been created. Please check your email to confirm your account before signing in."
      );
    } catch (err) {
      setError(err.message || "Registration failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // FORGOT PASSWORD
  const handleForgotPassword = async () => {
    if (!formData.email.trim()) {
      setError("Please enter your email address first.");
      return;
    }

    setError("");
    setSuccess("");
    setLoading(true);

    try {
      const { error: resetError } =
        await supabase.auth.resetPasswordForEmail(
          formData.email.trim(),
          {
            redirectTo: `${window.location.origin}/reset-password`,
          }
        );

      if (resetError) throw resetError;

      setSuccess(
        "Password reset instructions have been sent to your email."
      );
    } catch (err) {
      setError(
        err.message || "Unable to send password reset email."
      );
    } finally {
      setLoading(false);
    }
  };

  // OPEN REGISTRATION
  const openRegistration = () => {
    setIsRegistering(true);
    setError("");
    setSuccess("");
    setShowPassword(false);

    setFormData({
      fullName: "",
      email: "",
      password: "",
      confirmPassword: "",
    });
  };

  // BACK TO LOGIN
  const backToLogin = () => {
    setIsRegistering(false);
    setError("");
    setSuccess("");
    setShowPassword(false);

    setFormData({
      fullName: "",
      email: "",
      password: "",
      confirmPassword: "",
    });
  };

  return (
    <div className="grass-login-page">
      <div className="grass-login-wrapper">

        {/* BRAND */}
        <div className="grass-login-brand">
          <div className="grass-brand-icon">
            <span>i</span>
          </div>

          <h1>ITina Belediyesi</h1>
          <p>EMPLOYEE MANAGEMENT SYSTEM</p>
        </div>

        {/* LOGIN CARD */}
        <div className="grass-login-card">

          {/* HEADING */}
          <div className="grass-login-heading">
            <h2>
              {isRegistering
                ? "Create Supervisor Account"
                : activeTab === "admin"
                  ? "Admin Login"
                  : "Supervisor Login"}
            </h2>

            <p>
              {isRegistering
                ? "Register your supervisor account to continue."
                : activeTab === "admin"
                  ? "Sign in to access your administration dashboard."
                  : "Sign in to manage employee attendance and work records."}
            </p>
          </div>

          {/* FORM */}
          <form
            onSubmit={isRegistering ? handleRegister : handleLogin}
          >

            {/* FULL NAME */}
            {isRegistering && (
              <div className="grass-form-group">
                <label>Full Name</label>

                <input
                  type="text"
                  name="fullName"
                  placeholder="Enter your full name"
                  value={formData.fullName}
                  onChange={handleChange}
                  autoComplete="name"
                  required
                />
              </div>
            )}

            {/* EMAIL */}
            <div className="grass-form-group">
              <label>Email Address</label>

              <input
                type="email"
                name="email"
                placeholder="Enter your email address"
                value={formData.email}
                onChange={handleChange}
                autoComplete="email"
                required
              />
            </div>

            {/* PASSWORD */}
            <div className="grass-form-group">
              <label>Password</label>

              <div className="grass-password-wrapper">
                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  placeholder="Enter your password"
                  value={formData.password}
                  onChange={handleChange}
                  autoComplete={
                    isRegistering
                      ? "new-password"
                      : "current-password"
                  }
                  required
                />

                <button
                  type="button"
                  className="grass-password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {/* CONFIRM PASSWORD */}
            {isRegistering && (
              <div className="grass-form-group">
                <label>Confirm Password</label>

                <input
                  type={showPassword ? "text" : "password"}
                  name="confirmPassword"
                  placeholder="Confirm your password"
                  value={formData.confirmPassword}
                  onChange={handleChange}
                  autoComplete="new-password"
                  required
                />
              </div>
            )}

            {/* FORGOT PASSWORD */}
            {!isRegistering && (
              <div className="grass-forgot-row">
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  disabled={loading}
                >
                  Forgot password?
                </button>
              </div>
            )}

            {/* ERROR */}
            {error && (
              <div className="grass-message grass-error">
                {error}
              </div>
            )}

            {/* SUCCESS */}
            {success && (
              <div className="grass-message grass-success">
                {success}
              </div>
            )}

            {/* SUBMIT */}
            <button
              type="submit"
              className="grass-submit-button"
              disabled={loading}
            >
              {loading
                ? "Please wait..."
                : isRegistering
                  ? "Create Supervisor Account"
                  : "Sign In"}
            </button>
          </form>

          {/* SUPERVISOR REGISTRATION */}
          {activeTab === "supervisor" && !isRegistering && (
            <div className="grass-register-link">
              <span>Don't have a supervisor account?</span>

              <button
                type="button"
                onClick={openRegistration}
              >
                Create Account
              </button>
            </div>
          )}

          {/* BACK TO LOGIN */}
          {isRegistering && (
            <div className="grass-register-link">
              <span>Already have an account?</span>

              <button
                type="button"
                onClick={backToLogin}
              >
                Back to Login
              </button>
            </div>
          )}

          {/* ADMIN NOTE */}
          {activeTab === "admin" && !isRegistering && (
            <div className="grass-admin-note">
              Admin accounts are created and managed manually through Supabase.
            </div>
          )}
        </div>

        {/* FOOTER */}
        <div className="grass-login-footer">
          <p>© {new Date().getFullYear()} GrassCut Pro.</p>
          <span>Secure Employee Management</span>
        </div>
      </div>
    </div>
  );
}

export default Login;
