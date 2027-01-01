'use client'

import { useQuery } from '@tanstack/react-query'
import { type KeyboardEvent, useEffect, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { MovieArtwork } from '@/components/shared/MovieArtwork'
import { movieApi, type MovieSummary } from '@/lib/api'

/** Finds a film by name and hands it over. */
export function FilmPicker({ busy, onPick }: { busy: boolean; onPick: (film: MovieSummary) => void }) {
  const shell = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [term, setTerm] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setTerm(text.trim()), 180)
    return () => clearTimeout(timer)
  }, [text])
  const ready = text.trim().length > 1 && term === text.trim()
  const found = useQuery({ queryKey: ['instant-search', term], queryFn: ({ signal }) => movieApi.instantSearch(term, signal), enabled: ready, staleTime: 5 * 60 * 1000 })

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') { setText(''); input.current?.focus() }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const rows = [...shell.current!.querySelectorAll<HTMLElement>('.suggestion-row')]
    if (!rows.length) return
    event.preventDefault()
    const next = rows.indexOf(document.activeElement as HTMLElement) + (event.key === 'ArrowDown' ? 1 : -1)
    if (next < 0) input.current?.focus()
    else rows[Math.min(next, rows.length - 1)].focus()
  }

  return <div className="search-shell guess-picker" ref={shell} onKeyDown={onKeyDown}>
    <label htmlFor="guess-film">Which film is it?</label>
    <span className="search-field"><Search size={18} aria-hidden="true" />
      <input id="guess-film" ref={input} className="search-input" autoComplete="off" maxLength={200} placeholder="Type a title, then pick it" value={text} onChange={event => setText(event.target.value)} /></span>
    {ready && found.isError && <div className="search-suggestions panel" role="alert"><p>Search is unavailable. Check your connection.</p><button className="cta-button secondary-button" onClick={() => void found.refetch()}>Try again</button></div>}
    {ready && found.data && <div className="search-suggestions panel">
      {found.data.items.map(film => <button type="button" className="suggestion-row" key={film.id} disabled={busy} onClick={() => { setText(''); input.current?.focus(); onPick(film) }}>
        <span className="suggestion-art"><MovieArtwork src={film.poster_url} title={film.title} genres={film.genres} year={Number(film.release_date.slice(0, 4))} /></span>
        <span className="suggestion-copy"><strong>{film.title}</strong><small>{film.release_date.slice(0, 4)}</small></span>
      </button>)}
      {!found.data.items.length && <p className="subtle" role="status">No film by that name here.</p>}
    </div>}
  </div>
}
