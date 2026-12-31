import type { ReactElement } from 'react'

/**
 * Paper-cut poster art drawn from a film's genre, decade and title.
 * The same film always gets the same poster, with no image requests.
 */
type Palette = { ground: string; shape: string; pop: string; paper: string }
type Draw = (random: () => number, colors: Palette) => ReactElement

// Print inks by era: two-colour lithographs, then louder stocks, then deep modern inks.
const palettes: { until: number; sets: Palette[] }[] = [
  { until: 1959, sets: [
    { ground: '#1f2a36', shape: '#b8452f', pop: '#e6b85c', paper: '#efe3c8' },
    { ground: '#59231f', shape: '#1b1a1c', pop: '#dba24a', paper: '#f1e4cd' },
    { ground: '#23403d', shape: '#d9804a', pop: '#eed9a2', paper: '#f4ead3' },
    { ground: '#3a2f4a', shape: '#c25b4e', pop: '#e9c98f', paper: '#f5ebdc' },
  ] },
  { until: 1979, sets: [
    { ground: '#7a2e1d', shape: '#e08a2e', pop: '#f4cf6b', paper: '#fbeed3' },
    { ground: '#274156', shape: '#d2553a', pop: '#f0c05a', paper: '#f6ead2' },
    { ground: '#3f3a1c', shape: '#c9702b', pop: '#ecd08a', paper: '#f8efd8' },
    { ground: '#4a1f3a', shape: '#d98a3d', pop: '#8fc0b0', paper: '#fbeee0' },
    { ground: '#1f4a3a', shape: '#e0a03a', pop: '#f2dcae', paper: '#f7f2de' },
  ] },
  { until: 1999, sets: [
    { ground: '#2b2160', shape: '#e2477b', pop: '#ffc94d', paper: '#f7ecff' },
    { ground: '#0f4a55', shape: '#f06a4f', pop: '#ffd76e', paper: '#eefaf5' },
    { ground: '#5b1644', shape: '#2f7f9b', pop: '#ffb35c', paper: '#ffeef4' },
    { ground: '#7d2320', shape: '#2d2440', pop: '#f7b84b', paper: '#fff2e2' },
    { ground: '#1f4f8a', shape: '#f4745f', pop: '#bfe3f2', paper: '#f2f8ff' },
    { ground: '#26312b', shape: '#4fa37c', pop: '#ff8e72', paper: '#f1f7ee' },
  ] },
  { until: 9999, sets: [
    { ground: '#133b34', shape: '#e8684a', pop: '#f3d27a', paper: '#eef7ec' },
    { ground: '#1d2f5e', shape: '#ee7f5f', pop: '#9fd6e8', paper: '#eef3ff' },
    { ground: '#4b1f33', shape: '#d99a3d', pop: '#f2b8a0', paper: '#fff0ea' },
    { ground: '#38324f', shape: '#6fb39a', pop: '#f5c66a', paper: '#f4f1ff' },
    { ground: '#7a3322', shape: '#f0a868', pop: '#a9d3cf', paper: '#fff3e8' },
    { ground: '#17495a', shape: '#e9b44c', pop: '#f19a83', paper: '#eef9fb' },
  ] },
]

// Rounded so the server and every browser print identical markup.
const round = (value: number) => Math.round(value * 100) / 100
const between = (random: () => number, low: number, high: number) => round(low + random() * (high - low))
const range = (count: number) => Array.from({ length: count }, (_, index) => index)

