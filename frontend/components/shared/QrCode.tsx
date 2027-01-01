import { useMemo } from 'react'
import { qrCode } from '@/lib/qr'

const QUIET = 4 // Scanners need this much empty border.

/** Drawn on this device, so the text never leaves it. Nothing shows if the text is too long. */
export function QrCode({ text, label, caption }: { text: string; label: string; caption: string }) {
  const code = useMemo(() => qrCode(text), [text])
  if (!code) return null
  const side = code.length + QUIET * 2
  return <figure className="invite-code">
    <svg viewBox={`0 0 ${side} ${side}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <path d={code.flatMap((row, y) => row.flatMap((dark, x) => dark ? [`M${x + QUIET} ${y + QUIET}h1v1h-1z`] : [])).join('')}/>
    </svg>
    <figcaption>{caption}</figcaption>
  </figure>
}
