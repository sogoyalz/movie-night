'use client'
import { useMemo, useState } from 'react'
import { Copy } from 'lucide-react'
import { qrCode } from '@/lib/qr'

const QUIET = 4 // Scanners need this much empty border.

/** The link and the same link as a code for phones in the room. Both are made on this device. */
export function InviteShare({ link }: { link: string }) {
  const [answer, setAnswer] = useState('')
  const code = useMemo(() => qrCode(link), [link])
  const side = code ? code.length + QUIET * 2 : 0
  return <div className="invite-share">
    {code && <figure className="invite-code">
      <svg viewBox={`0 0 ${side} ${side}`} role="img" aria-label="QR code for joining this room" shapeRendering="crispEdges">
        <path d={code.flatMap((row, y) => row.flatMap((dark, x) => dark ? [`M${x + QUIET} ${y + QUIET}h1v1h-1z`] : [])).join('')}/>
      </svg>
      <figcaption>Scan with a phone camera</figcaption>
    </figure>}
    <div className="invite-link">
      <label htmlFor="night-share">Invite link</label>
      <input id="night-share" className="search-input" value={link} readOnly/>
      <button className="cta-button secondary-button" onClick={async () => {
        try { await navigator.clipboard.writeText(link); setAnswer('Invite link copied.') } catch { setAnswer('Select the invite link and copy it manually.') }
      }}><Copy size={15} aria-hidden="true"/> Copy invite</button>
      <p role="status" className="meta">{answer}</p>
    </div>
  </div>
}
