'use client'

import { useState } from 'react'

const initials = (name: string) => name.split(/\s+/).filter(Boolean).map(part => Array.from(part)[0]).filter((_, index, all) => index === 0 || index === all.length - 1).join('').toUpperCase()

/** A photo, or the person's initials when there is none. The name is always written beside it. */
export function Portrait({ name, src }: { name: string; src?: string | null }) {
  const [failed, setFailed] = useState(false)
  return <span className="portrait" aria-hidden="true">
    {/* Wikimedia serves these at the right size already. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {src && !failed ? <img src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} /> : <span>{initials(name)}</span>}
  </span>
}
