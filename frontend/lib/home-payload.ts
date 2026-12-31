import type { DashboardResponse, MovieSummary } from '@/lib/api'

export interface HomePagePayload {
  trending: MovieSummary[]
  upcoming: MovieSummary[]
  released: MovieSummary[]
  dashboard: DashboardResponse
}

// A sleeping API can hold a request for a minute. The page goes out without
// films after this long, and the browser takes over waiting for them.
export const HOME_WAIT_MS = 3_000

export async function fetchHomePagePayload(baseUrl: string, waitMs = HOME_WAIT_MS): Promise<HomePagePayload | null> {
  try {
    const response = await fetch(`${baseUrl}/api/movies/home`, {
      next: { revalidate: 120 },
      signal: AbortSignal.timeout(waitMs),
    } as RequestInit)
    return response.ok ? await response.json() : null
  } catch {
    return null
  }
}
