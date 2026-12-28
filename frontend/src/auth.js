import { createContext, useContext, useSyncExternalStore } from "react";

export const SessionContext = createContext({ status: "loading", error: "" });

export function useSession() {
  return useContext(SessionContext);
}

const USE_MOCKS =
  import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS === "true";

const MOCK_SESSION_KEY = "bookcrossing_mock_user";
const MOCK_ACCOUNTS_KEY = "bookcrossing_mock_accounts";

function getMockAccounts() {
  return JSON.parse(sessionStorage.getItem(MOCK_ACCOUNTS_KEY) || "[]");
}

async function hashMockPassword(password) {
  const bytes = new TextEncoder().encode(password);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash)).join(",");
}

export async function mockRegister(login, password) {
  if (!USE_MOCKS) {
    throw new Error("Моковая авторизация выключена");
  }

  const username = login.trim();

  if (!username || password.length < 8) {
    throw new Error("Введите логин и пароль от 8 символов.");
  }

  const passwordHash = await hashMockPassword(password);
  const accounts = getMockAccounts();

  if (accounts.some((account) => account.login === username)) {
    throw new Error("Этот логин уже занят.");
  }

  sessionStorage.setItem(
    MOCK_ACCOUNTS_KEY,
    JSON.stringify([...accounts, { login: username, passwordHash }]),
  );

  return mockLogin(username, password);
}

export function isMockMode() {
  return USE_MOCKS;
}

export function getMockUser() {
  if (!USE_MOCKS) return null;

  const login = sessionStorage.getItem(MOCK_SESSION_KEY);

  return login ? { login } : null;
}

export async function mockLogin(login, password) {
  if (!USE_MOCKS) {
    throw new Error("Моковая авторизация выключена");
  }

  if (!login.trim() || !password) {
    throw new Error("Введите логин и пароль");
  }

  const username = login.trim();
  const account = getMockAccounts().find((item) => item.login === username);

  if (!account || account.passwordHash !== (await hashMockPassword(password))) {
    throw new Error("Неверный пароль.");
  }

  sessionStorage.setItem(MOCK_SESSION_KEY, username);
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
