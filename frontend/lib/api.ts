import axios from 'axios'
import type { CollectionKind } from './collections'

export const api = axios.create({
  baseURL: '',
  headers: {
    'Content-Type': 'application/json',
  },
})

export interface MovieSummary {
  id: number
  tmdb_id: number
  slug: string
  title: string
  release_date: string
  status: string
  poster_url: string | null
  backdrop_url: string | null
  overview: string | null
  genres: string[]
  tmdb_popularity: number
  buzz_score: number
  hype_score: number
  franchise: string | null
  studios: string[]
  streaming_on: string[]
  directors: string[]
  cast: string[]
  imdb_rating: string | null
  rated: string | null
  runtime: string | null
  rotten_tomatoes: string | null
  logo_url: string | null
  data_quality: string
  field_sources: Record<string, string>
  last_verified_at: string | null
  warnings: string[]
}

export interface FilmFacts {
  summary: string | null
  plot: string | null
  article_url: string | null
  description: string | null
  wikidata_url: string | null
  official_website: string | null
  cast_roles: { name: string; character: string | null }[]
  producers: string[]
  composers: string[]
  cinematographers: string[]
  editors: string[]
  based_on: string[]
  filming_locations: string[]
  set_in: string[]
  subjects: string[]
  countries: string[]
  languages: string[]
  awards: string[]
  nominations: number | null
  budget_usd: number | null
  box_office_usd: number | null
}

export interface RelatedMovie extends MovieSummary {
  reason: string
}

export interface PersonMatch {
  name: string
  roles: string[]
  film_count: number
}

export interface MovieDetail extends MovieSummary {
  facts: FilmFacts
  trailer_url: string | null
  trailer_views: number
  social_mentions: number
  google_trends_score: number
  sentiment_score: number
  predicted_opening_weekend_usd: number
  predicted_domestic_total_usd: number
  forecast_is_public: boolean
  forecast_status: string
  forecast_note: string
  engagement_metrics_are_estimated: boolean
  engagement_metrics_note: string
  imdb_id: string | null
  box_office: string | null
  awards: string | null
  metascore: string | null
  imdb_votes: string | null
  omdb_poster_url: string | null
  writers: string[]
  trailer_embed_url: string | null
  box_office_history: {
    label: string
    value_usd: number
  }[]
  backdrops: string[]
  wikipedia_summary: string | null
  wikipedia_url: string | null
  wikipedia_categories: string[]
  wikidata_id: string | null
  wikidata_url: string | null
  wikidata_label: string | null
  wikidata_description: string | null
  wikidata_instance_of: string[]
  wikidata_genres: string[]
  wikidata_countries: string[]
}

export interface CatalogFacets {
  genres: string[]
  franchises: string[]
  studios: string[]
  directors: string[]
  streaming: string[]
  statuses: string[]
  years: number[]
}

export interface PaginatedMovieResponse {
  items: MovieSummary[]
  total: number
  page: number
  page_size: number
  total_pages: number
  facets: CatalogFacets
}

export interface SearchResponse extends PaginatedMovieResponse {
  corrected_query: string | null
  partial: boolean
  people: PersonMatch[]
}

export interface DailyFilm {
  day: string
  number: number
  tries: number
  picture: string
  /** Where the camera starts, as shares of the picture's width and height. */
  focus: [number, number]
  clues: string[]
  next_at: string
}

export interface DailyGuess {
  correct: boolean
  title: string
  released: number
  year: 'same' | 'later' | 'earlier'
  genres: string[]
  people: string[]
}

export interface InstantSearchResponse {
  items: MovieSummary[]
  total: number
  corrected_query: string | null
  people: PersonMatch[]
}

export interface MovieAnalytics {
  movie_id: number
  movie_title: string
  snapshot_date: string
  youtube_views: number
  youtube_likes: number
  youtube_comments: number
  google_trends_score: number
  x_mentions: number
  reddit_mentions: number
  social_mentions: number
  sentiment_score: number
  sentiment_breakdown: {
    positive: number
    neutral: number
    negative: number
  }
  buzz_score: number
  hype_score: number
  predicted_opening_weekend_usd: number
  predicted_domestic_total_usd: number
  forecast_is_public: boolean
  forecast_status: string
  forecast_note: string
  engagement_metrics_are_estimated: boolean
  engagement_metrics_note: string
  data_quality: string
  field_sources: Record<string, string>
  last_verified_at: string | null
  warnings: string[]
  trailer_url: string | null
  updated_at: string
  score_breakdown: {
    youtube_interest: number
    search_interest: number
    social_buzz: number
    sentiment: number
    momentum: number
    release_proximity: number
  }
}

