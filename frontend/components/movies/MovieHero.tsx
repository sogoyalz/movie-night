import { ViewTransition } from 'react'
import Link from 'next/link'
import { WatchlistButton } from './WatchlistButton'
import { MovieArtwork } from '@/components/shared/MovieArtwork'
import type { MovieDetail } from '@/lib/api'
import { formatReleaseDate, formatRuntime, largeStill } from '@/lib/formatters'

function Scores({ movie }: { movie: MovieDetail }) {
  const scores = [
    { source: 'Rotten Tomatoes', value: movie.rotten_tomatoes, outOf: '' },
    { source: 'Metacritic', value: movie.metascore, outOf: '/100' },
    { source: 'IMDb', value: movie.imdb_rating, outOf: '/10' },
  ].filter(score => score.value)
  if (!scores.length) return null
  return <dl className="film-scores">{scores.map(score => <div key={score.source}><dt>{score.source}</dt><dd>{score.value}<small>{score.outOf}</small></dd></div>)}</dl>
}

export function MovieHero({ movie }: { movie: MovieDetail }) {
  const year = Number(movie.release_date.slice(0, 4))
  const upcoming = movie.status !== 'released'
  const facts = [upcoming ? `Coming ${formatReleaseDate(movie.release_date)}` : formatReleaseDate(movie.release_date), formatRuntime(movie.runtime), movie.rated].filter(Boolean)
  return (
    <section className="film-hero" aria-labelledby="movie-title">
      <div className="film-hero-art"><MovieArtwork src={largeStill(movie.backdrop_url) || movie.poster_url} title={movie.title} genres={movie.genres} year={year} backdrop priority /></div>
      <div className="film-hero-inner">
        <ViewTransition name={`film-${movie.id}`} share="film-morph" default="none">
          <div className="film-hero-poster"><MovieArtwork src={movie.poster_url} title={movie.title} genres={movie.genres} year={year} priority /></div>
        </ViewTransition>
        <div className="film-hero-copy">
          <h1 id="movie-title" data-length={movie.title.length > 26 ? 'long' : movie.title.length > 12 ? 'medium' : 'short'}>{movie.title}</h1>
          <div className="film-hero-columns"><div>
          <p className="film-hero-facts">{facts.map(fact => <span key={fact}>{fact}</span>)}</p>
          {movie.directors.length > 0 && <p className="film-hero-director">Directed by {movie.directors.map((person, index) => <span key={person}>{index > 0 && (index === movie.directors.length - 1 ? ' and ' : ', ')}<Link href={`/people/${encodeURIComponent(person)}`}>{person}</Link></span>)}</p>}
          <Scores movie={movie} />
          <div className="cinema-genre-links">{movie.genres.map(genre => <Link href={`/genres/${encodeURIComponent(genre)}`} key={genre}>{genre}</Link>)}</div>
          </div><div>
          <p className="cinema-synopsis">{movie.overview || movie.facts.summary?.split('\n')[0] || 'A synopsis is not available for this film yet.'}</p>
          <div className="cinema-detail-actions"><WatchlistButton movieId={movie.id} /><Link className="cta-button quiet-button" href="/movie-night">Plan a movie night</Link></div>
          {movie.franchise && <Link className="cinema-collection-link" href={`/franchises/${encodeURIComponent(movie.franchise)}`}>Part of {movie.franchise}</Link>}
          </div></div>
        </div>
      </div>
    </section>
  )
}
