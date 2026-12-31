'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Pagination } from '@/components/shared/Pagination'
import { useQuery } from '@tanstack/react-query'

import { MovieGridSkeleton } from '@/components/shared/MovieGridSkeleton'
import { MovieCard } from '@/components/shared/MovieCard'
import { EmptyState, ErrorState } from '@/components/shared/QueryState'
import { movieApi } from '@/lib/api'

export default function UpcomingPage() {
  const [page, setPage] = useState(1)
  const upcomingQuery = useQuery({
    queryKey: ['upcoming-movies', 'browse', page],
    queryFn: () =>
      movieApi.browseCatalog({
        status: 'future',
        sort: 'release_asc',
        page,
        page_size: 48,
      }),
  })

  return (
    <main className="page-shell">
      <section className="hero-panel">
        <h1 className="hero-title">
          The anticipation is part of it.
        </h1>
        <p className="hero-copy">
          A new story on the horizon. Explore announced films and upcoming releases, then save the ones you don’t want to miss.
        </p>
        <div className="hero-actions" style={{ marginTop: 22 }}>
          <Link className="cta-button" href="/movies">
            Browse all movies
          </Link>
        </div>
      </section>

      <div className="section-header">
        <div>
          <h2>Upcoming and Announced</h2>
          <p>{upcomingQuery.data ? `${upcomingQuery.data.total} ${upcomingQuery.data.total === 1 ? 'film' : 'films'} on the way.` : ''}</p>
        </div>
      </div>
      {upcomingQuery.isLoading ? <MovieGridSkeleton title="Loading upcoming slate" /> : null}
      {upcomingQuery.isError ? <ErrorState title="Upcoming page unavailable" description="The upcoming movie page could not be loaded." /> : null}
      {upcomingQuery.data?.total === 0 ? <EmptyState title="No upcoming films in this catalog" description="Every film here is already out. Browse the library to find one for tonight." /> : null}
      {upcomingQuery.data ? (
        <div className="section-grid">
          {upcomingQuery.data.items.map((movie) => <MovieCard key={movie.id} movie={movie} />)}
        </div>
      ) : null}
      <Pagination page={upcomingQuery.data?.page || page} totalPages={upcomingQuery.data?.total_pages || 1} onChange={setPage} />
    </main>
  )
}
