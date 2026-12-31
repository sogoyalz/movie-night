import { useSyncExternalStore } from 'react'
import type { MovieSummary } from '@/lib/api'

const KEY = 'movie-night-viewed-films'
const CHANGED = 'movie-night-viewed-films-changed'
const LIMIT = 60

/** What a film card needs, so the history shows without asking the server. */
export type CardFilm = Pick<MovieSummary, 'id' | 'slug' | 'title' | 'release_date' | 'status' | 'poster_url' | 'backdrop_url' | 'genres' | 'runtime' | 'rotten_tomatoes' | 'imdb_rating'>
export type ViewedFilm = CardFilm & { viewed_at: number }

const NONE: ViewedFilm[] = []
let lastRaw: string | null = null
let lastFilms = NONE

function isViewed(item: unknown): item is ViewedFilm {
  const film = item as ViewedFilm | null
  return typeof film === 'object' && film !== null && typeof film.id === 'number' && typeof film.slug === 'string' && typeof film.title === 'string'
    && typeof film.release_date === 'string' && Array.isArray(film.genres) && typeof film.viewed_at === 'number'
}

/** Kept only in this browser. Storage can be blocked or damaged, so every access is guarded. */
export function viewedFilms(): ViewedFilm[] {
  try {
    const raw = localStorage.getItem(KEY)
    // The same list must be handed back until it changes, or React would render forever.
    if (raw !== lastRaw) {
      lastRaw = raw
      lastFilms = NONE
      const stored: unknown = JSON.parse(raw || '[]')
      if (Array.isArray(stored)) lastFilms = stored.filter(isViewed).slice(0, LIMIT)
    }
    return lastFilms
  } catch { return NONE }
}

function save(films: ViewedFilm[]) {
  try {
    if (films.length) localStorage.setItem(KEY, JSON.stringify(films))
    else localStorage.removeItem(KEY)
    window.dispatchEvent(new Event(CHANGED))
  } catch { /* Film pages still work without history. */ }
}

export function rememberFilm({ id, slug, title, release_date, status, poster_url, backdrop_url, genres, runtime, rotten_tomatoes, imdb_rating }: CardFilm) {
  const film = { id, slug, title, release_date, status, poster_url, backdrop_url, genres, runtime, rotten_tomatoes, imdb_rating, viewed_at: Date.now() }
  save([film, ...viewedFilms().filter(item => item.id !== id)].slice(0, LIMIT))
}

export const forgetFilm = (id: number) => save(viewedFilms().filter(item => item.id !== id))
export const forgetFilms = () => save([])

function subscribe(changed: () => void) {
  const elsewhere = (event: StorageEvent) => { if (event.key === KEY || event.key === null) changed() }
  window.addEventListener(CHANGED, changed)
  window.addEventListener('storage', elsewhere)
  return () => { window.removeEventListener(CHANGED, changed); window.removeEventListener('storage', elsewhere) }
}

/** Null until the browser's own list can be read. */
export const useViewedFilms = () => useSyncExternalStore<ViewedFilm[] | null>(subscribe, viewedFilms, () => null)
