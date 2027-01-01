import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Privacy', description: 'What Movie Night stores, where it is kept and how to remove it.', alternates: { canonical: '/privacy' } }

export default function PrivacyPage() {
  return <main className="page-shell"><section className="panel">
    <h1>Your privacy</h1>
    <p>Movie Night is a personal, non-commercial project. It has no advertising and no visitor tracking, and it does not sell your data. You can browse every film without an account.</p>
    <h2>If you make an account</h2>
    <p>We store your username, a scrambled form of your password that cannot be read back, your watchlist and your film preferences. If you turn on two-step sign-in, we also store its key in encrypted form. We never ask for an email address or your real name. For each browser you sign in with, we keep the time and a short name such as “Safari on iPhone”.</p>
    <p>If you join a Group Night, we store the name you choose, your film limits and your votes. Other members can see your name and progress. Votes stay private until the reveal.</p>
    <h2>Kept in your browser</h2>
    <p>The films you open, your recent searches and your results in <Link href="/guess">Guess the film</Link> stay in your browser, not on our server. You can clear films and searches on the <Link href="/history">History</Link> page, and everything by clearing this site’s data in your browser. We use cookies only to keep you signed in, hold your place in a room and limit abuse.</p>
    <h2>Other services involved</h2>
    <p>The website runs on Vercel, the server on Render and the database on Neon, all in their cloud services. Like any host, they handle your internet address to deliver pages. We also use it to limit repeated requests.</p>
    <p>Some pictures load straight from TMDB, Wikimedia and Unsplash, and trailers play from YouTube, so those services see your internet address too. If AI reading is on for Group Night, only the message you type to the host goes to Cloudflare.</p>
    <h2>Seeing and removing your data</h2>
    <p>In <Link href="/account-security">Account security</Link> you can download your data or delete your account. Deleting removes your watchlist, preferences and any rooms you host straight away. Private backups, kept on GitHub, may hold an earlier copy for up to 30 days. If one is ever restored, deleted accounts are removed from it again.</p>
    <h2>Questions</h2>
    <p>Ask on the <a href="https://github.com/sogoyalz/movie-night/issues" rel="noreferrer">project’s public page</a>, but do not post personal details there. Report a security or privacy problem <a href="https://github.com/sogoyalz/movie-night/security/advisories/new" rel="noreferrer">privately here</a>.</p>
    <p>Last updated 31 December 2026.</p>
  </section></main>
}
