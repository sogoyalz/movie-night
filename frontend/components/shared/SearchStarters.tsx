'use client'

import { useState } from 'react'
import Link from 'next/link'
import { forgetSearches, recentSearches } from '@/lib/recent-searches'

const ideas = ['90s crime', 'scary space', 'funny animated', 'war drama', 'heist']

/** Shown when the search dialog opens: past searches and examples of what works. */
export function SearchStarters({ onNavigate }: { onNavigate: () => void }) {
  const [recent, setRecent] = useState(recentSearches)
  const chip = (term: string) => <Link key={term} href={`/search?q=${encodeURIComponent(term)}`} onClick={onNavigate}>{term}</Link>
  return <div className="search-starters">
    {recent.length > 0 && <div><p>Recent <button onClick={() => { forgetSearches(); setRecent([]) }}>Clear</button></p><div>{recent.map(chip)}</div></div>}
    <div><p>Mix a mood, genre or decade</p><div>{ideas.map(chip)}</div></div>
  </div>
}
