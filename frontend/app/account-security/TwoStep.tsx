'use client'

import { type FormEvent, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { QrCode } from '@/components/shared/QrCode'
import { accountError, type AuthState, csrfHeaders } from '@/lib/account'
import { api } from '@/lib/api'

type Setup = { secret: string; link: string }

/** Turns sign-in codes from a phone app on and off. */
export function TwoStep({ auth }: { auth: AuthState }) {
  const client = useQueryClient()
  const on = auth.user.two_step
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [setup, setSetup] = useState<Setup | null>(null)
  const [recovery, setRecovery] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true); setError(''); setNotice('')
    const send = async <T,>(action: string, body: object) => (await api.post<T>(`/api/auth/two-step/${action}`, body, { headers: csrfHeaders(auth) })).data
    const mark = (two_step: boolean) => client.setQueryData<AuthState | null>(['account'], current => current && { ...current, user: { ...current.user, two_step } })
    try {
      if (on) {
        await send('off', { password, code })
        mark(false); setRecovery(''); setNotice('Two-step sign-in is off.')
      } else if (setup) {
        setRecovery((await send<{ recovery_code: string }>('confirm', { code })).recovery_code)
        mark(true); setSetup(null)
        await client.invalidateQueries({ queryKey: ['browsers'] })
      } else setSetup(await send<Setup>('start', { password }))
      setPassword(''); setCode('')
    } catch (cause) { setError(accountError(cause)) }
    finally { setBusy(false) }
  }

  return <section className="panel account-panel two-step" aria-labelledby="two-step-title">
    <h2 id="two-step-title">Two-step sign-in {on ? 'is on' : ''}</h2>
    <p>{on ? 'Signing in needs your password and a code from your authenticator app.' : 'Add a code from an authenticator app, so a stolen password is not enough to get in.'}</p>
    {recovery && <div role="status"><p>Save this recovery code. It replaces any earlier one and is the only way in if you lose your phone.</p><code className="secret-code">{recovery}</code>
      <p><button className="cta-button secondary-button" onClick={() => setRecovery('')}>I saved it, hide code</button></p></div>}
    {!recovery && <form className="account-form" onSubmit={submit}>
      {setup && <>
        <QrCode text={setup.link} label="QR code for your authenticator app" caption="Scan with your authenticator app" />
        <details><summary>Can’t scan it? Type this key instead</summary><code className="secret-code">{setup.secret.match(/.{1,4}/g)?.join(' ')}</code></details>
      </>}
      {!setup && <><label htmlFor="two-step-password">Your password</label>
        <input id="two-step-password" className="search-input" type="password" autoComplete="current-password" required minLength={12} maxLength={128} value={password} onChange={event => setPassword(event.target.value)} /></>}
      {(setup || on) && <><label htmlFor="two-step-code">6-digit code from the app</label>
        <input id="two-step-code" className="search-input" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" maxLength={6} value={code} onChange={event => setCode(event.target.value.replace(/\D/g, ''))} /></>}
      {setup && <small>Turning this on signs out your other browsers.</small>}
      <button className={on ? 'cta-button secondary-button' : 'cta-button'} disabled={busy}>{busy ? 'Please wait…' : on ? 'Turn off two-step sign-in' : setup ? 'Turn on' : 'Set up two-step sign-in'}</button>
    </form>}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
  </section>
}
