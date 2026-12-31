'use client'

import { useQuery } from '@tanstack/react-query'
import { MovieCard } from '@/components/shared/MovieCard'
import { movieApi } from '@/lib/api'

/** Optional context: a failure here never interrupts the film page. */
export function RelatedFilms({ movieId }: { movieId: number }) {
  const related = useQuery({ queryKey: ['related-films', movieId], queryFn: () => movieApi.getRelated(movieId), staleTime: 5 * 60 * 1000 })
  if (!related.data?.length) return null
  return <section aria-labelledby="related-title">
    <h2 className="film-heading" id="related-title">Watch next</h2>
    <div className="film-rail" tabIndex={0} role="group" aria-label="Related films">{related.data.map(movie => <MovieCard key={movie.id} movie={movie} note={movie.reason} />)}</div>
  </section>
}
