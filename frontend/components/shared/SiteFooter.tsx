import Link from 'next/link'

export function SiteFooter() {
  return <footer className="site-footer">
    <Link href="/" className="footer-wordmark">Movie Night</Link>
    <div className="footer-links"><Link href="/movies">Library</Link><Link href="/reel">The Reel</Link><Link href="/explore">Explore</Link><Link href="/guess">Guess the film</Link><Link href="/cinematography">How films look</Link><Link href="/box-office">Box office</Link><Link href="/upcoming">Upcoming</Link><Link href="/compare">Compare films</Link><Link href="/movie-night">Group Night</Link><Link href="/history">History</Link><Link href="/account-security">Account security</Link><Link href="/about">About &amp; sources</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></div>
  </footer>
}
