'use client'

/** Shown only when the page frame itself fails, so it cannot rely on the site's own styles. */
export default function SiteError({ retry }: { error: unknown; retry: () => void }) {
  return <html lang="en"><body style={{ margin: 0, minHeight: '100vh', display: 'grid', placeContent: 'center', gap: 16, padding: 24, background: '#170e47', color: '#fff', font: '18px/1.5 Arial, sans-serif' }}>
    <title>Something went wrong · Movie Night</title>
    <h1 style={{ margin: 0 }}>The projector jammed.</h1>
    <p role="alert" style={{ margin: 0 }}>Movie Night ran into a problem. Please try again.</p>
    <button type="button" onClick={() => retry()} style={{ justifySelf: 'start', padding: '12px 22px', border: 0, borderRadius: 999, background: '#ffd84a', color: '#130c33', font: 'inherit', fontWeight: 700, cursor: 'pointer' }}>Try again</button>
  </body></html>
}
