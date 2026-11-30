export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000";
import { isMockMode, getMockUser } from "./auth";
const USE_MOCKS = isMockMode();
const MOCK_LISTINGS_KEY = "bookcrossing_mock_listings";
import demoListings from "./mocks/listings";

function readMockListings() {
  return JSON.parse(sessionStorage.getItem(MOCK_LISTINGS_KEY) || "[]");
}

function writeMockListings(entries) {
  sessionStorage.setItem(MOCK_LISTINGS_KEY, JSON.stringify(entries));
}

function requireMockLogin() {
  const user = getMockUser();

  if (!user) {
    throw new Error("AUTH_REQUIRED");
  }

  return user.login;
}

function findMockListingIndex(entries, id) {
  if (!USE_MOCKS) throw new Error("Моковый режим выключен.");

  const owner = requireMockLogin();
  const index = entries.findIndex(
    (entry) => entry.owner === owner && entry.listing.id === id,
  );

  if (index === -1) throw new Error("Объявление не найдено.");

  return index;
}

export function getMockListingForEdit(id) {
  const entries = readMockListings();
  return entries[findMockListingIndex(entries, id)].listing;
}

export function updateMockListing(id, form) {
  const entries = readMockListings();
  const index = findMockListingIndex(entries, id);
  const entry = entries[index];

  const title = form.title.trim();
  const author = form.author.trim();
  const summary = form.summary.trim();
  const contactValue = form.contactValue.trim();

  if (!title || !author || !form.genre || !form.location) {
    throw new Error("Заполните название, автора, жанр и место передачи.");
  }

  if (summary.length < 20) {
    throw new Error("Описание должно содержать минимум 20 символов.");
  }

  if (entry.listing.contact_type === "phone_number") {
    if (!contactValue) throw new Error("Укажите номер телефона.");
  } else if (!/^@?[A-Za-z0-9_]{5,32}$/.test(contactValue)) {
    throw new Error("Укажите корректный Telegram-тэг.");
  }

  entries[index] = {
    ...entry,
    listing: {
      ...entry.listing,
      title,
      author,
      genre: form.genre,
      summary,
      location: form.location,
      contact_value: contactValue,
    },
  };

  writeMockListings(entries);
}

export function createMockListing(form, photoUrl) {
  if (!USE_MOCKS) {
    throw new Error("Моки выключены.");
  }

  const owner = requireMockLogin();
  const listing = {
    id: crypto.randomUUID(),
    title: form.title.trim(),
    author: form.author.trim(),
    genre: form.genre,
    summary: form.summary.trim(),
    location: form.location,
    contact_type: form.contactType === "phone_number" ? "phone_number" : "telegram",
    contact_value: form.contactValue.trim(),
    photo_url: photoUrl || null,
    created_at: new Date().toISOString(),
  };

  writeMockListings([{ owner, listing }, ...readMockListings()]);
  return listing.id;
}

export function getMockPublishedListings() {
  return USE_MOCKS ? readMockListings().map((entry) => entry.listing) : [];
}

function getDemoCatalogListings() {
  return [...getMockPublishedListings(), ...demoListings];
}

export const genreLabels = {
  classic: "Классика",
  fantasy: "Фэнтези",
  fiction: "Фантастика",
  dystopia: "Антиутопия",
  love: "Любовный роман",
  detective: "Детектив",
  thriller: "Триллер",
  biography: "Биография",
  journalism: "Публицистика",
  historical: "Историческая проза",
  horror: "Ужасы",
  adventures: "Приключения",
  poetry: "Поэзия",
  folklore: "Фольклор",
  humor: "Юмор",
  psychology: "Психология",
  business: "Бизнес",
  comics: "Комиксы",
  manga: "Манга",
  professional: "Профессиональная литература",
  science: "Научная литература",
  inartistic: "Нехудожественная литература",
  other: "Другое",
  unknown: "Жанр не указан",
};

function normalizePublicListing(listing) {
  return { ...listing, genre: genreLabels[listing.genre] ?? listing.genre };
}

async function requestPublicListings(path, signal) {
  const response = await fetch(`${API_URL}${path}`, {
    headers: { Accept: "application/json" },
    signal,
  });

  if (response.status === 404) return null;

  if (!response.ok) {
    throw new Error(`Не удалось загрузить объявления (${response.status}).`);
  }

  return response.json();
}

