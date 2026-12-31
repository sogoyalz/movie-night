'use client'
import Link from 'next/link'
import { useState } from 'react'
import { api } from '@/lib/api'
import { accountError } from '@/lib/account'
import type { Guest } from '@/lib/movie-night'

/** A name is enough to take part in one room. */
export function GuestJoin({ invite, signIn, onJoined }: { invite: string; signIn: string; onJoined: (guest: Guest) => void }) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <section className="panel guest-join">
    <h2>You’re invited</h2>
    <p>Pick a name and you’re in. No account needed.</p>
    <form className="account-form" onSubmit={async event => {
      event.preventDefault()
      if (busy) return
      setBusy(true); setError('')
      try { onJoined((await api.post<{ guest: Guest }>('/api/movie-nights/guest', { token: invite, name })).data.guest) }
      catch (cause) { setError(accountError(cause)); setBusy(false) }
    }}>
      <label htmlFor="guest-name">Your name</label>
      <input id="guest-name" className="search-input" value={name} onChange={event => setName(event.target.value)} required maxLength={24} autoComplete="nickname" aria-describedby="guest-privacy"/>
      {error && <p role="alert">{error}</p>}
      <button className="cta-button" disabled={busy}>{busy ? 'Joining…' : 'Join as a guest'}</button>
    </form>
    <p id="guest-privacy" className="meta">Only this room sees your name. Guest access ends a day after the room closes, and your choices are then deleted.</p>
    <p className="guest-account">Want to save films too? <Link href={signIn}>Sign in to join</Link></p>
  </section>
}
