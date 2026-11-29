const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";
import { isMockMode } from "./auth";
const USE_MOCKS = isMockMode();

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

export async function getMyListings() {
  if (USE_MOCKS) {
    return [];
  }

  let response;

  try {
    response = await fetch(
      `${API_URL}/listings/api/get_my_listings/`,
      {
        credentials: "include",
        headers: {
          Accept: "application/json",
        },
      }
    );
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

export async function deleteMyListing(id, csrfToken) {
  if (USE_MOCKS) {
    return;
  }

  const response = await fetch(
    `${API_URL}/listings/api/${encodeURIComponent(id)}/`,
    {
      method: "DELETE",
      credentials: "include",
      headers: {
        "X-CSRFToken": csrfToken,
      },
    }
  );

  if (!response.ok) {
    throw new Error(
      `Не удалось удалить объявление (${response.status})`
    );
  }
}