export interface AnalyticsHistoryPoint {
  snapshot_date: string
  buzz_score: number
  hype_score: number
  youtube_views: number
  social_mentions: number
  google_trends_score: number
}

export interface AnalyticsHistoryResponse {
  movie_id: number
  movie_title: string
  points: AnalyticsHistoryPoint[]
}

export interface SentimentTimelinePoint {
  week: string
  avg_sentiment: number
  review_count: number
  positive_pct: number
  negative_pct: number
  neutral_pct: number
}

export interface SentimentTimelineResponse {
  timeline: SentimentTimelinePoint[]
  overall_sentiment: number
  total_reviews: number
  sentiment_trend: string
  positive_pct: number
  neutral_pct: number
  negative_pct: number
}

export interface MovieAIOverview {
  sentiment: {
    movie_id: number
    snapshot_at: string
    positive_count: number
    neutral_count: number
    negative_count: number
    sentiment_score: number
    sample_size: number
    model_version: string
  }
  prediction: {
    movie_id: number
    snapshot_at: string
    predicted_opening_weekend_usd: number
    predicted_domestic_total_usd: number
    confidence_score: number
    opening_weekend_low_usd: number
    opening_weekend_high_usd: number
    domestic_total_low_usd: number
    domestic_total_high_usd: number
    methodology: string
    forecast_is_public: boolean
    forecast_status: string
    forecast_note: string
    feature_version: string
    model_version: string
    feature_importance: {
      label: string
      value: number
      impact_score: number
      direction: string
      explanation: string
    }[]
  }
  summary: {
    movie_id: number
    snapshot_at: string
    audience_summary: string
    critic_summary: string
    key_themes: string[]
    model_version: string
  }
  public_opinion: {
    overall_summary: string
    positive_count: number
    neutral_count: number
    negative_count: number
    average_sentiment: number
    top_themes: string[]
    source_breakdown: {
      source: string
      item_count: number
      average_sentiment: number
    }[]
    highlighted_quotes: string[]
  }
  critic_vs_audience: {
    critics: {
      label: string
      item_count: number
      sentiment_score: number
      summary: string
      top_themes: string[]
      positive_drivers: string[]
      negative_drivers: string[]
      highlighted_quotes: string[]
    }
    audience: {
      label: string
      item_count: number
      sentiment_score: number
      summary: string
      top_themes: string[]
      positive_drivers: string[]
      negative_drivers: string[]
      highlighted_quotes: string[]
    }
    consensus_themes: string[]
    divergence_themes: string[]
    alignment_score: number | null
    theme_signals: {
      theme: string
      critic_weight: number
      audience_weight: number
      gap: number
    }[]
  }
  discussions: {
    source: string
    title: string
    body: string
    author: string | null
    engagement_score: number
    created_at: string
    url: string | null
  }[]
}

export interface DashboardResponse {
  updated_at: string
  trending: MovieSummary[]
  most_hyped: MovieSummary[]
  stats: {
    tracked_movies: number
    average_hype_score: number
    average_buzz_score: number
  }
}

export interface AutocompleteSuggestion {
  id: number
  slug: string
  title: string
  status: string
  release_date: string
}

export interface DashboardBucket {
  label: string
  movie_count: number
}

export interface DiscoveryDashboardResponse {
  trending_by_genre: DashboardBucket[]
  trending_by_franchise: DashboardBucket[]
  editorial_collections: Record<string, MovieSummary[]>
}

export interface CreditedFilm extends MovieSummary { jobs: string[]; character: string | null; box_office_usd: number | null }

export interface PersonProfile {
  name: string
  roles: string[]
  film_count: number
  films: CreditedFilm[]
  genres: string[]
  collaborators: { name: string; role: string; film_count: number }[]
  box_office_usd: number
  box_office_films: number
}

export interface FilmCollection {
  kind: CollectionKind
  name: string
  film_count: number
  first_year: number
  last_year: number
  page: number
  total_pages: number
  films: MovieSummary[]
  related: { kind: CollectionKind; name: string; film_count: number }[]
  directors: { name: string; film_count: number }[]
}

export interface CollectionShelf { kind: CollectionKind; total: number; items: { name: string; film_count: number; backdrop_url: string | null }[] }

export interface EarningFilm { id: number; slug: string; title: string; year: number; poster_url: string | null; genres: string[]; box_office_usd: number | null; budget_usd: number | null; multiple: number | null }

export interface BoxOfficeCharts { film_count: number; top_earners: EarningFilm[]; best_returns: EarningFilm[]; biggest_budgets: EarningFilm[]; yearly_winners: EarningFilm[] }

export interface FilmTakings { box_office_usd: number | null; budget_usd: number | null; multiple: number | null; rank: number | null; ranked_films: number; year_rank: number | null; year_films: number }

