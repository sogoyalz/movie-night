'use client'
import Link from 'next/link'
import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { MovieArtwork } from '@/components/shared/MovieArtwork'
import { WatchlistButton } from '@/components/movies/WatchlistButton'
import type { Film, Result, Room } from '@/lib/movie-night'
import { FairnessView } from './FairnessView'

/** The lights go down and the curtain opens on the winner. The open stage is the resting state. */
export function RevealStage({ movie, result, members }: { movie: Film; result: Result; members: Room['members'] }) {
  const [showing, setShowing] = useState(0)
  return <section className="reveal-stage" aria-labelledby="winner-title">
    <div className="stage-house" key={showing}>
      <div className="stage-screen"><Link href={`/movies/${movie.slug}`} tabIndex={-1} aria-hidden="true"><MovieArtwork src={movie.poster_url} title={movie.title} genres={movie.genres} year={movie.year}/></Link></div>
      <div className="stage-curtain stage-left" aria-hidden="true"/><div className="stage-curtain stage-right" aria-hidden="true"/><div className="stage-valance" aria-hidden="true"/>
    </div>
    <div className="stage-notes">
      <h2>Tonight’s pick</h2>
      <h3 id="winner-title"><Link href={`/movies/${movie.slug}`}>{movie.title}</Link></h3>
      <p className="stage-facts"><span>{movie.year}</span>{movie.runtime && <span>{movie.runtime} minutes</span>}<span>{movie.genres.slice(0, 3).join(', ')}</span></p>
      <p className="meta">{result.reason}</p>
      <FairnessView result={result} members={members}/>
      <div className="stage-actions"><WatchlistButton movieId={movie.id}/><button className="stage-replay" onClick={() => setShowing(showing + 1)}><RotateCcw size={15} aria-hidden="true"/>Play the reveal again</button></div>
      <p className="meta">Saving adds it to your watchlist only.</p>
    </div>
  </section>
}
