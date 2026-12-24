import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import BookCard from "../components/BookCard";
import { genreLabels, getCatalogListings, getPublicListing } from "../api";
import { usePublicData } from "../usePublicData";

function Book() {
  const { id } = useParams();

  const [showContact, setShowContact] = useState(false);
  const [copied, setCopied] = useState(false);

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

  function handleToggleContact() {
    setShowContact((prev) => !prev);
    setCopied(false);
  }

  async function handleCopy() {
    setCopied(false);

    try {
      await navigator.clipboard.writeText(book.contact_value);
      setCopied(true);
    } catch {
      setCopied(false);
    }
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

            <button
              type="button"
              className="book-contact-button"
              onClick={handleToggleContact}
            >
              {showContact ? "Скрыть контакт" : "Показать контакт"}
            </button>

            {showContact && (
              <div>
                <p>
                  <strong>{book.contact_type === "phone_number" ? "Телефон:" : "Telegram:"}</strong>
                  {" "}{book.contact_value}
                </p>

                <button
                  type="button"
                  className="book-copy-button"
                  onClick={handleCopy}
                >
                  {copied ? "Скопировано!" : "Скопировать"}
                </button>
              </div>
            )}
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
