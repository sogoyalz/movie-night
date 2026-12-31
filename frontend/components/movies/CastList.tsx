'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { Portrait } from '@/components/people/Portrait'
import { Reveal } from '@/components/shared/Reveal'
import type { MovieDetail } from '@/lib/api'

const FIRST = 12

export function CastList({ movie }: { movie: MovieDetail }) {
  const [all, setAll] = useState(false)
  // Photos are a bonus: names and characters never wait for them.
  const photos = useQuery({
    queryKey: ['cast-photos', movie.slug], staleTime: Infinity, retry: false,
    queryFn: async (): Promise<Record<string, string>> => { const response = await fetch(`/cast-photos/${encodeURIComponent(movie.slug)}`); return response.ok ? response.json() : {} },
  }).data ?? {}
  const characters = new Map(movie.facts.cast_roles.map(role => [role.name, role.character]))
  const cast = (movie.facts.cast_roles.length > movie.cast.length ? movie.facts.cast_roles.map(role => role.name) : movie.cast).filter((name, index, names) => names.indexOf(name) === index)
  if (!cast.length) return null
  return <Reveal><section aria-labelledby="cast-title">
    <h2 className="film-heading" id="cast-title">Cast</h2>
    <ul className="cast-grid">{(all ? cast : cast.slice(0, FIRST)).map(name => <li key={name}><Link href={`/people/${encodeURIComponent(name)}`}>
      <Portrait name={name} src={photos[name]} />
      <strong>{name}</strong>{characters.get(name) && <small>{characters.get(name)}</small>}
    </Link></li>)}</ul>
    {cast.length > FIRST && !all && <button className="cta-button secondary-button cast-more" onClick={() => setAll(true)}>Show all {cast.length} cast members</button>}
    {Object.keys(photos).length > 0 && <p className="film-credit">Photos from Wikimedia Commons. Each person’s page links to the photo’s credit and licence.</p>}
  </section></Reveal>
}
