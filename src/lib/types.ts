export type Lang = 'fr' | 'ht' | 'en' | 'es' | 'pt' | 'de' | 'it' | 'ar';

export type Kind = 'movie' | 'series';

export interface Card {
  id: string;
  kind: Kind;
  slug: string;
  title: string;
  originalTitle?: string;
  overview?: string;
  categorySlug?: string;
  categoryName?: string;
  subcategory?: string | null;
  year?: number | null;
  rating?: number | null;
  popularity?: number;
  runtime?: number | null;
  contentRating?: string | null;
  country?: string;
  originalLanguage?: string;
  poster: string;
  backdrop: string;
  source?: { provider: string; id: string | null } | null;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description?: string;
  kind?: string;
  sortOrder?: number;
  count?: number;
  poster?: string | null;
}

export interface Genre { id: string; slug: string; name: string }
export interface CountryOption { code: string; name: string }
export interface LangOption { code: string; name: string; nativeName?: string; rtl?: boolean; ui?: boolean }

export interface FeaturedCard extends Card {
  badge?: string | null;
  tagline?: string;
  genres?: Genre[];
  featureId?: string;
}

export interface Rail {
  key: string;
  items: Card[];
  layout?: 'poster' | 'landscape';
  genre?: { id: string; slug: string; name: string };
  seed?: Card;
  country?: string | null;
}

export interface HomePayload {
  hero: FeaturedCard[];
  rails: Rail[];
  categories: Category[];
}

export interface Config {
  brand: { name: string; slogan: string; free: boolean };
  uiLanguages: LangOption[];
  contentLanguages: LangOption[];
  categories: Category[];
  genres: Genre[];
  countries: CountryOption[];
  avatars: string[];
  providers: ProviderInfo[];
}

export interface ProviderInfo {
  id: string; name: string; configured: boolean; keyRequired: boolean; scope?: string; envVar?: string;
}

export interface Paged<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface TitleListPayload extends Paged<Card> {
  category?: Category | null;
  facets?: {
    genres: Genre[];
    countries: CountryOption[];
    languages: LangOption[];
    categories?: Category[];
  };
}

export interface Credit {
  id: string; name: string; role: string; character?: string | null; image?: string;
}

export interface VideoSource {
  id: string; label?: string; url: string; format: 'mp4' | 'hls' | string; quality?: string | number;
  audioLangs?: string[]; subtitleLangs?: string[]; isDemo?: boolean; isDefault?: boolean;
}

export interface SubtitleTrack { id: string; lang: string; label: string; src: string; isDefault?: boolean }

export interface Playback {
  sources: VideoSource[];
  subtitles: SubtitleTrack[];
  audioLangs: string[];
}

export interface MovieDetail extends Card {
  tagline?: string;
  releaseDate?: string | null;
  durationMinutes?: number | null;
  genres?: Genre[];
  cast?: Credit[];
  trailerUrl?: string | null;
  playbackTarget: { mediaType: 'movie' | 'episode'; id: string } | null;
  similar?: Card[];
  updatedAt?: string;
}

export interface EpisodeSummary {
  id: string;
  seriesId?: string;
  seasonId?: string;
  seasonNumber?: number | null;
  episodeNumber: number;
  title: string;
  overview?: string;
  airDate?: string | null;
  runtime?: number | null;
  still?: string;
  audioLangs?: string[];
  subtitleLangs?: string[];
  hasVideo?: boolean;
}

export interface Season {
  id: string;
  seasonNumber: number;
  title: string;
  overview?: string;
  poster?: string | null;
  airDate?: string | null;
  episodes: EpisodeSummary[];
}

export interface SeriesDetail extends Card {
  tagline?: string;
  airStatus?: string;
  firstAirDate?: string | null;
  lastAirDate?: string | null;
  genres?: Genre[];
  cast?: Credit[];
  trailerUrl?: string | null;
  seasons: Season[];
  episodeCount: number;
  seasonCount: number;
  audioLangs: string[];
  subtitleLangs: string[];
  firstEpisode?: EpisodeSummary | null;
  playbackTarget?: { mediaType: 'movie' | 'episode'; id: string } | null;
  similar?: Card[];
}

export interface EpisodeDetail extends EpisodeSummary, Playback {
  series?: Card;
  prev?: EpisodeSummary | null;
  next?: EpisodeSummary | null;
  episodes?: EpisodeSummary[];
}

export interface PlaybackPayload extends Playback {
  mediaType: 'movie' | 'episode';
  movie?: MovieDetail;
  episode?: EpisodeDetail;
  series?: Card;
  next?: EpisodeSummary | null;
  prev?: EpisodeSummary | null;
  episodes?: EpisodeSummary[];
  preferences?: Preferences | null;
}

export interface Preferences {
  language: Lang;
  audioLang: string;
  subtitleLang: string;
  subtitlesEnabled: boolean;
  autoplayNext: boolean;
  country: string;
  updatedAt?: string;
}

export interface Profile {
  id: string;
  parentId: string | null;
  name: string;
  avatar: string;
  isKids: boolean;
  role: 'user' | 'admin';
  country: string;
  email?: string | null;
  status: 'active' | 'suspended';
  createdAt?: string;
  lastLoginAt?: string | null;
  hasPassword?: boolean;
  subProfiles?: Profile[];
  historyCount?: number;
  favoritesCount?: number;
}

export interface HistoryEntry {
  id: string;
  mediaType: 'movie' | 'episode';
  progress: number;
  positionSeconds: number;
  durationSeconds: number;
  completed: boolean;
  updatedAt: string;
  title: Card;
  episode?: { id: string; episodeNumber: number; seasonNumber: number; title: string; still: string } | null;
  series?: Card | null;
  target: { mediaType: 'movie' | 'episode'; id: string };
  playbackUrl: string;
}

export interface Playlist {
  id: string;
  name: string;
  createdAt: string;
  items: (Card & { itemId: string })[];
}

export interface Suggestion {
  type: 'title' | 'person' | 'genre';
  kind?: Kind;
  id?: string;
  slug?: string;
  label: string;
}

export interface SearchPayload extends Paged<Card> {
  history: string[];
  popular: string[];
  facets: {
    genres: Genre[];
    countries: CountryOption[];
    categories?: Category[];
    languages: LangOption[];
  };
  people?: { id: string; name: string; role?: string; image?: string }[];
}

export interface MetadataResult {
  provider: string;
  externalId: string | number;
  kind: Kind;
  title: string;
  overview?: string;
  year?: number | null;
  firstAirDate?: string | null;
  image?: string | null;
  backdrop?: string | null;
  url?: string | null;
  genres?: string[];
  episodes?: number | null;
  score?: number | null;
}

export interface SyncLog {
  id: string; provider: string; action: string; status: string; message?: string;
  items_imported?: number; started_at?: string; finished_at?: string; duration_ms?: number;
}

export interface AdminOverview {
  totals: Record<string, number>;
  featured: number;
  syncLogs: SyncLog[];
  topTitles: { id: string; title: string; popularity: number; rating: number; kind: Kind }[];
  watchByDay: { day: string; n: number }[];
  byCategory: { id: string; slug: string; name: string; total: number }[];
  providers: ProviderInfo[];
}

export interface AdminCatalogRow {
  kind: Kind; id: string; slug: string; title: string; categoryId: string; subcategory?: string | null;
  country: string; language: string; date?: string | null; rating?: number | null; popularity?: number;
  status: string; provider?: string | null; externalId?: string | null; poster?: string; updatedAt?: string;
  sourceCount?: number; seasons?: number; episodes?: number;
}
