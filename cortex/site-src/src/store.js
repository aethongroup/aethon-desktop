// localStorage-backed store with JSON values and change events.
const PREFIX = 'omni.';
export const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(PREFIX + key);
      return v == null ? fallback : JSON.parse(v);
    } catch { return fallback; }
  },
  set(key, value) {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    document.dispatchEvent(new CustomEvent('omni:store:' + key));
  },
  remove(key) { localStorage.removeItem(PREFIX + key); },
};
