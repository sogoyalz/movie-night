'use client'

import Link from 'next/link'

export default function PageError({ retry }: { error: unknown; retry: () => void }) {
  return <main className="page-shell missing-page"><h1>The projector jammed.</h1><p role="alert">This page ran into a problem. Your account and watchlist are not affected.</p><div className="hero-actions"><button type="button" className="cta-button" onClick={() => retry()}>Try again</button><Link className="text-action" href="/">Go to the homepage</Link></div></main>
}
