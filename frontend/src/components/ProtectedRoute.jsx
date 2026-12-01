import { Navigate, useLocation } from "react-router-dom";
import { useSession } from "../auth";

export default function ProtectedRoute({ children }) {
  const { status, error } = useSession();
  const { pathname } = useLocation();

  if (status === "loading") {
    return <main><p role="status">Проверяем вход…</p></main>;
  }

  if (status === "error") {
    return (
      <main>
        <p className="form-error" role="alert">{error}</p>
        <button type="button" onClick={() => window.location.reload()}>Повторить</button>
      </main>
    );
  }

  if (status === "guest") {
    return <Navigate to="/login" state={{ returnTo: pathname }} replace />;
  }

  return children;
}
