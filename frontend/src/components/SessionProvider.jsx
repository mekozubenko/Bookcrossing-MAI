import { useEffect, useState } from "react";
import { getSession } from "../api";
import { isMockMode, SessionContext, useMockAuth } from "../auth";

const loading = { status: "loading", error: "" };

export default function SessionProvider({ children }) {
  const mockMode = isMockMode();
  const mockAuthenticated = useMockAuth();
  const [session, setSession] = useState(loading);

  useEffect(() => {
    if (mockMode) return;

    let controller;

    async function refreshSession() {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;

      try {
        const user = await getSession({ signal });
        if (!signal.aborted) setSession({
          status: user.authenticated ? "authenticated" : "guest", error: "", user
        });
      } catch (err) {
        if (signal.aborted) return;

        setSession(err.message === "AUTH_REQUIRED"
          ? { status: "guest", error: "" }
          : { status: "error", error: err.message });
      }
    }

    function handleSessionChange() {
      setSession(loading);
      refreshSession();
    }

    window.addEventListener("auth-change", handleSessionChange);
    window.addEventListener("focus", refreshSession);
    refreshSession();

    return () => {
      controller?.abort();
      window.removeEventListener("auth-change", handleSessionChange);
      window.removeEventListener("focus", refreshSession);
    };
  }, [mockMode]);

  const current = mockMode
    ? { status: mockAuthenticated ? "authenticated" : "guest", error: "" }
    : session;

  return <SessionContext.Provider key={current.user?.login ?? "anonymous"} value={current}>{children}</SessionContext.Provider>;
}
