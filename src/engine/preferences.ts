export function preference(key: string, fallback: string) {
  try { return localStorage.getItem('dsv-' + key) ?? fallback; }
  catch { return fallback; }
}

export function remember(key: string, value: string) {
  try { localStorage.setItem('dsv-' + key, value); }
  catch { /* Preferences are optional. */ }
}
