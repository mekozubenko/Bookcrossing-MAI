
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";

import { API_URL, verifyPhoneCode } from "../api";

export default function Verification() {
  const { state } = useLocation();
  const [status, setStatus] = useState("pending");
  const [error, setError] = useState("");

  const verificationId = state?.verificationId;
  const botUrl = state?.botUrl;
  const contactType = state?.contactType;

  useEffect(() => {
    if (contactType !== "telegram" || !verificationId) {
      return;
    }

    const controller = new AbortController();
    let timeoutId;

    async function checkStatus() {
      try {
        const response = await fetch(
          `${API_URL}/users/api/telegram/verification/${verificationId}/`,
          { credentials: "include", signal: controller.signal }
        );

        if (!response.ok) {
          throw new Error("Не удалось проверить статус.");
        }

        const data = await response.json();

        if (controller.signal.aborted) return;

        setStatus(data.status);
        setError("");

        if (data.status === "verified") return;
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err.message);
      }

      timeoutId = setTimeout(checkStatus, 3000);
    }

    checkStatus();

    return () => {
      controller.abort();
      clearTimeout(timeoutId);
    };
  }, [verificationId, contactType]);

  if (!state || (contactType === "telegram" && !verificationId)) {
    return (
      <main className="auth-page">
        <h1>Подтверждение контакта</h1>
        <p>Данные проверки недоступны. Вернитесь к регистрации.</p>
        <Link to="/register">Регистрация</Link>
      </main>
    );
  }

  if (contactType === "phone_number") {
    return <PhoneVerificationForm userId={state.userId} verificationId={verificationId} />;
  }

  return (
    <main className="auth-page">
      <h1>Подтверждение Telegram</h1>

      {status === "verified" ? (
        <>
          <p className="auth-success">Telegram подтверждён!</p>
          <Link className="form-button" to="/login">Войти в аккаунт</Link>
        </>
      ) : (
        <>
          <p className="auth-description">
            Откройте Telegram-бота и нажмите Start.
            После подтверждения страница обновит статус.
          </p>

          {botUrl && (
            <a
              className="form-button auth-telegram-button"
              href={botUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Открыть Telegram
            </a>
          )}

          <p className="auth-description">
            Статус: ожидание подтверждения…
          </p>
        </>
      )}

      {error && <p className="form-error">{error}</p>}
    </main>
  );
}

function PhoneVerificationForm({ userId, verificationId }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [verified, setVerified] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    setError("");
    setSubmitting(true);

    try {
      await verifyPhoneCode({ userId, verificationId, code: code.trim() });
      setVerified(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <h1>Подтверждение телефона</h1>

      {verified ? (
        <>
          <p className="auth-success" role="status">Номер подтверждён.</p>
          <Link className="form-button" to="/login">Войти в аккаунт</Link>
        </>
      ) : userId == null || !verificationId ? (
        <>
          <p className="form-error" role="alert">
            Сервер не вернул данные для проверки номера.
          </p>
          <Link to="/register">Вернуться к регистрации</Link>
        </>
      ) : (
        <form className="listing-form" onSubmit={handleSubmit}>
          <div>
            <label htmlFor="sms-code">Код из SMS</label>
            <input
              id="sms-code"
              name="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]+"
              value={code}
              onChange={(event) => {
                setCode(event.target.value);
                setError("");
              }}
              disabled={submitting}
              required
            />
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="form-button" disabled={submitting}>
            {submitting ? "Проверяем код…" : "Подтвердить номер"}
          </button>
        </form>
      )}
    </main>
  );
}
