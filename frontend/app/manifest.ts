import type { MetadataRoute } from 'next'

/** Lets phones and computers keep the site on the home screen like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/', name: 'Movie Night', short_name: 'Movie Night', description: 'Discover films, save your watchlist, and choose what to watch together.',
    start_url: '/', display: 'standalone', background_color: '#170e47', theme_color: '#170e47',
    icons: [
      { src: '/icons/app-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/app-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/app-512-full.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [{ name: 'Guess the film', url: '/guess' }, { name: 'The Reel', url: '/reel' }, { name: 'Watchlist', url: '/watchlist' }],
  }
}
