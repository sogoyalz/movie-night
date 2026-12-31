'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Reveal } from '@/components/shared/Reveal'
import type { MovieDetail } from '@/lib/api'

const FIRST = 8
const initials = (name: string) => name.split(/\s+/).filter(Boolean).map(part => Array.from(part)[0]).filter((_, index, all) => index === 0 || index === all.length - 1).join('').toUpperCase()

export function CastList({ movie }: { movie: MovieDetail }) {
  const [all, setAll] = useState(false)
  const characters = new Map(movie.facts.cast_roles.map(role => [role.name, role.character]))
  const cast = (movie.facts.cast_roles.length > movie.cast.length ? movie.facts.cast_roles.map(role => role.name) : movie.cast).filter((name, index, names) => names.indexOf(name) === index)
  if (!cast.length) return null
  return <Reveal><section aria-labelledby="cast-title">
    <h2 className="film-heading" id="cast-title">Cast</h2>
    <ul className="cast-list">{(all ? cast : cast.slice(0, FIRST)).map(name => <li key={name}><Link href={`/people/${encodeURIComponent(name)}`}>
      <span className="cast-initials" aria-hidden="true">{initials(name)}</span>
      <span><strong>{name}</strong>{characters.get(name) && <small>{characters.get(name)}</small>}</span>
    </Link></li>)}</ul>
    {cast.length > FIRST && !all && <button className="cta-button secondary-button cast-more" onClick={() => setAll(true)}>Show all {cast.length} cast members</button>}
  </section></Reveal>
}
