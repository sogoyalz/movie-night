import { useSyncExternalStore } from 'react'
import type { DailyGuess } from '@/lib/api'

const KEY = 'movie-night-daily-film'
const CHANGED = 'movie-night-daily-film-changed'

/** Null marks a try that was skipped. */
export type Try = DailyGuess | null
export type DailyRecord = { day: string; tries: Try[]; streak: number; lastWon: string }

const NONE: DailyRecord = { day: '', tries: [], streak: 0, lastWon: '' }
let lastRaw: string | null = null
let last = NONE

const isTry = (item: unknown): item is Try => {
  const guess = item as DailyGuess | null
  return guess === null || (typeof guess === 'object' && typeof guess.title === 'string' && typeof guess.correct === 'boolean' && typeof guess.released === 'number' && Array.isArray(guess.genres) && Array.isArray(guess.people))
}

/** Kept only in this browser. Damaged or blocked storage reads as a fresh start. */
function read(): DailyRecord {
  try {
    const raw = localStorage.getItem(KEY)
    // The same record must be handed back until it changes, or React would render forever.
    if (raw !== lastRaw) {
      lastRaw = raw
      last = NONE
      const stored = JSON.parse(raw || 'null') as DailyRecord | null
      if (stored && typeof stored.day === 'string' && typeof stored.lastWon === 'string' && Number.isInteger(stored.streak) && Array.isArray(stored.tries) && stored.tries.every(isTry)) last = stored
    }
  } catch { /* Keep what this visit already has. */ }
  return last
}

const dayBefore = (day: string) => new Date(Date.parse(day) - 86_400_000).toISOString().slice(0, 10)
export const triesFor = (record: DailyRecord, day: string) => record.day === day ? record.tries : []
/** A missed day ends the streak. Today's film still being open does not. */
export const streakOn = (record: DailyRecord, day: string) => record.lastWon === day || record.lastWon === dayBefore(day) ? record.streak : 0

export function saveTry(day: string, guess: Try) {
  const before = read()
  const won = guess?.correct ?? false
  last = { day, tries: [...triesFor(before, day), guess], streak: won ? streakOn(before, day) + 1 : before.streak, lastWon: won ? day : before.lastWon }
  const raw = JSON.stringify(last)
  // Without storage the game still works until the page closes.
  try { localStorage.setItem(KEY, raw); lastRaw = raw } catch { /* Kept in memory. */ }
  window.dispatchEvent(new Event(CHANGED))
}

function subscribe(changed: () => void) {
  const elsewhere = (event: StorageEvent) => { if (event.key === KEY || event.key === null) changed() }
  window.addEventListener(CHANGED, changed)
  window.addEventListener('storage', elsewhere)
  return () => { window.removeEventListener(CHANGED, changed); window.removeEventListener('storage', elsewhere) }
}

/** Null until the browser's own record can be read. */
export const useDailyRecord = () => useSyncExternalStore<DailyRecord | null>(subscribe, read, () => null)

/** What people paste to friends: how it went, and never which film it was. */
export function shareText(number: number, tries: Try[], limit: number, link: string) {
  const won = tries.at(-1)?.correct
  return `Movie Night, film ${number}: ${won ? `${tries.length} of ${limit}` : 'it got away'}\n${tries.map(guess => guess?.correct ? '🟨' : guess ? '🟪' : '⬛').join('')}\n${link}`
}

const listed = (names: string[]) => new Intl.ListFormat('en-GB').format(names)

/** What a wrong guess taught you. */
export function hintFrom(guess: DailyGuess) {
  const year = guess.year === 'same' ? `Right year, ${guess.released}.` : `It came out ${guess.year} than ${guess.released}.`
  const genres = guess.genres.length ? ` Shared genres: ${listed(guess.genres.map(genre => genre.toLowerCase()))}.` : ' No genres in common.'
  return `${year}${genres}${guess.people.length ? ` ${listed(guess.people)} worked on both.` : ''}`
}
