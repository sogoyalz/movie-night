'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

const GIVE_UP_MS = 120_000
const PAUSE_MS = 3_000

/** Shown when the page was sent without films. Waits for the API, then reloads the page's data. */
export function HomeWakeUp() {
  const router = useRouter()
  const [attempt, setAttempt] = useState(0)
  const [gaveUp, setGaveUp] = useState(false)

  useEffect(() => {
    const stop = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    const giveUpAt = Date.now() + GIVE_UP_MS
    const check = async () => {
      try {
        const response = await fetch('/api/movies/home', { signal: stop.signal })
        // Once the refreshed page has films, this component is gone and the checks end.
        if (response.ok) router.refresh()
      } catch { /* Still asleep, offline, or leaving the page. */ }
      if (stop.signal.aborted) return
      if (Date.now() >= giveUpAt) setGaveUp(true)
      else timer = setTimeout(check, PAUSE_MS)
    }
    void check()
    return () => { stop.abort(); clearTimeout(timer) }
  }, [attempt, router])

  return <div className="home-wake-up">
    <p role="status">{gaveUp
      ? <><strong>The film library isn’t answering.</strong><span>Try again in a few minutes.</span></>
      : <><strong>Waking up the film library…</strong><span>This can take about a minute. Films will appear on their own.</span></>}</p>
    {gaveUp && <button className="cta-button secondary-button" onClick={() => { setGaveUp(false); setAttempt(value => value + 1) }}>Try again</button>}
  </div>
}
