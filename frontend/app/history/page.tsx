import type { Metadata } from 'next'
import { UNLISTED } from '@/lib/site'
import { HistoryView } from './history-view'

export const metadata: Metadata = { title: 'History', description: 'Films you opened and searches you made in this browser.', robots: UNLISTED }

export default function HistoryPage() {
  return <HistoryView />
}
