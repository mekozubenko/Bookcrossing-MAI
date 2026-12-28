// Keep the single-use link out of persistent browser history and storage.
let link = null;
export function setBotLink(value) {
  link = typeof value === "string" && /^https:\/\/t\.me\/[a-zA-Z0-9_]{5,32}\?start=[a-zA-Z0-9_-]{43}$/.test(value) ? value : null;
}
export function getBotLink() {
  return link;
}
