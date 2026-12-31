const KEY = 'movie-night-recent-searches'
const LIMIT = 5

/** Kept only in this browser. Storage can be blocked, so every access is guarded. */
export function recentSearches(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(stored) ? stored.filter((item): item is string => typeof item === 'string').slice(0, LIMIT) : []
  } catch { return [] }
}

export function rememberSearch(query: string) {
  const term = query.trim().slice(0, 80)
  if (!term) return
  try { localStorage.setItem(KEY, JSON.stringify([term, ...recentSearches().filter(item => item.toLowerCase() !== term.toLowerCase())].slice(0, LIMIT))) } catch { /* Search still works without history. */ }
}

export function forgetSearches() {
  try { localStorage.removeItem(KEY) } catch { /* Nothing was stored. */ }
}
