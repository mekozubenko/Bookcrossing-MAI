import { setBotLink } from "../botLink";
import { isMockMode, mockRegister } from "../auth";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { API_URL, getSession, readCsrfToken } from "../api";

export default function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    login: "",
    password: "",
    confirmPassword: "",
    contact_type: "telegram",
    contact_value: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [channels, setChannels] = useState(null);

  useEffect(() => {
    if (isMockMode()) return;
    const controller = new AbortController();
    fetch("/users/api/channels/", { signal: controller.signal, cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setChannels(data);
        if (!data.telegram && data.phone_number) {
          setForm((prev) => ({ ...prev, contact_type: "phone_number" }));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setChannels({ failed: true });
      });
    return () => controller.abort();
  }, []);

  if (!isMockMode() && !channels) {
    return <main><p role="status">Проверяем способы регистрации…</p></main>;
  }
  if (channels && !channels.telegram && !channels.phone_number) {
    return <main className="auth-page">
      <h1>Регистрация</h1>
      <p role="alert">{channels.failed ? "Сервер не отвечает. Обновите страницу позже."
        : "Подтверждение контактов временно недоступно. Попробуйте позже."}</p>
      <a href="/login">Войти в существующий аккаунт</a>
    </main>;
  }

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
      ...(name === "contact_type" ? { contact_value: "" } : {}),
    }));

    setError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (form.password.length < 12) {
      setError("Пароль должен содержать минимум 12 символов.");
      return;
    }

    if (form.password !== form.confirmPassword) {
      setError("Пароли не совпадают.");
      return;
    }

    setLoading(true);

    try {
      if (isMockMode()) {
        if (!form.contact_value.trim()) {
          throw new Error("Укажите контакт.");
        }

        await mockRegister(form.login, form.password);
        navigate("/account", { replace: true });
        return;
      }
      await getSession();
      const response = await fetch(`${API_URL}/users/api/register/`, {
        method: "POST",
        credentials: "include",
        headers: {
          "X-CSRFToken": readCsrfToken(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          login: form.login.trim(),
          password: form.password,
          contact_type: form.contact_type,
          contact_value: form.contact_value.trim(),
        }),
      });

      if (response.status === 429) throw new Error("Слишком много попыток. Подождите перед повторной отправкой.");
      const data = await response.json().catch(() => null);
      if (!data) throw new Error("Не удалось завершить регистрацию. Обновите страницу и повторите попытку.");

      if (!response.ok) {
        const detail = Object.values(data)
          .flat()
          .map(String)
          .join(" ");
        throw new Error(detail || "Ошибка регистрации.");
      }

      setBotLink(data.bot_url);
      navigate("/verification", {
        replace: true,
        state: {
          contactType: form.contact_type,
          verificationId: data.verification_id,
        },
      });
    } catch (err) {
      setError(err.message || "Не удалось выполнить запрос.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <h1>Регистрация</h1>
      <p className="auth-description">
        Создайте аккаунт, чтобы размещать книги
        и управлять своими объявлениями.
      </p>

      <p>Пароль от 12 символов. Для входа подтвердите контакт. <a href="/privacy">Как используются данные</a></p>
      <form className="listing-form" onSubmit={handleSubmit}>
        <div>
          <label htmlFor="login">Логин</label>
          <input
            id="login"
            name="login"
            value={form.login}
            onChange={handleChange}
            autoComplete="username"
            minLength={3}
            maxLength={150}
            required
          />
        </div>

        <div>
          <label htmlFor="password">Пароль</label>
          <input
            id="password"
            name="password"
            type="password"
            value={form.password}
            onChange={handleChange}
            autoComplete="new-password"
            maxLength={128}
            minLength={12}
            required
          />
        </div>

        <div>
          <label htmlFor="confirmPassword">
            Повторите пароль
          </label>
          <input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            value={form.confirmPassword}
            onChange={handleChange}
            autoComplete="new-password"
            maxLength={128}
            required
          />
        </div>

        <div>
          <label htmlFor="contact_type">Способ связи</label>
          <select
            id="contact_type"
            name="contact_type"
            value={form.contact_type}
            onChange={handleChange}
          >
            {(!channels || channels.telegram) && <option value="telegram">Telegram</option>}
            {(!channels || channels.phone_number) && <option value="phone_number">Номер телефона</option>}
          </select>
        </div>

        <div>
          <label htmlFor="contact_value">
            {form.contact_type === "telegram"
              ? "Telegram username"
              : "Номер телефона"}
          </label>
          <input
            id="contact_value"
            name="contact_value"
            type={
              form.contact_type === "phone_number"
                ? "tel"
                : "text"
            }
            placeholder={
              form.contact_type === "telegram"
                ? "@username"
                : "+79991234567"
            }
            value={form.contact_value}
            onChange={handleChange}
            maxLength={100}
            required
          />
        </div>

        {error && (
          <p className="form-error" role="alert">{error}</p>
        )}

        <button
          className="form-button"
          type="submit"
          disabled={loading}
        >
          {loading ? "Регистрация..." : "Зарегистрироваться"}
        </button>
      </form>
    </main>
  );
}
