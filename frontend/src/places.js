// Remembers where someone stopped. Signed in: on the server, so every device knows. Otherwise: in this browser.
import { api, token } from './api.js';

const KEY = 'viva-places';

function stored() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {}; // private windows and broken data both mean "nothing saved"
  }
}

export const localPlace = (kind, id) => stored()[`${kind}-${id}`] ?? null;

export function savePlace(kind, item, { part, position, percent }) {
  const where = { part, position, percent: Math.min(100, Math.max(0, Math.round(percent))) };
  if (token.get()) {
    return api(`places/${kind}/${item.id}`, { method: 'PUT', body: where }).catch(() => {}); // the next save tries again
  }
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...stored(), [`${kind}-${item.id}`]: where }));
  } catch {
    // No storage in this browser. Reading still works.
  }
  return Promise.resolve();
}
