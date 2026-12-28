
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getMyListings, deleteMyListing, logoutWithDjango } from "../api";
import { useSession, getMockUser, isMockMode, mockLogout } from "../auth";

export default function Account() {
  const navigate = useNavigate();
  
  const user = useSession().user ?? getMockUser();
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [logoutError, setLogoutError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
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
    setDeleteError("");

    try {
      await deleteMyListing(listing.id);

      setListings((prev) =>
        prev.filter((item) => item.id !== listing.id)
      );
    } catch (err) {
      setDeleteError(err.message);
    } finally {
      setDeletingId(null);
    }
  }

  async function handleLogout() {
    if (loggingOut) return;

    if (isMockMode()) {
      mockLogout();
      navigate("/", { replace: true });
      return;
    }

    setLogoutError("");
    setLoggingOut(true);

    try {
      await logoutWithDjango();
      window.dispatchEvent(new Event("auth-change"));
      navigate("/login", { replace: true });
    } catch (err) {
      setLogoutError(err.message);
    } finally {
      setLoggingOut(false);
    }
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
      <div className="account-title">
        <h1>Личный кабинет</h1>
        <button
          className="button button-danger"
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
        >
          {loggingOut ? "Выходим…" : "Выйти"}
        </button>
      </div>

      {logoutError && <p className="form-error" role="alert">{logoutError}</p>}
      {user && (
        <p>
          Логин: <strong>{user.login}</strong>
        </p>
      )}
      <div className="account-heading">
        <div>
          <h2>Мои объявления</h2>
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

      {deleteError && (
        <p className="form-error" role="alert">
          Не удалось удалить объявление. {deleteError}
        </p>
      )}

      {loading && <p>Загружаем ваши объявления...</p>}

      {!loading && !error && (listings.length === 0 ? (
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
                  className={listing.photo_url ? undefined : "book-placeholder-icon"}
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
                {!listing.status || listing.status === "active"
                  ? <Link to={`/books/${listing.id}`}>Просмотр</Link>
                  : <span>Вне каталога</span>}

                <Link to={`/account/listings/${listing.id}/edit`}>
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
