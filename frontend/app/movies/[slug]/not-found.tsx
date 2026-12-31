import Link from 'next/link'

export default function FilmNotFound() {
  return <main className="page-shell missing-page"><h1>Movie not found</h1><p>No film in the library has this address. It may have moved, or the address may be mistyped.</p><div className="hero-actions"><Link className="cta-button" href="/search">Search for a film</Link><Link className="text-action" href="/movies">Browse the library</Link></div></main>
}
