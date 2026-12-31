import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Terms of use', description: 'The short rules for using Movie Night.', alternates: { canonical: '/terms' } }

export default function TermsPage() {
  return <main className="page-shell"><section className="panel">
    <h1>Terms of use</h1>
    <p>Movie Night is free to use for finding films and choosing what to watch. By using it, you agree to these short rules.</p>
    <h2>Using the site</h2>
    <p>Keep your password and recovery code safe. Do not try to break into accounts, overload the site or copy its data in bulk. An account used that way may be removed.</p>
    <h2>Film information</h2>
    <p>Film details, scores and money figures come from outside sources and can be wrong or out of date. Forecasts are experiments, not advice. Film names, posters and photos belong to their owners. Sources are listed on the <Link href="/about">About</Link> page.</p>
    <p>Found a mistake? <a href="https://github.com/sogoyalz/movie-night/issues" rel="noreferrer">Tell us here</a>.</p>
    <h2>No guarantee</h2>
    <p>This is a personal project, provided as it is. It may be slow, change or stop, and saved data could be lost. You can download your data in <Link href="/account-security">Account security</Link>.</p>
    <p>See also <Link href="/privacy">Your privacy</Link>. Last updated 31 December 2026.</p>
  </section></main>
}
