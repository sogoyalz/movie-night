import 'server-only'

/** Portraits and short biographies from Wikipedia, whose lead photos of living people are freely licensed. */
export interface PersonNote { photo: string | null; photoPage: string | null; description: string | null; article: string }
export interface PersonStory extends PersonNote { biography: string | null }

const WAIT_MS = 2_500
const KEEP_SECONDS = 7 * 86_400
// Many people share a name with someone in film, so the article has to be about film or performing.
const FILM_WORK = /\b(act(or|ress)|film|filmmaker|director|producer|screenwriter|composer|musician|singer|rapper|cinematographer|comedian|entertainer|performer|model|wrestler|television|songwriter|dancer|voice)\b/i
const WRITING = /\b(writer|author|novelist|playwright|cartoonist|journalist|editor)\b/i
const A_WORK = /^(\d{4}|untitled|upcoming)\b|\b(film|series|album|song|novel) (by|directed)\b/i

interface WikiPage { title: string; missing?: boolean; thumbnail?: { source: string }; pageimage?: string; description?: string; extract?: string }
interface WikiReply { query?: { pages?: WikiPage[]; normalized?: Rename[]; redirects?: Rename[] } }
interface Rename { from: string; to: string }

async function ask(titles: string[], extra: Record<string, string> = {}): Promise<Map<string, WikiPage>> {
  if (!titles.length) return new Map()
  const query = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', redirects: '1', prop: 'pageimages|description', piprop: 'thumbnail|name', pithumbsize: '330', pilimit: '50', titles: titles.join('|'), ...extra })
  const response = await fetch(`https://en.wikipedia.org/w/api.php?${query}`, { headers: { 'User-Agent': 'film-library-web/1.0' }, next: { revalidate: KEEP_SECONDS }, signal: AbortSignal.timeout(WAIT_MS) })
  if (!response.ok) return new Map()
  const { query: reply } = await response.json() as WikiReply
  const pages = new Map((reply?.pages ?? []).map(page => [page.title, page]))
  const renames = new Map([...(reply?.normalized ?? []), ...(reply?.redirects ?? [])].map(row => [row.from, row.to]))
  const found = new Map<string, WikiPage>()
  for (const title of titles) {
    let final = title
    for (let step = 0; step < 3; step++) final = renames.get(final) ?? final
    const page = pages.get(final)
    if (page && !page.missing) found.set(title, page)
  }
  return found
}

function isFilmPerson(page: WikiPage | undefined, writers: boolean): page is WikiPage {
  const about = page?.description ?? ''
  return !A_WORK.test(about) && (FILM_WORK.test(about) || (writers && WRITING.test(about)))
}

const note = (page: WikiPage): PersonNote => ({
  photo: page.thumbnail?.source.split('?')[0] ?? null,
  photoPage: page.pageimage ? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(page.pageimage)}` : null,
  description: page.description ?? null,
  article: `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replaceAll(' ', '_'))}`,
})

const askable = (name: string) => name.length < 100 && !/[|#<>[\]{}]/.test(name)

/** Notes by name. People who cannot be identified for certain are left out. */
export async function castNotes(names: string[]): Promise<Record<string, PersonNote>> {
  try {
    const wanted = names.filter(askable).slice(0, 20)
    const found = await ask(wanted)
    const result: Record<string, PersonNote> = {}
    for (const name of wanted) { const page = found.get(name); if (isFilmPerson(page, false)) result[name] = note(page) }
    const unclear = wanted.filter(name => !result[name] && found.has(name))
    const second = await ask(unclear.flatMap(name => [`${name} (actor)`, `${name} (actress)`]))
    for (const name of unclear) {
      const page = second.get(`${name} (actor)`) ?? second.get(`${name} (actress)`)
      if (isFilmPerson(page, false)) result[name] = note(page)
    }
    return result
  } catch {
    return {}
  }
}

/** The first whole sentences of an article, up to a comfortable length. */
export function opening(extract: string | undefined, limit = 700): string | null {
  const text = extract?.replace(/\(\s*[;,]\s*/g, '(').replace(/\(\s*\)\s*/g, '').replace(/\s+/g, ' ').trim()
  if (!text) return null
  if (text.length <= limit) return text
  const ends = [...text.slice(0, limit).matchAll(/[a-z0-9)”"][.!?](?= [A-Z])/g)].map(match => match.index + 2)
  return ends.length ? text.slice(0, ends[ends.length - 1]) : `${text.slice(0, limit).replace(/\s\S*$/, '')}…`
}

export async function personStory(name: string, roles: string[]): Promise<PersonStory | null> {
  if (!askable(name)) return null
  const jobs: Record<string, string[]> = { Cast: ['actor', 'actress'], Director: ['director', 'filmmaker'], Composer: ['composer'], Cinematographer: ['cinematographer'], Producer: ['producer'], Writer: ['screenwriter', 'writer'], Editor: ['film editor'] }
  const extra = { prop: 'pageimages|description|extracts', exintro: '1', explaintext: '1', exlimit: '20' }
  try {
    const writers = roles.includes('Writer') || roles.includes('Editor')
    let page = (await ask([name], extra)).get(name)
    if (page && !isFilmPerson(page, writers)) {
      const guesses = roles.flatMap(role => jobs[role] ?? []).map(job => `${name} (${job})`)
      const found = await ask(guesses, extra)
      page = guesses.map(title => found.get(title)).find(candidate => isFilmPerson(candidate, writers))
    }
    return page ? { ...note(page), biography: opening(page.extract) } : null
  } catch {
    return null
  }
}
