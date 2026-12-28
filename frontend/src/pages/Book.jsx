import { useSession } from "../auth";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import BookCard from "../components/BookCard";
import { getContact, genreLabels, getCatalogListings, getPublicListing } from "../api";
import { usePublicData } from "../usePublicData";

function Book() {
  const { id } = useParams();

  const { data: book, error, loading } = usePublicData(getPublicListing, id);

  if (loading) {
    return <main><p role="status">Загружаем книгу…</p></main>;
  }

  if (error) {
    return (
      <main>
        <p className="form-error" role="alert">{error}</p>
        <Link to="/catalog">Вернуться в каталог</Link>
      </main>
    );
  }

  if (!book) {
    return (
      <main>
        <h1>Книга не найдена</h1>
        <Link to="/catalog">Вернуться в каталог</Link>
      </main>
    );
  }

  return (
    <main>
      <div className="book-detail">
        <div className="book-detail-cover">
          {book.photo_url ? (
            <img
              src={book.photo_url}
              alt={`Обложка книги ${book.title}`}
            />
          ) : (
            <img
              src="/icons/book.svg"
              alt=""
              className="book-placeholder-icon"
            />
          )}
        </div>

        <div className="book-detail-info">
          <h1>{book.title}</h1>

          <p>Автор: {book.author}</p>
          <p>Жанр: {book.genre}</p>
          <p>{book.summary}</p>
          <p>
            <strong>Дата публикации:</strong>{" "}
            {new Date(book.created_at).toLocaleDateString("ru-RU")}
          </p>

          <div className="book-detail-bottom">
            <p>Место передачи: {book.location}</p>

            <Contact key={book.id} book={book} />
          </div>
        </div>
      </div>

      {book.genre && book.genre !== genreLabels.unknown && (
        <RelatedBooks book={book} />
      )}
    </main>
  );
}

function RelatedBooks({ book }) {
  const { data: listings } = usePublicData(getCatalogListings);
  const relatedBooks = (listings ?? [])
    .filter((listing) => listing.genre === book.genre && String(listing.id) !== String(book.id))
    .slice(0, 3);

  if (relatedBooks.length === 0) return null;

  return (
    <section className="recent-section" aria-labelledby="related-books-heading">
      <h2 id="related-books-heading">Книги того же жанра</h2>
      <div className="book-list">
        {relatedBooks.map((listing) => <BookCard key={listing.id} book={listing} />)}
      </div>
    </section>
  );
}

export default Book;

function Contact({ book }) {
  const { status } = useSession();
  const [contact, setContact] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  if (status !== "authenticated") {
    return <Link to="/login" state={{ returnTo: `/books/${book.id}` }}>Войдите, чтобы увидеть контакт</Link>;
  }

  async function toggle() {
    setError("");
    setCopied(false);
    if (contact) { setContact(null); return; }
    setLoading(true);
    try { setContact(await getContact(book)); }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(contact.contact_value);
      setCopied(true);
    } catch { setError("Скопируйте контакт вручную."); }
  }

  return <>
    <button type="button" className="book-contact-button" disabled={loading} onClick={toggle}>
      {loading ? "Загрузка…" : contact ? "Скрыть контакт" : "Показать контакт"}
    </button>
    {error && <p role="alert">{error}</p>}
    {contact && <div>
      <p><strong>{contact.contact_type === "phone_number" ? "Телефон" : "Telegram"}</strong> {contact.contact_value}</p>
      <button type="button" className="book-copy-button" onClick={copy}>
        {copied ? "Скопировано!" : "Скопировать"}
      </button>
    </div>}
  </>;
}
