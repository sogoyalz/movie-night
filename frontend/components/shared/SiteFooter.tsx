import Link from 'next/link'

export function SiteFooter() {
  return <footer className="site-footer">
    <Link href="/" className="footer-wordmark">Movie Night</Link>
    <div className="footer-links"><Link href="/movies">Library</Link><Link href="/upcoming">Upcoming</Link><Link href="/compare">Compare films</Link><Link href="/movie-night">Group Night</Link><Link href="/history">History</Link><Link href="/account-security">Account security</Link><Link href="/about">About &amp; sources</Link></div>
  </footer>
}
