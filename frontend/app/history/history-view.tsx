'use client'

import { useState } from 'react'
import Link from 'next/link'
import { X } from 'lucide-react'
import { MovieCard } from '@/components/shared/MovieCard'
import { SearchStarters } from '@/components/shared/SearchStarters'
import { SectionHeading } from '@/components/shared/SectionHeading'
import { forgetFilm, forgetFilms, useViewedFilms, type ViewedFilm } from '@/lib/viewing-history'

/** Midnight-based, so "Yesterday" means the calendar day and not 24 hours ago. */
function dayLabel(viewedAt: number, now: Date) {
  const midnight = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  const days = Math.round((midnight(now) - midnight(new Date(viewedAt))) / 86_400_000)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  return days < 7 ? 'Earlier this week' : 'Before that'
}

export function HistoryView() {
  const films = useViewedFilms()
  const [now] = useState(() => new Date())
  const days = new Map<string, ViewedFilm[]>()
  for (const film of films ?? []) {
    const label = dayLabel(film.viewed_at, now)
    days.set(label, [...(days.get(label) ?? []), film])
  }
  return <main className="page-shell history-page">
    <section className="hero-panel">
      <h1 className="hero-title">Films you’ve looked at</h1>
      <p className="hero-copy">This list is kept in this browser only. It isn’t added to your account or shared with friends.</p>
      {films && films.length > 0 && <div className="hero-actions"><button className="cta-button secondary-button" onClick={forgetFilms}>Clear viewed films</button></div>}
    </section>
    {films?.length === 0 && <section className="panel empty-state"><h2>Nothing here yet</h2><p className="subtle">Open a film and it will show up here, so you can find it again.</p><Link className="cta-button" href="/movies">Explore the library</Link></section>}
    {[...days].map(([label, items]) => <section className="home-chapter" key={label} aria-label={label}>
      <SectionHeading title={label} />
      <div className="section-grid">{items.map(film => <div className="history-film" key={film.id}>
        <MovieCard movie={film} />
        <button className="icon-button history-remove" aria-label={`Remove ${film.title} from history`} onClick={() => forgetFilm(film.id)}><X size={16} aria-hidden="true" /></button>
      </div>)}</div>
    </section>)}
    {films && <section className="home-chapter" aria-label="Searches"><SectionHeading title="Searches" /><SearchStarters onNavigate={() => {}} /></section>}
  </main>
}
