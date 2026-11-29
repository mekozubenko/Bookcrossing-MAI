import { Link, NavLink } from "react-router-dom";
import {
  isMockMode,
  useMockAuth,
  mockLogout,
} from "../auth";

import { useNavigate } from "react-router-dom";

function Header() {
  const isAuthenticated = useMockAuth();
  const navigate = useNavigate();

  function handleLogout() {
    mockLogout();
    navigate("/", { replace: true });
  }
  return (
    <header className="site-header">
      <Link className="site-brand" to="/">Буккроссинг МАИ</Link>
      <nav className="site-nav" aria-label="Главное меню">
        <NavLink className={({ isActive }) => `nav-link ${isActive ? "nav-link-active" : ""}`} to="/catalog">Найти книгу</NavLink>
        <NavLink className={({ isActive }) => `nav-link ${isActive ? "nav-link-active" : ""}`} to="/give">Отдать книгу</NavLink>
        {isAuthenticated || !isMockMode() ? (
          <>
            <NavLink
              className={({ isActive }) =>
                `nav-link ${isActive ? "nav-link-active" : ""}`
              }
              to="/account"
            >
              Личный кабинет
            </NavLink>

            {isMockMode() && (
              <button
                className="nav-link logout-button"
                onClick={handleLogout}
                type="button"
              >
                Выйти
              </button>
            )}
          </>
        ) : (
          <NavLink
            className={({ isActive }) =>
              `nav-link ${isActive ? "nav-link-active" : ""}`
            }
            to="/login"
          >
            Войти
          </NavLink>
        )}
      </nav>
    </header>
  );
}

export default Header;
