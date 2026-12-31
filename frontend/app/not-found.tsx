import Link from 'next/link'

export default function NotFound() {
  return <main className="page-shell missing-page"><h1>This reel is missing.</h1><p>The page may have moved, or the address may be mistyped.</p><div className="hero-actions"><Link className="cta-button" href="/movies">Browse the library</Link><Link className="text-action" href="/">Go to the homepage</Link></div></main>
}
