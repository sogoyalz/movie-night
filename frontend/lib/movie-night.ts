'use client'
import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { api } from './api'
import type { AuthState } from './account'

export type Limits = { avoid:string[]; max_runtime:number|null; year_from:number|null; year_to:number|null; languages:string[] }
export type Mood = { genres:string[]; limits:Limits; unsupported:string[]; understood:boolean; source:'ai'|'rules' }
export type Fit = { score:number|null; matches:string[]; misses:string[] }
export type Film = { id:number; slug:string; title:string; poster_url:string|null; year:number; genres:string[]; runtime:number|null; my_fit:Fit }
export type Result = { movie_id:number; yes:number; vetoes:number; eligible:boolean; top_match:boolean; reason:string; fairest:boolean; fits:{account_id:number;score:number|null}[]; fairness:{level:'even'|'tilted'|'open';lowest:number|null;gave_most:number|null} }
export type Preferences = { genres:string[]; favorites:number[]; limits:Limits }
export type Room = { revision:string; id:string; title:string; state:string; round_id:number; is_host:boolean; host_ai:boolean; expired:boolean; expires_at:string; winner_id:number|null; members:{account_id:number;username:string;is_guest:boolean;is_host:boolean;complete:boolean}[]; preferences:Preferences; favorite_movies:{id:number;title:string}[]; movies:Film[]; my_votes:Record<string,string>; results:Result[] }

export type Guest = AuthState & { room_id:string }
export type News = { roomId:string; text:string; joined:number[] }

export const GUEST_KEY = ['room-guest']

/** The one room this browser joined by name, if any. */
export function useGuest() {
  return useQuery({ queryKey: GUEST_KEY, queryFn: async () => (await api.get<{ guest: Guest | null }>('/api/movie-nights/guest')).data.guest, retry: 1 })
}

/** No longer signed in, removed, or gone: asking again will not help. */
export function lostAccess(error: unknown) {
  return isAxiosError(error) && [401, 403, 404, 410].includes(error.response?.status ?? 0)
}

const roomKey = (accountId: number | undefined, roomId: string) => ['movie-night', accountId, roomId]

export function useRoom(accountId: number | undefined, roomId: string) {
  return useQuery({
    queryKey: roomKey(accountId, roomId), enabled: !!accountId && !!roomId,
    queryFn: async () => (await api.get<Room>(`/api/movie-nights/${roomId}`)).data,
    retry: (failures, error) => !lostAccess(error) && failures < 2, refetchOnWindowFocus: true,
  })
}

function describe(before: Room, after: Room, me: number): News | null {
  const joined = after.members.filter(member => member.account_id !== me && !before.members.some(old => old.account_id === member.account_id))
  const left = before.members.filter(member => !after.members.some(now => now.account_id === member.account_id))
  const finished = after.members.filter(member => member.account_id !== me && member.complete && before.members.some(old => old.account_id === member.account_id && !old.complete))
  const names = (people: Room['members']) => people.map(person => person.username).join(', ')
  const stages: Record<string, string> = { lobby: 'The host reopened the lobby. Everyone votes again.', voting: 'Voting has started.', revealed: 'The results are in.' }
  const parts = [
    joined.length && `${names(joined)} joined.`, left.length && `${names(left)} left the room.`,
    after.state !== before.state ? stages[after.state] : finished.length && `${names(finished)} finished voting.`,
  ].filter(Boolean)
  return parts.length ? { roomId: after.id, text: parts.join(' '), joined: joined.map(person => person.account_id) } : null
}

const PACE = 3000

/**
 * Keeps an open room current. The server holds each request until something
 * changes, so friends see a join, a ballot or the reveal at the same moment.
 */
export function useLiveRoom(accountId: number | undefined, roomId: string, active: boolean) {
  const client = useQueryClient()
  const [connected, setConnected] = useState(true)
  const [news, setNews] = useState<News | null>(null)
  useEffect(() => {
    if (!accountId || !roomId || !active) return
    const stop = new AbortController()
    const queryKey = roomKey(accountId, roomId)
    const cached = () => client.getQueryData<Room>(queryKey)
    const pause = (ms: number) => new Promise<void>(resolve => {
      const timer = setTimeout(resolve, ms)
      stop.signal.addEventListener('abort', () => { clearTimeout(timer); resolve() }, { once: true })
    })
    const shown = () => new Promise<void>(resolve => {
      const check = () => { if (document.visibilityState === 'visible' || stop.signal.aborted) { document.removeEventListener('visibilitychange', check); resolve() } }
      document.addEventListener('visibilitychange', check, { signal: stop.signal })
      stop.signal.addEventListener('abort', check, { once: true })
      check()
    })
    async function listen() {
      let failures = 0
      while (!stop.signal.aborted) {
        await shown()
        const before = cached()
        if (!before || stop.signal.aborted) return
        const started = Date.now()
        try {
          const { data } = await api.get<{ revision: string }>(`/api/movie-nights/${roomId}/version`, { params: { after: before.revision }, signal: stop.signal, timeout: 28000 })
          failures = 0; setConnected(true)
          if (data.revision !== cached()?.revision) await client.invalidateQueries({ queryKey, exact: true })
          if (stop.signal.aborted) return
          const after = cached()
          const change = after && after !== before ? describe(before, after, accountId!) : null
          if (change) setNews(change)
          // A busy server answers at once instead of holding; never turn that into a tight loop.
          if (after?.revision === before.revision && Date.now() - started < PACE) await pause(PACE)
        } catch (error) {
          if (stop.signal.aborted) return
          if (lostAccess(error)) { await client.invalidateQueries({ queryKey, exact: true }); return }
          failures++
          if (failures > 1) setConnected(false)
          await pause(Math.min(30000, 1000 * 2 ** failures))
        }
      }
    }
    void listen()
    return () => stop.abort()
  }, [accountId, roomId, active, client])
  return { connected, news: news?.roomId === roomId ? news : null }
}
