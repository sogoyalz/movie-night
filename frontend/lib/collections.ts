export const COLLECTION_KINDS = ['theme', 'filmed-in', 'set-in', 'award', 'based-on', 'country', 'language'] as const
export type CollectionKind = typeof COLLECTION_KINDS[number]

export const isCollectionKind = (kind: string): kind is CollectionKind => (COLLECTION_KINDS as readonly string[]).includes(kind)
export const collectionPath = (kind: CollectionKind, name: string) => `/explore/${kind}/${encodeURIComponent(name)}`
export const capitalised = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

const TITLES: Record<CollectionKind, (name: string) => string> = {
  theme: capitalised, award: capitalised,
  'filmed-in': name => `Filmed in ${name}`, 'set-in': name => `Set in ${name}`, 'based-on': name => `Based on ${name}`,
  country: name => `Films from ${name}`, language: name => `Films in ${name}`,
}
export const collectionTitle = (kind: CollectionKind, name: string) => TITLES[kind](name)

/** "Academy Award for Best Picture" is Best Picture at the Academy Awards. */
export function splitAward(award: string): { body: string; prize: string } {
  const [, body, prize] = /^(.+?)(?: Award)? for (.+)$/.exec(award) ?? /^(.+?): (.+)$/.exec(award) ?? []
  if (!body) return { body: 'Other prizes', prize: award }
  return { body: / Award for /.test(award) && !/^National Board/.test(body) ? `${body} Awards` : body, prize }
}

/** Prizes by who gave them: the Academy first, then whoever gave the most. */
export function groupAwards(awards: string[]) {
  const groups = new Map<string, { award: string; prize: string }[]>()
  for (const award of awards) {
    const { body, prize } = splitAward(award)
    groups.set(body, [...groups.get(body) ?? [], { award, prize }])
  }
  const weight = (body: string, count: number) => body === 'Academy Awards' ? 1000 : body === 'Other prizes' ? 0 : count
  return [...groups].map(([body, prizes]) => ({ body, prizes })).sort((a, b) => weight(b.body, b.prizes.length) - weight(a.body, a.prizes.length) || a.body.localeCompare(b.body))
}
