import 'server-only'

import { cache } from 'react'
import type { MovieDetail, MovieSummary } from '@/lib/api'
import { fetchHomePagePayload, HOME_WAIT_MS } from '@/lib/home-payload'

const BACKEND_BASE_URL =
  process.env.API_BASE_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://127.0.0.1:8000'

export const getHomePagePayload = () => fetchHomePagePayload(BACKEND_BASE_URL)

/** Null when the film is missing or the API is asleep; the browser then takes over. */
export const getMovie = cache(async (slug: string): Promise<MovieDetail | null> => {
  try {
    const response = await fetch(`${BACKEND_BASE_URL}/api/movies/slug/${encodeURIComponent(slug)}`, { cache: 'no-store', signal: AbortSignal.timeout(HOME_WAIT_MS) })
    return response.ok ? await response.json() : null
  } catch {
    return null
  }
})

/** The best-reviewed films in the library, for the opening screen. Empty when the API is asleep. */
export async function getAcclaimedFilms(): Promise<MovieSummary[]> {
  const pages = await Promise.all([1, 2].map(async page => {
    try {
      const response = await fetch(`${BACKEND_BASE_URL}/api/movies/browse?sort=rating&page_size=48&page=${page}`, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(HOME_WAIT_MS) })
      return response.ok ? (await response.json()).items as MovieSummary[] : []
    } catch {
      return []
    }
  }))
  // Of the best reviewed, the ones most people will recognise come first.
  return pages.flat().filter(film => film.field_sources?.title !== 'generated').sort((a, b) => b.tmdb_popularity - a.tmdb_popularity)
}

/** The film that leads a filtered list, such as a genre or a director. */
export async function getFirstFilm(filters: Record<string, string>): Promise<MovieSummary | undefined> {
  try {
    const response = await fetch(`${BACKEND_BASE_URL}/api/movies/browse?${new URLSearchParams({ ...filters, sort: 'rating', page_size: '6' })}`, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(HOME_WAIT_MS) })
    const films: MovieSummary[] = response.ok ? (await response.json()).items : []
    return films.find(film => film.backdrop_url) ?? films[0]
  } catch {
    return undefined
  }
}
