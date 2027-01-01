'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { SlidersHorizontal, User, X } from 'lucide-react'
import { MovieArtwork } from '@/components/shared/MovieArtwork'
import { Pagination } from '@/components/shared/Pagination'
import { EmptyState, ErrorState, LoadingState } from '@/components/shared/QueryState'
import { SearchBar } from '@/components/shared/SearchBar'
import { SearchStarters } from '@/components/shared/SearchStarters'
import { movieApi, type CatalogFacets, type MovieSummary } from '@/lib/api'
import { formatRuntime } from '@/lib/formatters'

const filters: { key: string; label: string; options: (facets: CatalogFacets) => (string | number)[]; text?: (value: string) => string }[] = [
  { key: 'genre', label: 'Genre', options: facets => facets.genres },
  { key: 'year', label: 'Year', options: facets => facets.years },
  { key: 'min_rating', label: 'IMDb rating', options: () => [9, 8, 7, 6], text: value => `${value} or higher` },
  { key: 'status', label: 'Release', options: facets => facets.statuses, text: value => value[0].toUpperCase() + value.slice(1) },
  { key: 'director', label: 'Director', options: facets => facets.directors },
  { key: 'studio', label: 'Studio', options: facets => facets.studios },
  { key: 'franchise', label: 'Series', options: facets => facets.franchises },
]
const sorts = [['relevance', 'Best match'], ['popularity', 'Most popular'], ['rating', 'IMDb rating'], ['release', 'Newest'], ['title', 'Title A to Z']]

function ResultRow({ movie }: { movie: MovieSummary }) {
  const facts = [movie.release_date.slice(0, 4), formatRuntime(movie.runtime), movie.genres.slice(0, 2).join(', ')].filter(Boolean)
  return <li><Link className="result-row" href={`/movies/${movie.slug}`}>
    <span className="result-art"><MovieArtwork src={movie.poster_url} title={movie.title} genres={movie.genres} year={Number(movie.release_date.slice(0, 4))} /></span>
    <span className="result-copy">
      <strong>{movie.title}</strong>
      <span className="result-facts">{facts.map(fact => <span key={fact}>{fact}</span>)}</span>
      {movie.overview && <span className="result-overview">{movie.overview}</span>}
      {(movie.directors.length > 0 || movie.cast.length > 0) && <span className="result-people">{movie.directors.length > 0 && <>Directed by {movie.directors.slice(0, 2).join(' and ')}</>}{movie.directors.length > 0 && movie.cast.length > 0 && '. '}{movie.cast.length > 0 && <>With {movie.cast.slice(0, 3).join(', ')}</>}</span>}
    </span>
    {(movie.rotten_tomatoes || movie.imdb_rating) && <span className="result-score">{movie.rotten_tomatoes || movie.imdb_rating}<small>{movie.rotten_tomatoes ? 'Rotten Tomatoes' : 'IMDb'}</small></span>}
  </Link></li>
}

