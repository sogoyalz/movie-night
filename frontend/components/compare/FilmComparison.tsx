import type { ReactNode } from 'react'
import Link from 'next/link'
import { MovieArtwork } from '@/components/shared/MovieArtwork'
import type { MovieDetail } from '@/lib/api'
import { formatCurrency, formatReleaseDate, formatRuntime } from '@/lib/formatters'

interface Row { label: string; show: (film: MovieDetail) => ReactNode; score?: (film: MovieDetail) => number }

const percent = (value: string | null) => parseInt(value ?? '', 10) || 0
const ROWS: Row[] = [
  { label: 'Rotten Tomatoes', show: film => film.rotten_tomatoes, score: film => percent(film.rotten_tomatoes) },
  { label: 'Metacritic', show: film => film.metascore && `${film.metascore.split('/')[0]}/100`, score: film => percent(film.metascore) },
  { label: 'IMDb', show: film => film.imdb_rating, score: film => Number(film.imdb_rating) || 0 },
  { label: 'Box office', show: film => film.facts.box_office_usd ? formatCurrency(film.facts.box_office_usd) : film.box_office, score: film => film.facts.box_office_usd ?? 0 },
  { label: 'Budget', show: film => film.facts.budget_usd && formatCurrency(film.facts.budget_usd) },
  { label: 'Released', show: film => formatReleaseDate(film.release_date) },
  { label: 'Running time', show: film => formatRuntime(film.runtime) },
  { label: 'Genres', show: film => film.genres.join(', ') },
  { label: 'Director', show: film => film.directors.join(', ') },
  { label: 'Cast', show: film => film.cast.slice(0, 4).join(', ') },
  { label: 'Series', show: film => film.franchise },
  { label: 'Awards', show: film => film.facts.awards.slice(0, 3).join(', ') || film.awards },
]

/** The films side by side. A fact nobody has is left out; the best score in a row is marked. */
export function FilmComparison({ films }: { films: MovieDetail[] }) {
  return <div className="film-compare-scroll" tabIndex={0} role="region" aria-label="Film comparison">
    <table className="film-compare">
      <thead><tr><td />{films.map(film => <th scope="col" key={film.id}><Link href={`/movies/${film.slug}`}>
        <span className="film-compare-poster"><MovieArtwork src={film.poster_url} title={film.title} genres={film.genres} year={Number(film.release_date.slice(0, 4))} /></span>
        <span>{film.title}</span></Link></th>)}</tr></thead>
      <tbody>{ROWS.filter(row => films.some(row.show)).map(row => {
        const scores = row.score ? films.map(row.score) : []
        const best = scores.filter(Boolean).length > 1 && new Set(scores).size > 1 ? Math.max(...scores) : null
        return <tr key={row.label}><th scope="row">{row.label}</th>{films.map((film, index) => <td key={film.id}>
          {best !== null && scores[index] === best ? <strong className="film-compare-best">{row.show(film)}<span className="sr-only"> (highest)</span></strong> : row.show(film) || <span className="subtle">Not known</span>}
        </td>)}</tr>
      })}</tbody>
    </table>
  </div>
}
