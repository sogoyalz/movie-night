import type { Metadata } from 'next'
import { Suspense } from 'react'
import { ReelView } from './reel-view'

export const metadata: Metadata = { title: 'The Reel', description: 'Films one at a time, each with a fact worth knowing.' }

export default function ReelPage() {
  return <Suspense fallback={null}><ReelView /></Suspense>
}
