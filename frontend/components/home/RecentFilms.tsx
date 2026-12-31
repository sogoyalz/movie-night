'use client'

import { MovieCard } from '@/components/shared/MovieCard'
import { SectionHeading } from '@/components/shared/SectionHeading'
import { useViewedFilms } from '@/lib/viewing-history'

/** Films this browser opened before. Absent for a first-time visitor. */
export function RecentFilms() {
  const films = useViewedFilms()
  if (!films?.length) return null
  return <section className="home-chapter"><SectionHeading title="Back to a film you opened" href="/history" action="See your history" />
    <div className="film-rail">{films.slice(0, 6).map(film => <MovieCard key={film.id} movie={film} />)}</div>
  </section>
}
