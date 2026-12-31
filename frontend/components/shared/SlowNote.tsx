'use client'

import { useEffect, useState } from 'react'

const PATIENCE_MS = 6_000

/** Explains a long wait: after a quiet spell the film library needs about a minute to start. */
export function SlowNote() {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), PATIENCE_MS)
    return () => clearTimeout(timer)
  }, [])
  return slow ? <p className="subtle">The film library is waking up. This can take about a minute, and the page will fill in on its own.</p> : null
}
