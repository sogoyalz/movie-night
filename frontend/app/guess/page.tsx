import type { Metadata } from 'next'
import { GuessGame } from '@/components/guess/GuessGame'

export const metadata: Metadata = { title: 'Guess the film', description: 'One film a day, seen from far too close. Each wrong guess moves the camera back.', alternates: { canonical: '/guess' } }

export default function GuessPage() {
  return <GuessGame />
}
