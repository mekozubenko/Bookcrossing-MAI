
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getMyListings, deleteMyListing } from "../api";
import { isMockMode } from "../auth";

function getCsrfToken() {
  const cookie = document.cookie
    .split("; ")
    .find((item) => item.startsWith("csrftoken="));

  return cookie
    ? decodeURIComponent(cookie.split("=").slice(1).join("="))
    : "";
}

export default function Account() {
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    let active = true;

    async function loadListings() {
      try {
        const data = await getMyListings();

        if (active) {
          setListings(data);
        }
      } catch (err) {
        if (active) {
          setError(err.message);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadListings();

    return () => {
      active = false;
    };
  }, []);

  async function handleDelete(listing) {
    const confirmed = window.confirm(
      `Удалить объявление «${listing.title}»?`
    );

    if (!confirmed) return;

    setDeletingId(listing.id);
    setError("");

    try {
      const csrfToken = getCsrfToken();

      if (!isMockMode() && !csrfToken) {
        throw new Error(
          "CSRF-токен не найден. Необходимо настроить авторизацию."
        );
      }

      await deleteMyListing(listing.id, csrfToken);

      setListings((prev) =>
        prev.filter((item) => item.id !== listing.id)
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingId(null);
    }
  }

  if (loading) {
    return (
      <main className="account-page">
        <h1>Личный кабинет</h1>
        <p>Загружаем ваши объявления...</p>
      </main>
    );
  }

  if (error === "AUTH_REQUIRED") {
    return (
      <main className="account-page">
        <h1>Личный кабинет</h1>
        <p>Для просмотра объявлений необходимо войти.</p>
        <Link to="/login" className="account-add-link">
          Перейти ко входу
        </Link>
      </main>
    );
  }

  return (
    <main className="account-page">
      <div className="account-heading">
        <div>
          <h1>Мои объявления</h1>
          <p>
            Здесь можно просматривать, изменять
            и удалять размещённые книги.
          </p>
        </div>

        <Link to="/give" className="account-add-link">
          + Отдать книгу
        </Link>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {!error && (listings.length === 0 ? (
        <div className="account-empty">
          <h2>Пока нет объявлений</h2>
          <p>
            Добавьте первую книгу, чтобы она появилась здесь.
          </p>
          <Link to="/give">Разместить книгу</Link>
        </div>
      ) : (
        <div className="account-list">
          {listings.map((listing) => (
            <article className="account-card" key={listing.id}>
              <div className="account-cover">
                <img
                  src={
                    listing.photo_url ||
                    "/icons/book.svg"
                  }
                  alt={
                    listing.photo_url
                      ? `Обложка книги «${listing.title}»`
                      : ""
                  }
                />
              </div>

              <div className="account-card-content">
                <h2>{listing.title}</h2>
                <p>{listing.author}</p>
                <p className="account-location">
                  {listing.location}
                </p>
              </div>

              <div className="account-actions">
                <Link to={`/books/${listing.id}`}>
                  Просмотр
                </Link>

                <Link to={`/edit/${listing.id}`}>
                  Редактировать
                </Link>

                <button
                  type="button"
                  disabled={deletingId !== null}
                  onClick={() => handleDelete(listing)}
                  className="account-delete"
                >
                  {deletingId === listing.id
                    ? "Удаление..."
                    : "Удалить"}
                </button>
              </div>
            </article>
          ))}
        </div>
      ))}
    </main>
  );
}