const art: Record<string, Draw> = {
  Western: (r, c) => { const x = between(r, 60, 140); return <><circle cx={x} cy="112" r="56" fill={c.pop}/><path d={`M0 150h34l6-46h38l7 46h${between(r,18,40)}l5-24h30l6 24h90v80H0z`} fill={c.shape}/><path d="M0 178c60-14 140-12 200 4v140H0z" fill={c.ground}/></> },
  Horror: (r, c) => { const slit = between(r, 5, 12); return <><path d="M14 116Q100 28 186 116Q100 204 14 116z" fill={c.paper}/><circle cx="100" cy="116" r="41" fill={c.shape}/><ellipse cx="100" cy="116" rx={slit} ry="35" fill={c.ground}/>{range(7).map(i => <path key={i} d={`M${i * 33 - 12} 0h34l-17 ${between(r, 26, 58)}z`} fill={c.shape}/>)}</> },
  'Science Fiction': (r, c) => { const tilt = between(r, -32, 32); return <>{range(16).map(i => <circle key={i} cx={between(r, 6, 194)} cy={between(r, 8, 205)} r={between(r, .7, 2.2)} fill={c.paper}/>)}<path d="M12 112a88 19 0 0 1 176 0" fill="none" stroke={c.paper} strokeWidth="5" transform={`rotate(${tilt} 100 112)`}/><circle cx="100" cy="112" r="50" fill={c.shape}/><path d="M112 63.5a50 50 0 0 1 0 97a66 66 0 0 0 0-97z" fill={c.pop}/><path d="M12 112a88 19 0 0 0 176 0" fill="none" stroke={c.paper} strokeWidth="5" transform={`rotate(${tilt} 100 112)`}/><circle cx={between(r, 24, 60)} cy="38" r="9" fill={c.pop}/></> },
  War: (r, c) => <><circle cx={between(r, 70, 130)} cy="92" r="46" fill={c.pop}/>{range(5).map(i => <path key={i} d={`M-10 ${128 + i * 25}l110-34l110 34v12l-110-34l-110 34z`} fill={i % 2 ? c.paper : c.shape}/>)}</>,
  Music: (r, c) => { const x = between(r, 82, 118); return <><circle cx={x} cy="114" r="80" fill={c.shape}/>{[68, 57, 46].map(size => <circle key={size} cx={x} cy="114" r={size} fill="none" stroke={c.ground} strokeWidth="2.5"/>)}<circle cx={x} cy="114" r="29" fill={c.pop}/><circle cx={x} cy="114" r="5" fill={c.ground}/><path d="M178 18l-14 78-26 26" fill="none" stroke={c.paper} strokeWidth="6" strokeLinejoin="round"/></> },
  Animation: (r, c) => <><path d="M-6 196Q34 40 74 196T146 196T206 196" fill="none" stroke={c.paper} strokeWidth="3" strokeDasharray="1 10" strokeLinecap="round"/><circle cx={between(r, 30, 48)} cy="96" r="30" fill={c.shape}/><rect x="86" y={between(r, 86, 120)} width="50" height="50" rx="9" fill={c.pop} transform={`rotate(${between(r, -24, 24)} 111 128)`}/><path d="M150 176l24-44 24 44z" fill={c.paper}/></>,
  Romance: (r, c) => { const y = between(r, 98, 122); return <><circle cx="72" cy={y} r="55" fill={c.shape}/><circle cx="128" cy={y} r="55" fill={c.pop}/><path d={`M100 ${round(y - 47.3)}a55 55 0 0 1 0 94.6a55 55 0 0 1 0-94.6z`} fill={c.paper}/></> },
  Crime: (r, c) => { const x = between(r, 84, 116); return <><path d={`M${x} 14L190 208H10z`} fill={c.pop}/><ellipse cx="100" cy="208" rx="90" ry="13" fill={c.pop}/><path d={`M${round(x - 16)} 16a16 16 0 0 1 32 0z`} fill={c.paper}/><path d="M89 206l4-62c-8-6-6-24 7-24s15 18 7 24l4 62z" fill={c.ground}/><path d="M83 128h34l-7-5v-11H90v11z" fill={c.ground}/><path d="M89 206h22l34 28h-30z" fill={c.shape}/></> },
  Fantasy: (r, c) => <><circle cx="128" cy="70" r="42" fill={c.pop}/><circle cx={between(r, 140, 152)} cy="60" r="36" fill={c.ground}/><path d="M0 200L52 104l26 44 34-62 88 114v30H0z" fill={c.shape}/><path d="M42 200v-62l-6-12h9l6-26 6 26h9l-6 12v62z" fill={c.paper}/>{range(6).map(i => <circle key={i} cx={between(r, 8, 90)} cy={between(r, 12, 88)} r="1.8" fill={c.paper}/>)}</>,
  Adventure: (r, c) => <><circle cx={between(r, 46, 154)} cy="62" r="25" fill={c.pop}/><path d="M-10 180L64 66l38 58 26-36 82 92v40H-10z" fill={c.shape}/><path d="M64 66l20 31-13 9-10-8-14 6z" fill={c.paper}/><path d="M92 236c60-22-34-34 12-52s6-24 14-30c10 14 32 16-4 32s54 28 20 50z" fill={c.paper}/></>,
  Action: (r, c) => { const x = between(r, 64, 136); return <>{range(11).map(i => { const a = i / 11 * Math.PI * 2 + r() * .3; const b = a + between(r, .12, .3); return <path key={i} d={`M${x} 112L${round(x + Math.cos(a) * 230)} ${round(112 + Math.sin(a) * 230)}L${round(x + Math.cos(b) * 230)} ${round(112 + Math.sin(b) * 230)}z`} fill={i % 3 ? c.shape : c.pop}/> })}<circle cx={x} cy="112" r="21" fill={c.paper}/></> },
  Comedy: (r, c) => { const turn = between(r, -14, 14); return <g transform={`rotate(${turn} 100 112)`}><circle cx="100" cy="112" r="76" fill={c.pop}/><path d="M48 116h104a52 52 0 0 1-104 0z" fill={c.shape}/><path d="M56 116h88v13H56z" fill={c.paper}/><circle cx="74" cy="86" r={between(r, 7, 13)} fill={c.ground}/><path d="M112 88q14-15 28 0" fill="none" stroke={c.ground} strokeWidth="7" strokeLinecap="round"/></g> },
  History: (r, c) => <><circle cx="100" cy={between(r, 58, 82)} r="42" fill={c.pop}/>{[8, 74, 140].map(x => <path key={x} d={`M${x} 214V122a26 26 0 0 1 52 0v92h-11v-92a15 15 0 0 0-30 0v92z`} fill={c.shape}/>)}<path d="M0 206h200v9H0z" fill={c.paper}/></>,
  Documentary: (r, c) => <g transform={`rotate(${between(r, 0, 60)} 100 114)`}><circle cx="100" cy="114" r="80" fill={c.shape}/>{range(6).map(i => <path key={i} transform={`rotate(${i * 60} 100 114)`} d="M100 34a80 80 0 0 1 69 40l-46 27-23-13z" fill={i % 2 ? c.pop : c.paper}/>)}<path d="M100 88l22 13v26l-22 13-22-13v-26z" fill={c.ground}/></g>,
  Family: (r, c) => <><circle cx={between(r, 140, 168)} cy="48" r="24" fill={c.pop}/><path d="M20 214v-78l38-34 38 34v78z" fill={c.shape}/><path d="M92 214v-56l32-28 32 28v56z" fill={c.paper}/><path d="M48 214v-32a10 10 0 0 1 20 0v32z" fill={c.pop}/><rect x="116" y="172" width="16" height="16" fill={c.ground}/><path d="M160 214v-34l18-16 18 16v34z" fill={c.shape}/></>,
  Thriller: (r, c) => { const drift = between(r, 2, 6); return <>{range(8).map(i => <circle key={i} cx={round(100 + i * drift * .7)} cy={round(112 - i * drift * .5)} r={92 - i * 11.5} fill={i % 2 ? c.ground : c.shape}/>)}<path d="M121 62l4 26 8 4-9 4-3 26-3-26-9-4 8-4z" fill={c.paper}/></> },
  Mystery: (r, c) => { const x = between(r, 84, 116); return <><path d="M0 0h200v214H0z" fill={c.shape}/><circle cx={x} cy="88" r="42" fill={c.ground}/><path d={`M${round(x - 17)} 112L${round(x - 36)} 214h72L${round(x + 17)} 112z`} fill={c.ground}/><ellipse cx={x} cy="88" rx="23" ry="13" fill={c.paper}/><circle cx={x} cy="88" r="10" fill={c.pop}/><circle cx={x} cy="88" r="4" fill={c.ground}/></> },
  Drama: (r, c) => { const x = between(r, 26, 62); return <><rect x={x} y="28" width="78" height="112" fill={c.pop}/><path d={`M${round(x + 36)} 28h6v112h-6zM${x} 80h78v6H${x}z`} fill={c.ground}/><path d={`M${x} 160h78l54 62H${round(x + 30)}z`} fill={c.shape}/><path d={`M${round(x + 92)} 206v-46c-9-5-7-22 5-22s14 17 5 22v46z`} fill={c.paper}/></> },
}