export interface ReelFilm extends MovieSummary { hook: string | null }
export interface ReelPage { items: ReelFilm[]; next_page: number | null }

export interface MaintenanceJobAck {
  job_id: string
  status: 'queued' | 'running' | 'completed' | 'failed'
}

export const movieApi = {
  getPerson: async (name: string) => (await api.get<PersonProfile>('/api/people', { params: { name } })).data,
  getCollections: async () => (await api.get<CollectionShelf[]>('/api/collections')).data,
  getCollection: async (kind: CollectionKind, params: { name: string; sort: string; page: number }) => (await api.get<FilmCollection>(`/api/collections/${kind}`, { params })).data,
  getBoxOffice: async () => (await api.get<BoxOfficeCharts>('/api/box-office')).data,
  getTakings: async (id: number) => (await api.get<FilmTakings>(`/api/box-office/film/${id}`)).data,
  getReel: async (params: { seed: number; page: number; genre?: string }) => (await api.get<ReelPage>('/api/reel', { params })).data,
  getCatalog: async (limit = 50) => (await api.get<MovieSummary[]>('/api/movies', { params: { limit } })).data,
  /** A page of films without the library's filter menus, which are larger than the films themselves. */
  listFilms: async (params: Record<string, string | number | undefined>, signal?: AbortSignal) =>
    (await api.get<PaginatedMovieResponse>('/api/movies/browse', { params: { ...params, facets: 'false' }, signal })).data,
  browseCatalog: async (params: Record<string, string | number | undefined>, signal?: AbortSignal) =>
    (await api.get<PaginatedMovieResponse>('/api/movies/browse', { params, signal })).data,
  getTrending: async (limit = 6) =>
    (await api.get<MovieSummary[]>('/api/movies/trending', { params: { limit } })).data,
  getUpcoming: async (limit = 6) =>
    (await api.get<MovieSummary[]>('/api/movies/upcoming', { params: { limit } })).data,
  getReleased: async (limit = 12) =>
    (await api.get<MovieSummary[]>('/api/movies/released', { params: { limit } })).data,
  getMovieDetails: async (id: number) => (await api.get<MovieDetail>(`/api/movies/${id}`)).data,
  getMovieBySlug: async (slug: string) => (await api.get<MovieDetail>(`/api/movies/slug/${slug}`)).data,
  getMovieAI: async (id: number) => (await api.get<MovieAIOverview>(`/api/ai/movie/${id}`)).data,
  getAnalytics: async (id: number) => (await api.get<MovieAnalytics>(`/api/analytics/movie/${id}`)).data,
  getAnalyticsHistory: async (id: number) =>
    (await api.get<AnalyticsHistoryResponse>(`/api/analytics/movie/${id}/history`)).data,
  getDashboard: async () => (await api.get<DashboardResponse>('/api/analytics/dashboard')).data,
  getDiscoveryDashboard: async () =>
    (await api.get<DiscoveryDashboardResponse>('/api/search/dashboard')).data,
  getRelated: async (id: number) => (await api.get<RelatedMovie[]>(`/api/movies/${id}/related`)).data,
  /** The choices in the filter menus. Large, so only fetched by pages that are showing them. */
  filterMenus: async (signal?: AbortSignal) =>
    (await api.get<PaginatedMovieResponse>('/api/movies/browse', { params: { page_size: 1 }, signal })).data.facets,
  searchMovies: async (params: Record<string, string | number | undefined>, signal?: AbortSignal) =>
    (await api.get<SearchResponse>('/api/search', { params: { ...params, facets: 'false' }, signal })).data,
  instantSearch: async (q: string, signal?: AbortSignal) =>
    (await api.get<InstantSearchResponse>('/api/search/instant', { params: { q, limit: 6 }, signal })).data,
  getDailyFilm: async () => (await api.get<DailyFilm>('/api/daily-film')).data,
  guessDailyFilm: async (day: string, movie_id: number) =>
    (await api.get<DailyGuess>('/api/daily-film/guess', { params: { day, movie_id } })).data,
  getDailyAnswer: async (day: string) => (await api.get<MovieSummary>('/api/daily-film/answer', { params: { day } })).data,
  searchSuggestions: async (query: string) =>
    (await api.get<AutocompleteSuggestion[]>('/api/search/suggest', { params: { q: query } })).data,
  refreshAnalytics: async () =>
    (await api.post<MaintenanceJobAck>('/api/analytics/refresh')).data,
  refreshMovieAnalytics: async (id: number) =>
    (await api.post<MaintenanceJobAck>(`/api/analytics/movie/${id}/refresh`)).data,
}
