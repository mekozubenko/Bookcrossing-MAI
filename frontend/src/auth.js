
import { useSyncExternalStore } from "react";

const USE_MOCKS =
  import.meta.env.DEV &&
  import.meta.env.VITE_USE_MOCKS === "true";

const MOCK_SESSION_KEY = "bookcrossing_mock_user";

export function isMockMode() {
  return USE_MOCKS;
}

export function getMockUser() {
  if (!USE_MOCKS) return null;

  const login = sessionStorage.getItem(MOCK_SESSION_KEY);

  return login ? { login } : null;
}

export function mockLogin(login, password) {
  if (!USE_MOCKS) {
    throw new Error("Моковая авторизация выключена");
  }

  if (!login.trim() || !password) {
    throw new Error("Введите логин и пароль");
  }

  sessionStorage.setItem(MOCK_SESSION_KEY, login.trim());
  window.dispatchEvent(new Event("auth-change"));

  return getMockUser();
}

export function mockLogout() {
  sessionStorage.removeItem(MOCK_SESSION_KEY);
  window.dispatchEvent(new Event("auth-change"));
}

function subscribe(callback) {
  window.addEventListener("auth-change", callback);

  return () => {
    window.removeEventListener("auth-change", callback);
  };
}

function getSnapshot() {
  return Boolean(getMockUser());
}

export function useMockAuth() {
  return useSyncExternalStore(subscribe, getSnapshot);
}
