import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site'

export default function robots(): MetadataRoute.Robots {
  // Personal pages carry "noindex" instead: a crawler has to be let in to read that.
  const disallow = ['/api/auth/', '/api/watchlist', '/api/movie-nights', '/api/assistant', '/api/admin']
  return { rules: { userAgent: '*', allow: '/', disallow }, sitemap: `${SITE_URL}/sitemap.xml` }
}