export async function getCatalogListings({ signal }) {
  if (USE_MOCKS) return getDemoCatalogListings();

  const listings = await requestPublicListings("/listings/api/", signal);

  if (!Array.isArray(listings)) {
    throw new Error("Сервер вернул неожиданный формат каталога.");
  }

  return listings.map(normalizePublicListing);
}

export async function getPublicListing({ id, signal }) {
  if (USE_MOCKS) {
    return getDemoCatalogListings().find((item) => String(item.id) === id) ?? null;
  }

  const listing = await requestPublicListings(
    `/listings/api/${encodeURIComponent(id)}/`,
    signal
  );
  return listing === null ? null : normalizePublicListing(listing);
}

export async function getManagedListing(token) {
  const response = await fetch(`${API_URL}/api/manage/${token}`);

  if (!response.ok) {
    throw new Error("Не удалось загрузить заявку");
  }

  return response.json();
}

export async function updateManagedListing(token, data) {
  const response = await fetch(`${API_URL}/api/manage/${token}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    throw new Error("Не удалось сохранить изменения");
  }

  return response.json();
}

export async function deleteManagedListing(token) {
  const response = await fetch(`${API_URL}/api/manage/${token}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    throw new Error("Не удалось удалить заявку");
  }
}

export async function getMyListings({ signal } = {}) {
  if (USE_MOCKS) {
    const owner = requireMockLogin();

    return readMockListings()
      .filter((entry) => entry.owner === owner)
      .map((entry) => entry.listing);
  }

  let response;

  try {
    response = await fetch(`${API_URL}/listings/api/get_my_listings/`, {
      signal,
      credentials: "include",
      headers: {
        Accept: "application/json",
      },
    });
  } catch {
    throw new Error("Не удалось подключиться к серверу.");
  }

  if (response.status === 401 || response.status === 403) {
    throw new Error("AUTH_REQUIRED");
  }

  if (!response.ok) {
    throw new Error(`Ошибка сервера: ${response.status}`);
  }

  const data = await response.json();

  if (!Array.isArray(data)) {
    throw new Error("Неожиданный формат ответа сервера.");
  }

  return data;
}

export async function updateDjangoListing(id, form, photoUrl) {
  const response = await fetch(`${API_URL}/listings/api/${encodeURIComponent(id)}/`, {
    method: "PATCH",
    credentials: "include",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "X-CSRFToken": readCsrfToken(),
    },
    body: JSON.stringify({
      title: form.title.trim(),
      author: form.author.trim(),
      genre: form.genre,
      summary: form.summary.trim(),
      location: form.location,
      contact_value: form.contactValue.trim(),
      photo_url: photoUrl,
    }),
  });

  if (!response.ok) {
    const detail = await readListingError(response);
    throw new Error(detail || `Не удалось сохранить изменения (${response.status}).`);
  }

  if (response.status !== 204) {
    const listing = await response.json().catch(() => null);

    if (response.status !== 200 || String(listing?.id) !== String(id)) {
      throw new Error("Сервер не подтвердил сохранение изменений.");
    }
  }
}

export async function deleteMyListing(id) {
  if (USE_MOCKS) {
    const owner = requireMockLogin();
    const entries = readMockListings();
    const remaining = entries.filter(
      (entry) => entry.owner !== owner || entry.listing.id !== id,
    );

    if (remaining.length === entries.length) {
      throw new Error("Объявление не найдено.");
    }

    writeMockListings(remaining);
    return;
  }

  const response = await fetch(
    `${API_URL}/listings/api/${encodeURIComponent(id)}/`,
    {
      method: "DELETE",
      credentials: "include",
      headers: {
        Accept: "application/json",
        "X-CSRFToken": readCsrfToken(),
      },
    },
  );

  if (!response.ok) {
    const detail = await readListingError(response);
    throw new Error(detail || `Не удалось удалить объявление (${response.status}).`);
  }

  if (response.status !== 204) {
    throw new Error("Сервер не подтвердил удаление объявления.");
  }
}

function readCsrfToken(required = true) {
  const csrfToken = document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith("csrftoken="))
    ?.slice("csrftoken=".length);

  if (!csrfToken) {
    if (!required) return null;

    throw new Error("Не найден CSRF-токен. Обновите страницу и повторите попытку.");
  }

  return decodeURIComponent(csrfToken);
}

