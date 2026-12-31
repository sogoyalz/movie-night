import type { Metadata } from 'next'
import { UNLISTED } from '@/lib/site'
import { Suspense } from 'react'
import { SearchResults } from './search-results'

export const metadata: Metadata = { title: 'Search', description: 'Search films by title, person, character, genre, studio or decade.', robots: UNLISTED }

export default function SearchPage() {
  return <Suspense fallback={<main className="page-shell"><p className="subtle">Loading search...</p></main>}><SearchResults /></Suspense>
}
