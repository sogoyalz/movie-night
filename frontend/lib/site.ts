/** The public address, used where a full link is needed: the sitemap, canonical links and share previews. */
export const SITE_URL = (process.env.SITE_URL || 'https://movie-night-sogoyalz.vercel.app').replace(/\/$/, '')

/** For pages that are personal or endless, which search engines should not list. */
export const UNLISTED = { index: false, follow: true }
