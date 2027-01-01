'use client'

import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { MovieArtwork } from '@/components/shared/MovieArtwork'
import { ErrorState, LoadingState } from '@/components/shared/QueryState'
import { Reveal } from '@/components/shared/Reveal'
import { SectionHeading } from '@/components/shared/SectionHeading'
import { movieApi, type CollectionShelf } from '@/lib/api'
import { capitalised, collectionPath, type CollectionKind } from '@/lib/collections'

const SHELVES: Record<CollectionKind, string> = {
  theme: 'What it’s about', 'filmed-in': 'Where it was shot', 'set-in': 'Where it takes place', award: 'What it won',
  'based-on': 'What it came from', country: 'Where it was made', language: 'What they speak',
}
const PICTURED = new Set<CollectionKind>(['theme', 'filmed-in', 'set-in'])

export function ExploreView({ initial }: { initial?: CollectionShelf[] }) {
  const query = useQuery({ queryKey: ['collections'], queryFn: movieApi.getCollections, initialData: initial })
  return <main className="page-shell">
    <section className="hero-panel"><h1 className="hero-title">Pull a thread.</h1><p className="hero-copy">Every time-travel film. Everything shot in Vancouver. All the Best Picture winners here. Pick one and see where it goes.</p></section>
    {query.isPending && <LoadingState title="Gathering collections" description="Sorting films by theme, place and prize." />}
    {query.isError && <ErrorState title="Collections didn’t load" description="Try again in a moment." onRetry={() => void query.refetch()} />}
    {query.data?.map(shelf => <Reveal key={shelf.kind}><section className="home-chapter">
      <SectionHeading title={SHELVES[shelf.kind]} />
      {PICTURED.has(shelf.kind)
        ? <div className="genre-doors">{shelf.items.map(item => <Link className="genre-door" key={item.name} href={collectionPath(shelf.kind, item.name)}><MovieArtwork src={item.backdrop_url} title={item.name} genres={[]} backdrop sizes="(max-width: 900px) 50vw, 25vw" /><div><h3>{capitalised(item.name)}</h3><small>{item.film_count} films</small></div></Link>)}</div>
        : <ul className="partner-list collection-links">{shelf.items.map(item => <li key={item.name}><Link href={collectionPath(shelf.kind, item.name)}><strong>{item.name}</strong><span>{item.film_count.toLocaleString('en-US')} films</span></Link></li>)}</ul>}
    </section></Reveal>)}
    <Link className="onward" href="/guess"><strong>Guess the film</strong><span>One a day, seen from far too close. You get six tries.</span></Link>
    <Link className="onward" href="/cinematography"><strong>How films look</strong><span>New to cinematography? Move the camera, the light and the colours yourself.</span></Link>
  </main>
}
