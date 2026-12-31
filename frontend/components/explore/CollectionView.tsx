'use client'

import { useState } from 'react'
import Link from 'next/link'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { MovieCard } from '@/components/shared/MovieCard'
import { MovieGridSkeleton } from '@/components/shared/MovieGridSkeleton'
import { Pagination } from '@/components/shared/Pagination'
import { EmptyState, ErrorState } from '@/components/shared/QueryState'
import { Reveal } from '@/components/shared/Reveal'
import { SectionHeading } from '@/components/shared/SectionHeading'
import { movieApi, type FilmCollection } from '@/lib/api'
import { collectionPath, collectionTitle, type CollectionKind } from '@/lib/collections'

const ORDERS = [['popular', 'Best known'], ['newest', 'Newest'], ['oldest', 'Oldest']] as const
const isMissing = (error: unknown) => isAxiosError(error) && error.response?.status === 404

export function CollectionView({ kind, name, initial }: { kind: CollectionKind; name: string; initial?: FilmCollection }) {
  const [sort, setSort] = useState<string>('popular')
  const [page, setPage] = useState(1)
  const query = useQuery({
    queryKey: ['collection', kind, name, sort, page], queryFn: () => movieApi.getCollection(kind, { name, sort, page }),
    initialData: sort === 'popular' && page === 1 ? initial : undefined, placeholderData: keepPreviousData,
    retry: (count, error) => !isMissing(error) && count < 3,
  })
  const found = query.data
  const span = found && (found.first_year === found.last_year ? String(found.first_year) : `${found.first_year} to ${found.last_year}`)
  return <main className="page-shell">
    <section className="hero-panel">
      <h1 className="hero-title" data-long={name.length > 24 || undefined}>{collectionTitle(kind, found?.name ?? name)}</h1>
      <p className="hero-copy">{found ? `${found.film_count.toLocaleString('en-US')} ${found.film_count === 1 ? 'film' : 'films'} in the library, ${span}.` : 'Films in the library that share this.'}</p>
      <div className="hero-actions"><Link className="text-action" href="/explore">More ways to explore</Link></div>
    </section>
    {query.isPending && <MovieGridSkeleton title="Loading films" />}
    {query.isError && (isMissing(query.error) ? <EmptyState title="Nothing here yet" description="No film in the library shares this. Try another way in." /> : <ErrorState title="These films didn’t load" description="Try again in a moment." onRetry={() => void query.refetch()} />)}
    {found && <>
      {found.film_count > 2 && <div className="choice-row" role="group" aria-label="Order films by">{ORDERS.map(([value, label]) => <button key={value} aria-pressed={sort === value} onClick={() => { setSort(value); setPage(1) }}>{label}</button>)}</div>}
      <div className="section-grid collection-grid" aria-busy={query.isPlaceholderData}>{found.films.map(movie => <MovieCard key={movie.id} movie={movie} />)}</div>
      <Pagination page={found.page} totalPages={found.total_pages} onChange={next => { setPage(next); document.querySelector('.choice-row')?.scrollIntoView() }} />
      {found.directors.length > 0 && <Reveal><section className="home-chapter"><SectionHeading title="Who keeps coming back" description="Directors with more than one of these films." /><ul className="partner-list">{found.directors.map(person => <li key={person.name}><Link href={`/people/${encodeURIComponent(person.name)}`}><strong>{person.name}</strong><span>{person.film_count} films</span></Link></li>)}</ul></section></Reveal>}
      {found.related.length > 0 && <Reveal><section className="home-chapter"><SectionHeading title="Follow the thread" description="What else these films have in common." /><ul className="partner-list">{found.related.map(link => <li key={`${link.kind}:${link.name}`}><Link href={collectionPath(link.kind, link.name)}><strong>{collectionTitle(link.kind, link.name)}</strong><span>{link.film_count} of these films</span></Link></li>)}</ul></section></Reveal>}
    </>}
  </main>
}
