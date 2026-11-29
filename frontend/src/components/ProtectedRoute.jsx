import { Navigate } from "react-router-dom";
import { isMockMode, useMockAuth } from "../auth";

export default function ProtectedRoute({ children }) {
  const isAuthenticated = useMockAuth();

  if (isMockMode() && !isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return children;
}