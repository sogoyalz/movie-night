'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { accountError, csrfHeaders, type AuthState } from '@/lib/account'

type Browser = { id: string; device: string | null; signed_in_at: string | null; current: boolean }
// The server records times in UTC without saying so.
const day = (value: string) => new Date(`${value}Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })

export function SignedInBrowsers({ auth }: { auth: AuthState }) {
  const [ending, setEnding] = useState('')
  const [error, setError] = useState('')
  const browsers = useQuery({ queryKey: ['browsers', auth.user.id], queryFn: async () => (await api.get<Browser[]>('/api/auth/sessions')).data })
  async function end(id: string) {
    setEnding(id); setError('')
    try { await api.delete(`/api/auth/sessions/${id}`, { headers: csrfHeaders(auth) }) }
    catch (cause) { setError(accountError(cause)) }
    finally { await browsers.refetch(); setEnding('') }
  }
  return <section className="panel account-panel" aria-labelledby="browsers-title">
    <h2 id="browsers-title">Where you’re signed in</h2>
    <p className="subtle">If you don’t recognise one, sign it out and change your password.</p>
    {browsers.isPending && <p role="status">Checking…</p>}
    {browsers.isError && <p role="alert">This list didn’t load. <button className="text-action" onClick={() => void browsers.refetch()}>Try again</button></p>}
    <ul className="browser-list">{browsers.data?.map(browser => {
      const name = browser.device ?? 'Unknown browser'
      return <li key={browser.id}><span><strong>{name}</strong><small>{browser.current ? 'This browser' : browser.signed_in_at ? `Signed in ${day(browser.signed_in_at)}` : 'Signed in before dates were kept'}</small></span>
        {!browser.current && <button className="cta-button secondary-button" disabled={Boolean(ending)} aria-label={`Sign out ${name}`} onClick={() => void end(browser.id)}>{ending === browser.id ? 'Signing out…' : 'Sign out'}</button>}</li>
    })}</ul>
    {error && <p role="alert">{error}</p>}
  </section>
}
