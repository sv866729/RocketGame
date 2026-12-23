// Data saved on this device. The prefix matters: all of one person's github.io
// projects share the same storage.
const PREFIX = 'orbit-yard.';

export function load(name, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + name);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

/** Returns false when the browser refused, for example because storage is full. */
export function save(name, value) {
  try {
    localStorage.setItem(PREFIX + name, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Everything the app has saved, as text for a file or the share sheet. */
export function backup() {
  const data = {};
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(PREFIX)) data[key.slice(PREFIX.length)] = JSON.parse(localStorage.getItem(key));
  }
  return JSON.stringify({ app: PREFIX, data });
}

/** Put a backup back. Throws if the text isn't a backup of this app. Reload afterwards. */
export function restore(text) {
  const { app, data } = JSON.parse(text);
  if (app !== PREFIX) throw new Error('This backup is from a different app.');
  for (const [name, value] of Object.entries(data)) localStorage.setItem(PREFIX + name, JSON.stringify(value));
}
