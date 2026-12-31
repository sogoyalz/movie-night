'use client'

import { Suspense, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { keepPreviousData, useQueries, useQuery } from '@tanstack/react-query'

import { FilmComparison } from '@/components/compare/FilmComparison'
import { ShareCompareButton } from '@/components/compare/ShareCompareButton'
import { EmptyState, ErrorState, LoadingState } from '@/components/shared/QueryState'
import { movieApi } from '@/lib/api'

const MAX_FILMS = 4

export default function ComparePage() {
  return (
    <Suspense fallback={<main className="page-shell"><p className="subtle">Loading…</p></main>}>
      <CompareWorkspace />
    </Suspense>
  )
}

function CompareWorkspace() {
  const selectedIds = parseSelectedIds(useSearchParams().get('ids'))
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(1)

  const picker = useQuery({
    queryKey: ['compare-catalog', filter, page],
    queryFn: ({ signal }) => movieApi.browseCatalog({ q: filter.trim() || undefined, sort: 'popularity', page, page_size: 24 }, signal),
    placeholderData: keepPreviousData,
  })
  const chosen = useQueries({
    queries: selectedIds.map(id => ({ queryKey: ['movie', id], queryFn: () => movieApi.getMovieDetails(id) })),
  })
  const films = chosen.flatMap(query => query.data ? [query.data] : [])
  const listed = [...films, ...(picker.data?.items ?? []).filter(movie => !selectedIds.includes(movie.id))]

  function toggle(id: number) {
    // Read the address itself, so two quick choices both count.
    const url = new URL(window.location.href)
    const current = parseSelectedIds(url.searchParams.get('ids'))
    const next = current.includes(id) ? current.filter(item => item !== id) : [...current, id].slice(0, MAX_FILMS)
    if (next.length) url.searchParams.set('ids', next.join(','))
    else url.searchParams.delete('ids')
    window.history.replaceState(null, '', url)
  }

  return (
    <main className="page-shell">
      <section className="hero-panel">
        <h1 className="hero-title">Can’t choose? Compare.</h1>
        <p className="hero-copy">Put up to four films side by side: ratings, running time, cast, budget and what they earned.</p>
        <div className="hero-actions" style={{ marginTop: 22 }}>
          <ShareCompareButton ids={selectedIds} />
          <Link className="text-action" href="/movies">Browse library</Link>
        </div>
      </section>

      {selectedIds.length < 2 ? <EmptyState title={selectedIds.length ? 'Pick one more film' : 'Pick at least two films'} description="Choose from the list below. The comparison appears here." /> : null}
      {selectedIds.length > 1 && chosen.some(query => query.isPending) ? <LoadingState title="Lining them up" description="Getting the details of each film." /> : null}
      {selectedIds.length > 1 && films.length > 1 ? <FilmComparison films={films} /> : null}
      {chosen.some(query => query.isError) ? <ErrorState title="A film is missing" description="One of the chosen films couldn’t be loaded." onRetry={() => chosen.forEach(query => query.isError && void query.refetch())} /> : null}

      <section style={{ marginTop: 40 }}>
        <label htmlFor="compare-search">Find films to compare</label>
        <input
          id="compare-search"
          className="search-input"
          onChange={event => { setFilter(event.target.value); setPage(1) }}
          placeholder="Title, series, person or studio"
          value={filter}
        />
        {picker.isError ? <ErrorState title="Films unavailable" description="The list of films couldn’t be loaded." onRetry={() => void picker.refetch()} /> : null}
        {picker.data?.total === 0 ? <p className="subtle" role="status">No films match “{filter}”.</p> : null}
        <div className="compare-picker" style={{ marginTop: 24 }}>
          {listed.map(movie => {
            const selected = selectedIds.includes(movie.id)
            return <button className="cta-button" key={movie.id} aria-pressed={selected} disabled={!selected && selectedIds.length >= MAX_FILMS} onClick={() => toggle(movie.id)} type="button">{movie.title}</button>
          })}
        </div>
        {picker.data && picker.data.total_pages > 1 ? (
          <div className="hero-actions" style={{ marginTop: 18 }}>
            <button className="cta-button secondary-button" disabled={page <= 1} onClick={() => setPage(page - 1)} type="button">Previous</button>
            <span className="page-count">Page {picker.data.page} of {picker.data.total_pages}</span>
            <button className="cta-button secondary-button" disabled={page >= picker.data.total_pages} onClick={() => setPage(page + 1)} type="button">More films</button>
          </div>
        ) : null}
      </section>
    </main>
  )
}

function parseSelectedIds(raw: string | null) {
  return [...new Set((raw ?? '').split(',').map(value => Number(value.trim())).filter(value => Number.isInteger(value) && value > 0))].slice(0, MAX_FILMS)
}
