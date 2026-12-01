import { useEffect, useState } from "react";
import { getMyListings } from "../api";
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
        await getMyListings({ signal });
        if (!signal.aborted) setSession({ status: "authenticated", error: "" });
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
    refreshSession();

    return () => {
      controller?.abort();
      window.removeEventListener("auth-change", handleSessionChange);
    };
  }, [mockMode]);

  const current = mockMode
    ? { status: mockAuthenticated ? "authenticated" : "guest", error: "" }
    : session;

  return <SessionContext.Provider value={current}>{children}</SessionContext.Provider>;
}
