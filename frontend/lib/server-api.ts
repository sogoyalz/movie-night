import 'server-only'

import { cache } from 'react'
import type { BoxOfficeCharts, CollectionShelf, FilmCollection, MovieDetail, MovieSummary, PersonProfile } from '@/lib/api'
import { FRESH_SECONDS } from '@/lib/catalog-cache'
import type { CollectionKind } from '@/lib/collections'
import { fetchHomePagePayload, HOME_WAIT_MS } from '@/lib/home-payload'

const BACKEND_BASE_URL =
  process.env.API_BASE_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://127.0.0.1:8000'

export const getHomePagePayload = () => fetchHomePagePayload(BACKEND_BASE_URL)

/** Kept between visits, so a film seen before opens while the API is asleep.
 *  Null when the API did not answer; the browser then takes over. */
export const getMovie = cache(async (slug: string): Promise<MovieDetail | 'missing' | null> => {
  try {
    const response = await fetch(`${BACKEND_BASE_URL}/api/movies/slug/${encodeURIComponent(slug)}`, { next: { revalidate: FRESH_SECONDS }, signal: AbortSignal.timeout(HOME_WAIT_MS) })
    if (response.status === 404) return 'missing'
    return response.ok ? await response.json() : null
  } catch {
    return null
  }
})

/** The best-reviewed films in the library, for the opening screen. Empty when the API is asleep. */
export async function getAcclaimedFilms(): Promise<MovieSummary[]> {
  const pages = await Promise.all([1, 2].map(async page => {
    try {
      const response = await fetch(`${BACKEND_BASE_URL}/api/movies/browse?facets=false&sort=rating&page_size=48&page=${page}`, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(HOME_WAIT_MS) })
      return response.ok ? (await response.json()).items as MovieSummary[] : []
    } catch {
      return []
    }
  }))
  // Of the best reviewed, the ones most people will recognise come first.
  return pages.flat().filter(film => film.field_sources?.title !== 'generated').sort((a, b) => b.tmdb_popularity - a.tmdb_popularity)
}

/** Well-reviewed films from about the last year that have a photo, most popular first. */
export async function getLatestFilms(): Promise<MovieSummary[]> {
  const since = new Date(Date.now() - 400 * 86_400_000).toISOString().slice(0, 10)
  try {
    const pages = await Promise.all([1, 2, 3].map(async page => {
      const response = await fetch(`${BACKEND_BASE_URL}/api/movies/browse?facets=false&status=released&sort=popularity&page_size=48&page=${page}`, { next: { revalidate: 600 }, signal: AbortSignal.timeout(HOME_WAIT_MS) })
      return response.ok ? (await response.json()).items as MovieSummary[] : []
    }))
    return pages.flat().filter(film => film.backdrop_url && film.release_date >= since && parseInt(film.rotten_tomatoes ?? '', 10) >= 60)
  } catch {
    return []
  }
}

/** The film that leads a filtered list, such as a genre or a director. */
export async function getFirstFilm(filters: Record<string, string>): Promise<MovieSummary | undefined> {
  try {
    const response = await fetch(`${BACKEND_BASE_URL}/api/movies/browse?${new URLSearchParams({ ...filters, sort: 'rating', page_size: '6', facets: 'false' })}`, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(HOME_WAIT_MS) })
    const films: MovieSummary[] = response.ok ? (await response.json()).items : []
    return films.find(film => film.backdrop_url) ?? films[0]
  } catch {
    return undefined
  }
}

async function read<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(`${BACKEND_BASE_URL}/api/${path}`, { next: { revalidate: FRESH_SECONDS }, signal: AbortSignal.timeout(HOME_WAIT_MS) })
    return response.ok ? await response.json() : null
  } catch {
    return null
  }
}

export const getPerson = cache((name: string) => read<PersonProfile>(`people?${new URLSearchParams({ name })}`))
export const getCollections = () => read<CollectionShelf[]>('collections')
export const getCollection = cache((kind: CollectionKind, name: string) => read<FilmCollection>(`collections/${kind}?${new URLSearchParams({ name })}`))
export const getBoxOffice = () => read<BoxOfficeCharts>('box-office')

/** Every film's address. Throws when the API is unavailable; an earlier answer is kept for a day. */
export async function getFilmAddresses(): Promise<{ slug: string; changed: string }[]> {
  const response = await fetch(`${BACKEND_BASE_URL}/api/film-addresses`, { next: { revalidate: 86_400 }, signal: AbortSignal.timeout(55_000) })
  if (!response.ok) throw new Error(`The film list answered ${response.status}`)
  return response.json()
}
