'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Pagination } from '@/components/shared/Pagination'
import { useQuery } from '@tanstack/react-query'

import { MovieGridSkeleton } from '@/components/shared/MovieGridSkeleton'
import { MovieCard } from '@/components/shared/MovieCard'
import { EmptyState, ErrorState } from '@/components/shared/QueryState'
import { movieApi } from '@/lib/api'

export function EntityMovieGrid({
  title,
  description,
  browseParams,
}: {
  title: string
  description: string
  browseParams: Record<string, string | number | undefined>
}) {
  const [page, setPage] = useState(1)
  const catalogQuery = useQuery({
    queryKey: ['entity-grid', title, JSON.stringify(browseParams), page],
    queryFn: () => movieApi.browseCatalog({ ...browseParams, page, page_size: 48, sort: 'hype' }),
  })

  const items = catalogQuery.data?.items || []

  return (
    <main className="page-shell">
      <section className="hero-panel">
        <h1 className="hero-title">
          {title}
        </h1>
        <p className="hero-copy">{description}</p>
        <div className="hero-actions" style={{ marginTop: 22 }}>
          <Link className="cta-button" href="/discover">
            Explore discovery
          </Link>
          <Link className="text-action" href="/movies">
            Back to library
          </Link>
        </div>
      </section>
      <div className="section-header">
        <div>
          <h2>In the collection.</h2>
          <p>{catalogQuery.data ? `${catalogQuery.data.total.toLocaleString()} ${catalogQuery.data.total === 1 ? 'film' : 'films'}, most talked-about first.` : 'Finding films…'}</p>
        </div>
      </div>
      {catalogQuery.isLoading ? <MovieGridSkeleton title="Loading films" /> : null}
      {catalogQuery.isError ? <ErrorState title="These films didn’t load" description="Try refreshing the page in a moment." /> : null}
      {!catalogQuery.isLoading && !catalogQuery.isError && !items.length ? (
        <EmptyState title="Nothing here yet" description="We don’t have a film for this page. Try searching instead." />
      ) : null}
      {!catalogQuery.isLoading && !catalogQuery.isError && items.length ? <div className="section-grid">{items.map((movie) => <MovieCard key={movie.id} movie={movie} />)}</div> : null}
      <Pagination page={catalogQuery.data?.page || page} totalPages={catalogQuery.data?.total_pages || 1} onChange={setPage} />
    </main>
  )
}
