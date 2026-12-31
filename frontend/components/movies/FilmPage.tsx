'use client'

import { useCallback, useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { useQuery } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { CastList } from '@/components/movies/CastList'
import { FilmRecord } from '@/components/movies/FilmRecord'
import { FilmStory } from '@/components/movies/FilmStory'
import { MovieHero } from '@/components/movies/MovieHero'
import { RelatedFilms } from '@/components/movies/RelatedFilms'
import { EmptyState, ErrorState, LoadingState } from '@/components/shared/QueryState'
import { Reveal } from '@/components/shared/Reveal'
import { movieApi, type MovieDetail } from '@/lib/api'
import { rememberFilm } from '@/lib/viewing-history'

const MovieInsights = dynamic(() => import('@/components/movies/MovieInsights').then(module => module.MovieInsights), { loading: () => <LoadingState title="Opening film insights" description="Loading the stored analysis and film context." /> })
const isMissing = (error: unknown) => isAxiosError(error) && error.response?.status === 404

export function FilmPage({ slug, initialMovie }: { slug: string; initialMovie?: MovieDetail }) {
  const [insightsOpen, setInsightsOpen] = useState(false)
  // The panel is server-rendered, so it can be opened before React is listening for the toggle.
  const syncInsights = useCallback((panel: HTMLDetailsElement | null) => { if (panel?.open) setInsightsOpen(true) }, [])
  const movieQuery = useQuery({
    queryKey: ['movie', slug],
    queryFn: () => movieApi.getMovieBySlug(slug),
    initialData: initialMovie,
    retry: (count, error) => !isMissing(error) && count < 3,
  })
  const movie = movieQuery.data
  useEffect(() => { if (movie) rememberFilm(movie) }, [movie])

  if (!movie) {
    return <main className="page-shell">
      {movieQuery.isPending ? <LoadingState title="Loading your movie" description="Finding the story, cast, and details." />
        : isMissing(movieQuery.error) ? <EmptyState title="Movie not found" description="The requested movie is not in the current catalog." />
          : <ErrorState title="Movie detail unavailable" description="This movie page could not be loaded right now." onRetry={() => void movieQuery.refetch()} />}
    </main>
  }

  return <main className="film-page">
    <MovieHero movie={movie} />
    <div className="page-shell film-body">
      <FilmStory movie={movie} />
      <CastList movie={movie} />
      {movie.trailer_embed_url && <Reveal><section className="cinema-trailer"><h2 className="film-heading">Trailer</h2><div className="video-shell"><iframe loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen src={movie.trailer_embed_url} title={`${movie.title} trailer`} /></div></section></Reveal>}
      <FilmRecord movie={movie} />
      <details ref={syncInsights} onToggle={event => setInsightsOpen(event.currentTarget.open)} className="cinema-details">
        <summary>Audience data <span>Attention scores, estimates and how they are made</span></summary>
        {insightsOpen && <>
          {movie.warnings.length > 0 && <p className="meta cinema-source-note">{movie.warnings[0]}</p>}
          <MovieInsights movie={movie} />
        </>}
      </details>
      {/* Last, because it loads late and would push anything below it. */}
      <RelatedFilms movieId={movie.id} />
    </div>
  </main>
}