export async function logoutWithDjango() {
  const csrfToken = readCsrfToken();
  const next = encodeURIComponent("/users/api-auth/login/");
  const response = await fetch(
    `${API_URL}/users/api-auth/logout/?next=${next}`,
    {
      method: "POST",
      credentials: "include",
    headers: { "X-CSRFToken": csrfToken },
    },
  );

  if (!response.ok) {
    throw new Error(`Не удалось выйти из аккаунта (${response.status}).`);
  }
}

async function readListingError(response) {
  const data = await response.json().catch(() => null);
  const fields = {
    title: "Название книги",
    author: "Автор",
    genre: "Жанр",
    summary: "Описание",
    location: "Место передачи",
    contact_type: "Тип контакта",
    contact_value: "Контакт",
    photo_url: "Ссылка на обложку",
    user: "Владелец объявления (user)",
    consent_at: "Дата согласия (consent_at)",
  };
  const detail = data && typeof data === "object"
    ? Object.entries(data).map(([field, value]) => {
        const message = [value].flat().map((item) =>
          item === "This field is required." ? "Обязательное поле." : item
        ).join(" ");

        if (field === "detail" || field === "non_field_errors") return message;

        return `${fields[field] ?? field}: ${message}`;
      }).join(" ")
    : "";
  return detail;
}


export async function createDjangoListing(form, photoUrl) {
  const genreCodes = {
    "Классика": "classic",
    "Фэнтези": "fantasy",
    "Фантастика": "fiction",
    "Научная литература": "science",
  };

  const response = await fetch(`${API_URL}/listings/api/`, {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "X-CSRFToken": readCsrfToken(),
    },
    body: JSON.stringify({
      title: form.title.trim(),
      author: form.author.trim(),
      genre: genreCodes[form.genre],
      summary: form.summary.trim(),
      location: form.location,
      contact_type: form.contactType === "phone_number" ? "phone_number" : "telegram",
      contact_value: form.contactValue.trim(),
      photo_url: photoUrl.trim() || null,
    }),
  });

  if (!response.ok) {
    const detail = await readListingError(response);
    throw new Error(detail || `Не удалось опубликовать книгу (${response.status}).`);
  }

  const listing = await response.json().catch(() => null);

  if (response.status !== 201 || listing?.id == null) {
    throw new Error("Сервер не подтвердил создание объявления.");
  }

  return listing.id;
}

export async function verifyPhoneCode({ userId, verificationId, code }) {
  const csrfToken = readCsrfToken(false);
  const response = await fetch(`${API_URL}/users/api/users/verify-phone/`, {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(csrfToken ? { "X-CSRFToken": csrfToken } : {}),
    },
    body: JSON.stringify({ user: userId, verification_id: verificationId, code }),
  });

  const data = await response.json().catch(() => null);
  const status = typeof data?.status === "string" ? data.status.toLowerCase() : "";
  const failed = data?.error || data?.success === false || data?.verified === false
    || ["error", "failed", "invalid", "expired", "pending"].includes(status);

  if (!response.ok || failed || !data || typeof data !== "object") {
    const message = data?.error || data?.detail || data?.message;
    throw new Error(
      typeof message === "string"
        ? message
        : "Не удалось подтвердить номер. Проверьте код и повторите попытку."
    );
  }
}

export async function loginWithDjango(login, password) {
  const next = "/listings/api/get_my_listings/";
  const url = `${API_URL}/users/api-auth/login/?next=${encodeURIComponent(next)}`;

  const loginPage = await fetch(url, { credentials: "include" });

  if (!loginPage.ok) {
    throw new Error(`Не удалось открыть вход Django (${loginPage.status}).`);
  }

  const csrfToken = document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith("csrftoken="))
    ?.slice("csrftoken=".length);

  if (!csrfToken) {
    throw new Error("Django не выдал CSRF-токен.");
  }

  const response = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: { "X-CSRFToken": decodeURIComponent(csrfToken) },
    body: new URLSearchParams({
      username: login.trim(),
      password,
    }),
  });

  if (!response.ok) {
    throw new Error(`Django отклонил запрос на вход (${response.status}).`);
  }

  if (!response.redirected) {
    throw new Error("Проверьте логин и пароль.");
  }

  window.dispatchEvent(new Event("auth-change"));
}
