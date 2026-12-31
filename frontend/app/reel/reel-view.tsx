'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useInfiniteQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { WatchlistButton } from '@/components/movies/WatchlistButton'
import { FilmLightStyle } from '@/components/shared/FilmLightStyle'
import { MovieArtwork } from '@/components/shared/MovieArtwork'
import { ErrorState, LoadingState } from '@/components/shared/QueryState'
import { movieApi, type ReelFilm } from '@/lib/api'
import { genreLight } from '@/lib/film-light'
import { formatRuntime, largeStill } from '@/lib/formatters'

const PLACE = 'movie-night-reel-place'
const SHUFFLES = 20
const genres = ['Comedy', 'Thriller', 'Romance', 'Science Fiction', 'Action', 'Drama', 'Animation', 'Horror', 'Crime', 'Family']

interface Place { seed: number; genre: string; index: number }

/** Back from a film page returns to the same film; a new visit gets a new shuffle. */
function lastPlace(genre: string): Place {
  try {
    const place = JSON.parse(sessionStorage.getItem(PLACE) || 'null') as Place | null
    if (place && place.genre === genre && Number.isInteger(place.seed) && place.seed >= 0 && place.seed < SHUFFLES && Number.isInteger(place.index) && place.index >= 0) return place
  } catch { /* Start fresh. */ }
  return { seed: Math.floor(Math.random() * SHUFFLES), genre, index: 0 }
}

function Slide({ film, active, near }: { film: ReelFilm; active: boolean; near: boolean }) {
  const facts = [film.release_date.slice(0, 4), formatRuntime(film.runtime), film.rotten_tomatoes && !film.hook?.includes('Rotten Tomatoes') ? `${film.rotten_tomatoes} Rotten Tomatoes` : null].filter(Boolean)
  const people = [...new Set([...film.directors.slice(0, 1), ...film.cast.slice(0, 2)])]
  return <article className="reel-slide" data-active={active || undefined} aria-label={film.title}>
    <div className="reel-still">{near && <MovieArtwork src={largeStill(film.backdrop_url)} title={film.title} genres={film.genres} year={Number(film.release_date.slice(0, 4))} backdrop priority={active} />}</div>
    <div className="reel-copy">
      <h2 className="screen-title" data-length={film.title.length > 26 ? 'long' : 'medium'}><Link href={`/movies/${film.slug}`}>{film.title}</Link></h2>
      <div className="reel-say">
        {film.hook && <p className="reel-hook">{film.hook}</p>}
        {film.overview && <p className="reel-overview">{film.overview}</p>}
        <p className="film-hero-facts">{facts.map(fact => <span key={fact}>{fact}</span>)}</p>
        {people.length > 0 && <p className="reel-people">{people.map(name => <Link key={name} href={`/people/${encodeURIComponent(name)}`}>{name}</Link>)}</p>}
        <div className="hero-actions"><Link className="cta-button" href={`/movies/${film.slug}`}>See the film</Link>{active && <WatchlistButton movieId={film.id} />}</div>
      </div>
    </div>
  </article>
}

function Reel({ genre }: { genre: string }) {
  const [place] = useState(() => lastPlace(genre))
  const [index, setIndex] = useState(place.index)
  const frame = useRef<HTMLDivElement>(null)
  const returned = useRef(false)
  const reel = useInfiniteQuery({
    queryKey: ['reel', place.seed, genre], initialPageParam: 1, staleTime: Infinity, gcTime: 30 * 60 * 1000,
    queryFn: ({ pageParam }) => movieApi.getReel({ seed: place.seed, page: pageParam, ...(genre ? { genre } : {}) }),
    getNextPageParam: page => page.next_page ?? undefined,
  })
  const films = reel.data?.pages.flatMap(page => page.items) ?? []
  const count = films.length
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = reel

  useLayoutEffect(() => {
    const node = frame.current
    if (returned.current || !node || !count) return
    // The stored place may be further than what is loaded again so far.
    if (place.index >= count && hasNextPage && !isFetchNextPageError) { if (!isFetchingNextPage) void fetchNextPage(); return }
    returned.current = true
    node.scrollTo({ top: Math.min(place.index, count - 1) * node.clientHeight, behavior: 'instant' })
  }, [count, place.index, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage])

  useEffect(() => {
    if (returned.current && count - index <= 4 && hasNextPage && !isFetchingNextPage && !isFetchNextPageError) void fetchNextPage()
  }, [count, index, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage])

  useEffect(() => {
    try { sessionStorage.setItem(PLACE, JSON.stringify({ seed: place.seed, genre, index })) } catch { /* The place is only a convenience. */ }
  }, [place.seed, genre, index])

  const move = useCallback((by: number) => {
    const node = frame.current
    if (node) node.scrollTo({ top: (Math.round(node.scrollTop / node.clientHeight) + by) * node.clientHeight, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('dialog[open]') || (event.target as HTMLElement).closest('input,textarea,select')) return
      const by = event.key === 'ArrowDown' || event.key === 'PageDown' ? 1 : event.key === 'ArrowUp' || event.key === 'PageUp' ? -1 : 0
      if (by) { event.preventDefault(); move(by) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [move])

  if (reel.isPending) return <div className="reel-wait"><LoadingState title="Threading the film" description="Picking films for you to scroll through." /></div>
  if (!count) return <div className="reel-wait"><ErrorState title="The Reel didn’t start" description="Films could not be loaded right now." onRetry={() => void reel.refetch()} /></div>
  const light = genreLight(films[Math.min(index, count - 1)].genres[0])
  return <>
    <FilmLightStyle light={light} />
    <div className="reel-frame" ref={frame} tabIndex={0} role="group" aria-label="Films, one at a time" onScroll={event => {
      if (!returned.current) return
      const next = Math.round(event.currentTarget.scrollTop / event.currentTarget.clientHeight)
      if (next !== index && next < count) setIndex(next)
    }}>
      {films.map((film, position) => <Slide key={film.id} film={film} active={position === index} near={Math.abs(position - index) <= 2} />)}
      {!hasNextPage && <div className="reel-slide reel-end"><h2>That’s every film here.</h2><Link className="cta-button" href="/discover">Explore another way</Link></div>}
      {isFetchNextPageError && <div className="reel-slide reel-end"><h2>More films didn’t load.</h2><button className="cta-button" onClick={() => void fetchNextPage()}>Try again</button></div>}
    </div>
    <div className="reel-steps"><button className="icon-button" aria-label="Previous film" disabled={index === 0} onClick={() => move(-1)}><ChevronUp size={20} /></button><button className="icon-button" aria-label="Next film" onClick={() => move(1)}><ChevronDown size={20} /></button></div>
  </>
}

export function ReelView() {
  const router = useRouter()
  const asked = useSearchParams().get('genre') ?? ''
  const choices = asked && !genres.includes(asked) ? [asked, ...genres] : genres
  return <main className="reel-page">
    <h1 className="sr-only">The Reel</h1>
    <div className="reel-genres choice-row" role="group" aria-label="Genre">{['', ...choices].map(genre => <button key={genre} aria-pressed={genre === asked} onClick={() => router.replace(genre ? `/reel?genre=${encodeURIComponent(genre)}` : '/reel', { scroll: false })}>{genre || 'Everything'}</button>)}</div>
    <Reel key={asked} genre={asked} />
  </main>
}
