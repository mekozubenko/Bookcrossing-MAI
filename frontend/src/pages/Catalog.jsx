import { useState } from "react";

import BookCard from "../components/BookCard";
import { getCatalogListings as loadCatalog } from "../api";
import { usePublicData } from "../usePublicData";
import listings from "../mocks/listings";

function Catalog() {
  const [search, setSearch] = useState("");
  const [genre, setGenre] = useState("");
  const [location, setLocation] = useState("");

  const { data, error, loading } = usePublicData(loadCatalog);
  const listings = data ?? [];
  const genres = [...new Set(listings.map((book) => book.genre).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "ru"));
  const locations = [...new Set(listings.map((book) => book.location).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "ru", { numeric: true }));
  const filteredBooks = listings.filter((book) => {
    const query = search.trim().toLowerCase();

    const matchesSearch =
      book.title.toLowerCase().includes(query) ||
      book.author.toLowerCase().includes(query);

    const matchesGenre =
      !genre || book.genre === genre;

    const matchesLocation =
      !location || book.location === location;

    return matchesSearch && matchesGenre && matchesLocation;
  });

  return (
    <main className="catalog-page">
      <div className="catalog-controls">
        <div className="catalog-search">
          <input
            type="text"
            placeholder="Название или автор"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          <img src="/icons/search.svg" alt="" aria-hidden="true" />
        </div>

        <div className="catalog-filters">
          <select
            value={genre}
            onChange={(event) => setGenre(event.target.value)}
          >
            <option value="">Все жанры</option>
            {genres.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>

          <select
            value={location}
            onChange={(event) => setLocation(event.target.value)}
          >
            <option value="">Все места</option>
            {locations.map((place) => (
              <option key={place} value={place}>{place}</option>
            ))}
          </select>

          <button
            className="catalog-reset"
            type="button"
            onClick={() => {
              setSearch("");
              setGenre("");
              setLocation("");
            }}
          >
            Сбросить
          </button>
        </div>
      </div>

      {loading && <p role="status">Загружаем каталог…</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {!loading && !error && (filteredBooks.length === 0 ? (
        <p>{listings.length === 0
          ? "Пока нет объявлений."
          : "По вашему запросу ничего не найдено."}</p>
      ) : (
        <div className="book-list">
          {filteredBooks.map((book) => (
            <BookCard key={book.id} book={book} />
          ))}
        </div>
      ))}
    </main>
  );
}

export default Catalog;