const genresWithArt = Object.keys(art)

function seeded(text: string) {
  let state = 2166136261
  for (const letter of text) state = Math.imul(state ^ letter.codePointAt(0)!, 16777619)
  return () => {
    state = state + 0x6D2B79F5 | 0
    let value = Math.imul(state ^ state >>> 15, 1 | state)
    value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value
    return ((value ^ value >>> 14) >>> 0) / 4294967296
  }
}

export function posterDesign(title: string, genres: string[] = [], year?: number) {
  const random = seeded(`${title}${year ?? ''}`)
  const { sets } = palettes.find(era => (year ?? 9999) <= era.until)!
  const pick = <Item,>(items: Item[]) => items[Math.floor(random() * items.length)]
  // Any of the film's own genres may lead, so similar films still look different.
  // Drama waits for last: most films carry it and it says the least.
  const own = genres.filter(name => art[name])
  const genre = pick(own.some(name => name !== 'Drama') ? own.filter(name => name !== 'Drama') : own.length ? own : genresWithArt)
  const ink = pick(sets)
  return { genre, colors: random() < .5 ? ink : { ...ink, shape: ink.pop, pop: ink.shape }, random }
}

export function PosterArt({ title, genres, year, backdrop = false }: { title: string; genres?: string[]; year?: number; backdrop?: boolean }) {
  const { genre, colors, random } = posterDesign(title, genres, year)
  const size = title.length > 34 ? 'small' : title.length > 16 ? 'medium' : 'large'
  return <div className="film-artwork-fallback poster-art" style={{ backgroundColor: colors.ground, color: colors.paper }} aria-hidden={backdrop || undefined}>
    <svg viewBox={backdrop ? '0 20 200 190' : '0 0 200 300'} preserveAspectRatio={backdrop ? 'xMaxYMid meet' : 'xMidYMid slice'} aria-hidden="true" focusable="false">{art[genre](random, colors)}{!backdrop && <path d="M0 214h200v90H0z" fill={colors.ground}/>}</svg>
    {!backdrop && <span className="poster-title" data-size={size}>{title}</span>}
  </div>
}
