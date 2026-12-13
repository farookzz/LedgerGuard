import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { isApiEnabled, loginUser, saveSession } from "../services/authApi";
import "./Login.css";

type FormErrors = { tenantId?: string; email?: string; password?: string };
type Status = "idle" | "loading" | "error" | "success";

export default function Login() {
  const navigate = useNavigate();
  const [tenantId, setTenantId] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");

  const validate = (): FormErrors => {
    const newErrors: FormErrors = {};
    if (isApiEnabled && !tenantId.trim()) {
      newErrors.tenantId = "Tenant ID is required";
    }
    if (!email.trim()) {
      newErrors.email = "Work email is required";
    } else if (!/^\S+@\S+\.\S+$/.test(email)) {
      newErrors.email = "Enter a valid email address";
    }
    if (!password) {
      newErrors.password = "Password is required";
    }
    return newErrors;
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage("");

    const validationErrors = validate();
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      setStatus("idle");
      return;
    }

    setStatus("loading");
    try {
      const result = await loginUser(tenantId.trim(), email.trim(), password);
      saveSession(result.token, result.user);
      setStatus("success");
      setMessage("Login successful! Redirecting...");
      setTimeout(() => navigate("/dashboard"), 800);
    } catch (err) {
      setStatus("error");
      setMessage(
        err instanceof Error ? err.message : "Something went wrong. Try again."
      );
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-brand">
          <div className="login-logo">LG</div>
          <h1>LedgerGuard</h1>
          <p>Secure Billing &amp; Usage Management</p>
        </div>

        <h2>Sign in to your account</h2>

        {message && (
          <div className={`alert alert-${status}`} role="alert">
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          {isApiEnabled && (
            <div className="form-group">
              <label htmlFor="tenantId">Tenant ID</label>
              <input
                id="tenantId"
                type="text"
                placeholder="Your organisation ID"
                value={tenantId}
                onChange={(e) => setTenantId(e.target.value)}
                className={errors.tenantId ? "input-error" : ""}
                disabled={status === "loading"}
                autoComplete="organization"
              />
              {errors.tenantId && (
                <span className="error-text">{errors.tenantId}</span>
              )}
            </div>
          )}

          <div className="form-group">
            <label htmlFor="email">Work email</label>
            <input
              id="email"
              type="email"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={errors.email ? "input-error" : ""}
              disabled={status === "loading"}
              autoComplete="email"
            />
            {errors.email && <span className="error-text">{errors.email}</span>}
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <div className="password-wrapper">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={errors.password ? "input-error" : ""}
                disabled={status === "loading"}
                autoComplete="current-password"
              />
              <button
                type="button"
                className="toggle-btn"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            {errors.password && (
              <span className="error-text">{errors.password}</span>
            )}
          </div>

          <div className="form-row">
            <label className="remember">
              <input type="checkbox" /> Remember me
            </label>
            <a href="#" className="link">
              Forgot password?
            </a>
          </div>

          <button
            type="submit"
            className="submit-btn"
            disabled={status === "loading"}
          >
            {status === "loading" ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <p className="footer-text">
          Protected by tenant-level data isolation and encryption.
        </p>
      </div>
    </div>
  );
}