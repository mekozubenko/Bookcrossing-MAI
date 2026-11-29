
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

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

    let active = true;

    async function checkStatus() {
      try {
        const response = await fetch(
          `${API_URL}/users/api/telegram/verification/${verificationId}/`,
          { credentials: "include" }
        );

        if (!response.ok) {
          throw new Error("Не удалось проверить статус.");
        }

        const data = await response.json();

        if (active) {
          setStatus(data.status);
          setError("");
        }
      } catch (err) {
        if (active) setError(err.message);
      }
    }

    checkStatus();

    const interval = setInterval(checkStatus, 3000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [verificationId, contactType]);

  if (!state) {
    return (
      <main className="auth-page">
        <h1>Подтверждение контакта</h1>
        <p>Данные проверки недоступны. Вернитесь к регистрации.</p>
        <Link to="/register">Регистрация</Link>
      </main>
    );
  }

  if (contactType === "phone_number") {
    return (
      <main className="auth-page">
        <h1>Подтверждение телефона</h1>
        <p>
          Для вашего номера запущена проверка.
          Ввод SMS-кода подключим отдельным шагом.
        </p>
      </main>
    );
  }

  return (
    <main className="auth-page">
      <h1>Подтверждение Telegram</h1>

      {status === "verified" ? (
        <p className="auth-success">
          Telegram подтверждён! Теперь можно войти в аккаунт.
        </p>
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
