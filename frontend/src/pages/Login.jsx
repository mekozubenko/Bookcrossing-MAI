import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { isMockMode, mockLogin } from "../auth";
import { loginWithDjango } from "../api";

export default function Login() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const returnTo = state?.returnTo === "/give" ? "/give" : "/account";

  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    setError("");
    setLoading(true);

    try {
      if (isMockMode()) {
        await mockLogin(login, password);
      } else {
        await loginWithDjango(login, password);
      }
      navigate(returnTo, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <h1>Вход в аккаунт</h1>

      <p className="auth-description">
        Войдите, чтобы управлять своими объявлениями
        и размещать книги.
      </p>

      <form
        className="listing-form auth-form"
        onSubmit={handleSubmit}
      >
        <div>
          <label htmlFor="login">Логин</label>
          <input
            id="login"
            type="text"
            autoComplete="username"
            placeholder="Введите логин"
            value={login}
            onChange={(event) => setLogin(event.target.value)}
            required
          />
        </div>

        <div>
          <label htmlFor="password">Пароль</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            placeholder="Введите пароль"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </div>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <button
          className="form-button"
          type="submit"
          disabled={loading}
        >
          {loading ? "Выполняется вход..." : "Войти"}
        </button>

        <p className="auth-login-link">
          Нет аккаунта?{" "}
          <Link to="/register">Зарегистрироваться</Link>
        </p>
      </form>

      {isMockMode() && (
        <p className="auth-demo-note">
          Для зарегистрированного логина используйте пароль от регистрации.
          Для других логинов подойдёт любой непустой пароль
        </p>
      )}
    </main>
  );
}
