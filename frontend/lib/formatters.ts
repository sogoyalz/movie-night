export function formatCompactNumber(value: number) {
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value)
}

export function formatCurrency(value: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
    // Stated outright: without it Node writes $40.0M where browsers write $40M.
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(value)
}

export function formatReleaseDate(date: string) {
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

/** "156 min" becomes "2h 36m"; anything unexpected is shown as stored. */
export function formatRuntime(runtime: string | null) {
  const minutes = Number(runtime?.match(/^(\d+)\s*min$/)?.[1])
  if (!minutes) return runtime
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60}m` : ''}`
}

/** Cards use a small still; a full-width screen needs the large one. */
export function largeStill(url: string | null | undefined): string | null {
  return url ? url.replace(/^(https:\/\/image\.tmdb\.org\/t\/p\/)w\d+\//, '$1w1280/') : null
}

/** 1 becomes "1st", 12 becomes "12th". */
export function ordinal(value: number) {
  const ending = value % 100 > 10 && value % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][value % 10] ?? 'th'
  return `${value.toLocaleString('en-US')}${ending}`
}
