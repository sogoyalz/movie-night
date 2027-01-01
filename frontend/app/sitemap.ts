import type { MetadataRoute } from 'next'
import { getFilmAddresses } from '@/lib/server-api'
import { SITE_URL } from '@/lib/site'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const PAGES = ['', '/movies', '/discover', '/upcoming', '/reel', '/explore', '/guess', '/cinematography', '/box-office', '/recommendations', '/movie-night', '/compare', '/about', '/privacy', '/terms']

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // An outage must fail here. A short list would tell search engines the films are gone.
  const films = await getFilmAddresses()
  return [
    ...PAGES.map(path => ({ url: `${SITE_URL}${path || '/'}` })),
    ...films.map(film => ({ url: `${SITE_URL}/movies/${encodeURIComponent(film.slug)}`, lastModified: film.changed.slice(0, 10) })),
  ]
}
