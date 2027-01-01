'use client'
import { useState } from 'react'
import { Copy } from 'lucide-react'
import { QrCode } from '@/components/shared/QrCode'

/** The link and the same link as a code for phones in the room. Both are made on this device. */
export function InviteShare({ link }: { link: string }) {
  const [answer, setAnswer] = useState('')
  return <div className="invite-share">
    <QrCode text={link} label="QR code for joining this room" caption="Scan with a phone camera"/>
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
