'use client'

import { useState, ViewTransition } from 'react'
import Link from 'next/link'
import { formatRuntime } from '@/lib/formatters'
import type { CardFilm } from '@/lib/viewing-history'
import { MovieArtwork } from './MovieArtwork'

export function MovieCard({ movie, wide = false, note }: { movie: CardFilm; wide?: boolean; note?: string }) {
  // Named only once chosen: the same film can appear twice on a page, but a transition name cannot.
  const [chosen, setChosen] = useState(false)
  const rating = movie.rotten_tomatoes ? `${movie.rotten_tomatoes} RT` : movie.imdb_rating ? `IMDb ${movie.imdb_rating}` : movie.status === 'released' ? formatRuntime(movie.runtime) : 'Coming soon'
  const artwork = <div className="film-card-image"><MovieArtwork src={wide ? movie.backdrop_url || movie.poster_url : movie.poster_url} title={movie.title} genres={movie.genres} year={Number(movie.release_date.slice(0, 4))} /></div>
  return <Link className="movie-card film-card" href={`/movies/${movie.slug}`} onClick={() => setChosen(true)}>
    {chosen && !wide ? <ViewTransition name={`film-${movie.id}`} share="film-morph" default="none">{artwork}</ViewTransition> : artwork}
    <div className="movie-card-body">
      <h3>{movie.title}</h3>
      <div className="film-card-meta"><span>{movie.release_date.slice(0, 4)}</span>{rating && <span>{rating}</span>}</div>
      <p className="meta">{note || movie.genres.slice(0, 2).join(', ')}</p>
    </div>
  </Link>
}
