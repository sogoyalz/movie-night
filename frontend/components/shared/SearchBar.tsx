'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from 'react'
import { Search, User, X } from 'lucide-react'
import { MovieArtwork } from '@/components/shared/MovieArtwork'
import { movieApi } from '@/lib/api'
import { rememberSearch } from '@/lib/recent-searches'

const searchUrl = (term: string) => `/search?q=${encodeURIComponent(term)}`

export function SearchBar({ initialValue = '', onNavigate }: { initialValue?: string; onNavigate?: () => void }) {
  const router = useRouter()
  const shell = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [query, setQuery] = useState(initialValue)
  const [deferredQuery, setDeferredQuery] = useState(initialValue.trim())
  const [previousInitial, setPreviousInitial] = useState(initialValue)
  if (previousInitial !== initialValue) {
    setPreviousInitial(initialValue)
    setQuery(initialValue)
    setPreviewOpen(false)
  }
  useEffect(() => {
    const timer = setTimeout(() => setDeferredQuery(query.trim()), 180)
    return () => clearTimeout(timer)
  }, [query])
  useEffect(() => {
    const outside = (event: PointerEvent) => { if (!shell.current?.contains(event.target as Node)) setPreviewOpen(false) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [])

  const currentTerm = query.trim()
  const synchronized = currentTerm === deferredQuery
  const canPreview = previewOpen && currentTerm.length > 1
  const preview = useQuery({
    queryKey: ['instant-search', deferredQuery],
    queryFn: ({ signal }) => movieApi.instantSearch(deferredQuery, signal),
    enabled: canPreview && synchronized,
    staleTime: 5 * 60 * 1000,
  })
  const results = canPreview && synchronized ? preview.data : undefined

  function leave() {
    setPreviewOpen(false)
    onNavigate?.()
  }
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!currentTerm) return
    rememberSearch(currentTerm)
    router.push(searchUrl(currentTerm))
    leave()
  }
  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') return setPreviewOpen(false)
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const rows = [...shell.current!.querySelectorAll<HTMLElement>('.search-suggestions a')]
    if (!rows.length) return
    event.preventDefault()
    const next = rows.indexOf(document.activeElement as HTMLElement) + (event.key === 'ArrowDown' ? 1 : -1)
    if (next < 0) input.current?.focus()
    else rows[Math.min(next, rows.length - 1)].focus()
  }

  return (
    <div className="search-shell" ref={shell} onKeyDown={onKeyDown}>
      <form className="search-bar" onSubmit={onSubmit} role="search">
        <span className="search-field">
          <Search size={18} aria-hidden="true" />
          <input ref={input} aria-label="Search movies" className="search-input" autoComplete="off" enterKeyHint="search" maxLength={200}
            onChange={event => { setQuery(event.target.value); setPreviewOpen(true) }}
            onFocus={() => setPreviewOpen(true)}
            placeholder="Title, person, character, genre or decade" value={query} />
          {query && <button className="search-clear icon-button" type="button" aria-label="Clear search" onClick={() => { setQuery(''); setDeferredQuery(''); input.current?.focus() }}><X size={16} /></button>}
        </span>
        <button className="cta-button" type="submit">Search</button>
      </form>
      {canPreview && (!synchronized || preview.isLoading) && <div className="search-suggestions panel" role="status"><p className="subtle">Searching…</p></div>}
      {canPreview && synchronized && preview.isError && <div className="search-suggestions panel" role="alert"><p>Search is unavailable. Check your connection and try again.</p><button className="cta-button secondary-button" onClick={() => void preview.refetch()}>Retry search</button></div>}
      {results && results.items.length > 0 && <div className="search-suggestions panel">
        {results.corrected_query && <p className="search-correction">Showing results for <strong>{results.corrected_query}</strong></p>}
        {results.people.slice(0, 2).map(person => <Link className="person-row" key={person.name} href={`/people/${encodeURIComponent(person.name)}`} onClick={leave}>
          <span className="person-mark"><User size={16} aria-hidden="true" /></span><span><strong>{person.name}</strong><small>{person.roles.join(', ')}, {person.film_count} {person.film_count === 1 ? 'film' : 'films'}</small></span>
        </Link>)}
        {results.items.map(item => <Link className="suggestion-row" key={item.id} href={`/movies/${item.slug}`} onClick={() => { rememberSearch(item.title); leave() }}>
          <span className="suggestion-art"><MovieArtwork src={item.poster_url} title={item.title} genres={item.genres} year={Number(item.release_date.slice(0, 4))} /></span>
          <span className="suggestion-copy"><strong>{item.title}</strong><small>{[item.release_date.slice(0, 4), item.directors[0], item.genres[0]].filter(Boolean).join(', ')}</small></span>
        </Link>)}
        {results.total > results.items.length && <Link className="search-all" href={searchUrl(currentTerm)} onClick={() => { rememberSearch(currentTerm); leave() }}>See all {results.total} films</Link>}
      </div>}
      {results && !results.items.length && <div className="search-suggestions panel" role="status"><p className="subtle">No quick matches found.</p></div>}
    </div>
  )
}