export function SearchResults() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [filtersOpen, setFiltersOpen] = useState(false)
  const query = (searchParams.get('q') || '').trim()
  const sort = searchParams.get('sort') || 'relevance'
  const page = Math.max(1, Number(searchParams.get('page')) || 1)
  const active = filters.flatMap(filter => { const value = searchParams.get(filter.key); return value ? [{ ...filter, value }] : [] })

  // Everything lives in the address, so results can be shared and Back works.
  function change(updates: Record<string, string | number | null>, history: 'push' | 'replace' = 'replace') {
    const next = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries({ page: null, ...updates })) if (value === null || value === '') next.delete(key); else next.set(key, String(value))
    router[history](`${pathname}?${next}`, { scroll: history === 'push' })
  }

  const params = { q: query, sort, page, page_size: 20, ...Object.fromEntries(active.map(filter => [filter.key, filter.value])) }
  const results = useQuery({
    queryKey: ['search', params],
    queryFn: ({ signal }) => movieApi.searchMovies(params, signal),
    enabled: query.length > 0,
    // Hold the current list while a filter or page of the same search loads.
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[1] as { q?: string } | undefined)?.q === query ? previous : undefined,
  })
  const menus = useQuery({ queryKey: ['filter-menus'], queryFn: ({ signal }) => movieApi.filterMenus(signal), enabled: filtersOpen, staleTime: 600_000 })
  const data = results.data

  return <main className="page-shell search-page">
    <h1>{query ? <>Results for “{query}”</> : 'Search the library'}</h1>
    <SearchBar initialValue={query} />
    {!query && <SearchStarters onNavigate={() => {}} />}

    {query && <>
      <div className="search-toolbar">
        <p role="status">{data ? `${data.total.toLocaleString('en-US')} ${data.total === 1 ? 'film' : 'films'}` : 'Searching…'}</p>
        <button className="cta-button secondary-button" aria-expanded={filtersOpen} aria-controls="search-filters" onClick={() => setFiltersOpen(!filtersOpen)}><SlidersHorizontal size={15} aria-hidden="true" /> Filters{active.length > 0 && ` (${active.length})`}</button>
        <label>Sort by <select className="compare-select" value={sort} onChange={event => change({ sort: event.target.value === 'relevance' ? null : event.target.value })}>{sorts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      </div>
      <div className="search-filters" id="search-filters" hidden={!filtersOpen}>{filters.map(filter => <label key={filter.key}>{filter.label}
        <select className="compare-select" value={searchParams.get(filter.key) || ''} onChange={event => change({ [filter.key]: event.target.value })}><option value="">Any</option>{menus.data && filter.options(menus.data).map(option => <option key={option} value={option}>{filter.text ? filter.text(String(option)) : option}</option>)}</select>
      </label>)}</div>
      {active.length > 0 && <div className="active-filters">{active.map(filter => <button key={filter.key} onClick={() => change({ [filter.key]: null })} aria-label={`Remove ${filter.label} filter: ${filter.value}`}>{filter.text ? filter.text(filter.value) : filter.value} <X size={13} aria-hidden="true" /></button>)}<button className="clear-filters" onClick={() => change(Object.fromEntries(filters.map(filter => [filter.key, null])))}>Clear all</button></div>}
    </>}

    {data?.corrected_query && <p className="search-note">No exact match for “{query}”. Showing results for <Link href={`/search?q=${encodeURIComponent(data.corrected_query)}`}>{data.corrected_query}</Link>.</p>}
    {data?.partial && <p className="search-note">No film matches every word, so these match most of them.</p>}
    {data && data.people.length > 0 && page === 1 && <ul className="people-matches" aria-label="People">{data.people.map(person => <li key={person.name}><Link href={`/people/${encodeURIComponent(person.name)}`}><span className="person-mark"><User size={17} aria-hidden="true" /></span><span><strong>{person.name}</strong><small>{person.roles.join(', ')}, {person.film_count} {person.film_count === 1 ? 'film' : 'films'}</small></span></Link></li>)}</ul>}

    {query && results.isPending && <LoadingState title="Searching films" description="Checking titles, people and stories." />}
    {results.isError && <ErrorState title="Search unavailable" description="Results could not be loaded. Check your connection and try again." onRetry={() => void results.refetch()} />}
    {data && !data.items.length && <EmptyState title="No films found" description={active.length ? 'Try removing a filter.' : 'Check the spelling, or try a person, genre or decade.'} />}
    {data && data.items.length > 0 && <ol className="result-list" key={`${query}-${page}`} aria-busy={results.isPlaceholderData}>{data.items.map(movie => <ResultRow key={movie.id} movie={movie} />)}</ol>}
    {data && <Pagination page={data.page} totalPages={data.total_pages} onChange={next => change({ page: next }, 'push')} />}
  </main>
}
