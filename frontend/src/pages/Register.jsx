import { isMockMode, mockRegister } from "../auth";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { API_URL } from "../api";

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

    if (form.password.length < 8) {
      setError("Пароль должен содержать минимум 8 символов.");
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
      const response = await fetch(`${API_URL}/users/api/register/`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          login: form.login.trim(),
          password: form.password,
          contact_type: form.contact_type,
          contact_value: form.contact_value.trim(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        const detail = Object.values(data)
          .flat()
          .map(String)
          .join(" ");
        throw new Error(detail || "Ошибка регистрации.");
      }

      navigate("/verification", {
        state: {
          contactType: form.contact_type,
          verificationId: data.verification_id,
          botUrl: data.bot_url,
          userId: data.user?.id ?? data.user ?? data.user_id,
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

      <form className="listing-form" onSubmit={handleSubmit}>
        <div>
          <label htmlFor="login">Логин</label>
          <input
            id="login"
            name="login"
            value={form.login}
            onChange={handleChange}
            autoComplete="username"
            maxLength={255}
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
            minLength={8}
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
            <option value="telegram">Telegram</option>
            <option value="phone_number">
              Номер телефона
            </option>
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
