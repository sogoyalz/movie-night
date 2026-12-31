import type { Metadata } from 'next'
import { HistoryView } from './history-view'

export const metadata: Metadata = { title: 'History', description: 'Films you opened and searches you made in this browser.' }

export default function HistoryPage() {
  return <HistoryView />
}
