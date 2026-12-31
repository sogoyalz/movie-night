/** How long a film-library answer counts as fresh, and how long an old one may still be shown while a new one is fetched. */
export const FRESH_SECONDS = 600
const STALE_SECONDS = 7 * 86_400

// Only answers that are the same for every visitor belong here. Anything
// touching an account, a room or an administrator must stay out.
const PUBLIC_PATHS = [
  /^movies(\/(trending|upcoming|released|home|browse))?$/,
  /^movies\/slug\/[^/]+$/,
  /^movies\/\d+(\/related)?$/,
  /^search(\/(instant|suggest|dashboard))?$/,
  /^analytics\/(dashboard|compare)$/,
  /^analytics\/movie\/\d+(\/history|\/sentiment\/timeline)?$/,
  /^(people|box-office|reel)$/,
  /^collections(\/[a-z-]+)?$/,
  /^box-office\/film\/\d+$/,
  /^ai\/movie\/\d+$/,
]

// Free text has endless variations, so searches are kept at the edge but not in the longer-lived store.
const STORED_PARAMS = new Set(['status', 'genre', 'studio', 'director', 'franchise', 'year', 'sort', 'page', 'page_size', 'limit', 'name', 'seed', 'facets'])

export const isPublicCatalog = (path: string) => PUBLIC_PATHS.some(pattern => pattern.test(path))

export const isStorable = (path: string, params: URLSearchParams) =>
  isPublicCatalog(path) && [...params.keys()].every(key => STORED_PARAMS.has(key))

export const CATALOG_HEADERS = {
  'Cache-Control': 'public, max-age=60',
  'Vercel-CDN-Cache-Control': `s-maxage=${FRESH_SECONDS}, stale-while-revalidate=${STALE_SECONDS}, stale-if-error=${STALE_SECONDS}`,
}
