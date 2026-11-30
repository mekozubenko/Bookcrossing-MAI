import { useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import {
  updateManagedListing,
  deleteManagedListing,
  genreLabels,
  getMyListings,
  updateDjangoListing,
  getMockListingForEdit,
  updateMockListing
} from "../api";

import { isMockMode } from "../auth";
import { usePublicData } from "../usePublicData";

async function loadAccountListing({ id, signal }) {
  if (isMockMode()) return getMockListingForEdit(id);

  const listings = await getMyListings({ signal });
  return listings.find((listing) => String(listing.id) === id) ?? null;
}

export function EditAccountBook() {
  const { id } = useParams();
  const { data: listing, loading, error } = usePublicData(loadAccountListing, id);

  if (loading) {
    return <main><p role="status">Загружаем объявление…</p></main>;
  }

  if (error === "AUTH_REQUIRED") {
    return (
      <main>
        <h1>Войдите, чтобы изменить объявление</h1>
        <Link to="/login">Войти</Link>
      </main>
    );
  }

  if (!listing) {
    return (
      <main>
        <h1>{error || "Объявление не найдено"}</h1>
        <Link to="/account">Вернуться в личный кабинет</Link>
      </main>
    );
  }

  return (
    <EditBookForm
      key={id}
      listingId={id}
      contactType={listing.contact_type}
      initialFormData={{
        title: listing.title,
        author: listing.author,
        genre: listing.genre,
        summary: listing.summary,
        location: listing.location,
        contactValue: listing.contact_value ?? "",
        coverUrl: listing.photo_url ?? "",
      }}
    />
  );
}

function EditBook() {
  const { token } = useParams();

  if (token !== "test-secret-token") {
    return (
      <main>
        <h1>Заявка не найдена</h1>
        <Link to="/">Вернуться на главную</Link>
      </main>
    );
  }

  return (
    <EditBookForm
      token={token}
      initialFormData={{
        title: "Мастер и Маргарита",
        author: "Михаил Булгаков",
        genre: "Классика",
        summary: "Тестовое описание книги для редактирования.",
        location: "Корпус 3",
        contactValue: "@book_owner",
      }}
    />
  );
}

function EditBookForm({ initialFormData, listingId, token, contactType }) {
  const navigate = useNavigate();
  const [formData, setFormData] = useState(initialFormData);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const realListing = Boolean(listingId) && !isMockMode();
  const isPhone = contactType === "phone_number";
  const genreCodes = realListing
    ? [...new Set(["classic", "fantasy", "fiction", "science", initialFormData.genre])]
    : [];
  const locations = ["Корпус 1", "Корпус 3", "Корпус 8", "Корпус 24"];

  if (realListing && !locations.includes(initialFormData.location)) {
    locations.push(initialFormData.location);
  }

  function handleChange(event) {
    const { name, value } = event.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  }

  async function handleSave(event) {
    event.preventDefault();
    if (saving) return;

    setMessage("");
    setSaving(true);

    try {
      if (listingId) {
        if (realListing) {
          const photoUrl = formData.coverUrl === initialFormData.coverUrl
            ? undefined
            : formData.coverUrl.trim() || null;
          await updateDjangoListing(listingId, formData, photoUrl);
        } else {
          updateMockListing(listingId, formData);
        }
        navigate("/account", { replace: true });
        return;
      }
      await updateManagedListing(token, formData);
      setMessage("Изменения сохранены");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleGiven() {
    try {
      await updateManagedListing(token, {
        status: "given",
      });

      setMessage("Книга отмечена как отданная");
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function handleDelete() {
    const confirmed = window.confirm(
      "Вы уверены, что хотите удалить заявку?"
    );

    if (!confirmed) {
      return;
    }

    try {
      await deleteManagedListing(token);
      setMessage("Заявка удалена");
    } catch (error) {
      setMessage(error.message);
    }
  }

  return (
    <main>
      <h1>Редактирование заявки</h1>

      <form onSubmit={handleSave}>
        <div>
          <label htmlFor="title">Название книги</label>
          <input
            id="title"
            name="title"
            value={formData.title}
            onChange={handleChange}
          />
        </div>

        <div>
          <label htmlFor="author">Автор</label>
          <input
            id="author"
            name="author"
            value={formData.author}
            onChange={handleChange}
          />
        </div>

        <div>
          <label htmlFor="genre">Жанр</label>
          <select
            id="genre"
            name="genre"
            value={formData.genre}
            onChange={handleChange}
          >
            {realListing ? genreCodes.map((code) => (
              <option key={code} value={code}>{genreLabels[code] ?? code}</option>
            )) : (
              <>
                <option value="Классика">Классика</option>
                <option value="Фэнтези">Фэнтези</option>
                <option value="Антиутопия">Антиутопия</option>
                <option value="Научная литература">Научная литература</option>
              </>
            )}
          </select>
        </div>

        <div>
          <label htmlFor="summary">Описание</label>
          <textarea
            id="summary"
            name="summary"
            value={formData.summary}
            onChange={handleChange}
          />
        </div>

        <div>
          <label htmlFor="location">Место передачи</label>
          <select
            id="location"
            name="location"
            value={formData.location}
            onChange={handleChange}
          >
            {locations.map((location) => (
              <option key={location} value={location}>{location}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="contactValue">{isPhone ? "Телефон" : "Telegram"}</label>

          <input
            id="contactValue"
            name="contactValue"
            value={formData.contactValue}
            onChange={handleChange}
            type={isPhone ? "tel" : "text"}
            placeholder={isPhone ? "+79991234567" : "@username"}
          />
        </div>

        {realListing && (
          <div>
            <label htmlFor="coverUrl">Ссылка на обложку</label>
            <input
              id="coverUrl"
              name="coverUrl"
              type="url"
              value={formData.coverUrl}
              onChange={handleChange}
              placeholder="https://example.com/cover.jpg"
              aria-describedby="cover-url-hint"
            />
            <p id="cover-url-hint">Очистите поле, чтобы убрать обложку.</p>
          </div>
        )}

        <div className="edit-book-actions">
          <button className="button button-primary" type="submit" disabled={saving}>
            {saving ? "Сохраняем…" : "Сохранить"}
          </button>
          {listingId && (
            <Link className="button button-secondary" to="/account">
              Отмена
            </Link>
          )}
        </div>

        {token && (
          <>
            <button type="button" onClick={handleGiven}>
              Книгу отдали
            </button>
            <button type="button" onClick={handleDelete}>
              Удалить заявку
            </button>
          </>
        )}
      </form>

      {message && <p>{message}</p>}
    </main>
  );
}

export default EditBook;
