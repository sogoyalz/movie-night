'use client'

import { useState } from 'react'
import Link from 'next/link'
import { MovieArtwork } from '@/components/shared/MovieArtwork'
import { FilmLightStyle } from '@/components/shared/FilmLightStyle'
import type { SpotlightFilm } from '@/lib/film-tint'
import { largeStill } from '@/lib/formatters'
import { HomeWakeUp } from './HomeWakeUp'

export function CinemaHero({ spotlight }: { spotlight?: SpotlightFilm[] }) {
  // Only films already looked at stay loaded, so choosing one crossfades from the last.
  const [{ index, seen }, setSpotlight] = useState({ index: 0, seen: [0] })
  const choices = spotlight ?? []
  const current = Math.min(index, Math.max(0, choices.length - 1))
  const { film, light } = choices[current] ?? {}
  const show = (next: number) => setSpotlight(state => ({ index: next, seen: state.seen.includes(next) ? state.seen : [...state.seen, next] }))
  const length = film ? film.title.length > 26 ? 'long' : film.title.length > 12 ? 'medium' : 'short' : 'medium'
  return <section className="screen-hero" aria-labelledby="home-title">
    <FilmLightStyle light={light} />
    <h1 id="home-title" className="sr-only">Films to watch together</h1>
    <div className="screen-art">{choices.map(({ film: choice }, position) => seen.includes(position) && <div className="hero-layer" data-active={position === current || undefined} key={choice.id}><MovieArtwork src={largeStill(choice.backdrop_url) || choice.poster_url} title={choice.title} genres={choice.genres} year={Number(choice.release_date.slice(0, 4))} backdrop priority={position === 0} /></div>)}</div>
    {film ? <>
      <div className="screen-lead" key={film.id}>
        <h2 className="screen-title" data-length={length}><Link href={`/movies/${film.slug}`}>{film.title}</Link></h2>
        <div className="screen-say">
          <p>{[film.release_date.slice(0, 4), film.directors[0], film.genres[0]].filter(Boolean).join(', ')}</p>
          {film.overview && <p className="screen-overview">{film.overview}</p>}
          <div className="hero-actions"><Link className="cta-button" href={`/movies/${film.slug}`}>See the film</Link><Link className="cta-button quiet-button" href="/movie-night">Start a movie night</Link></div>
        </div>
      </div>
      {choices.length > 1 && <div className="screen-picker" role="group" aria-label="Featured films">{choices.map(({ film: choice }, position) => <button key={choice.id} aria-pressed={position === current} onClick={() => show(position)}><MovieArtwork src={choice.backdrop_url || choice.poster_url} title={choice.title} genres={choice.genres} year={Number(choice.release_date.slice(0, 4))} backdrop sizes="240px" /><span>{choice.title}</span></button>)}</div>}
    </> : <div className="screen-lead"><div><h2 className="screen-title" data-length="medium">Find a film everyone wants to watch</h2>{!spotlight && <HomeWakeUp />}</div></div>}
  </section>
}
