import { useEffect, useState } from "react";
import { Navigate, Outlet } from "react-router-dom";
import { clearSession, getMe, getToken, saveUser } from "../services/authApi";

type State = "checking" | "ok" | "denied";

export default function ProtectedRoute() {
  const [state, setState] = useState<State>(getToken() ? "checking" : "denied");

  useEffect(() => {
    if (!getToken()) return;
    let active = true;
    getMe()
      .then((user) => {
        if (!active) return;
        saveUser(user);
        setState("ok");
      })
      .catch(() => {
        clearSession();
        if (active) setState("denied");
      });
    return () => {
      active = false;
    };
  }, []);

  if (state === "checking") {
    return <p style={{ padding: 24 }}>Checking your session...</p>;
  }
  if (state === "denied") {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
}