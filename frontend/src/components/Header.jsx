import { Link, NavLink } from "react-router-dom";
import { useSession } from "../auth";

function Header() {
  const { status } = useSession();
  return (
    <header className="site-header">
      <Link className="site-brand" to="/">Буккроссинг МАИ</Link>
      <nav className="site-nav" aria-label="Главное меню">
        <NavLink className={({ isActive }) => `nav-link ${isActive ? "nav-link-active" : ""}`} to="/catalog">Найти книгу</NavLink>
        <NavLink className={({ isActive }) => `nav-link ${isActive ? "nav-link-active" : ""}`} to="/give">Отдать книгу</NavLink>
        {status === "authenticated" ? (
          <>
            <NavLink
              className={({ isActive }) =>
                `nav-link ${isActive ? "nav-link-active" : ""}`
              }
              to="/account"
            >
              Личный кабинет
            </NavLink>

          </>
        ) : status !== "loading" && (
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
