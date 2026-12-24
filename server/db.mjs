/**
 * FOX MOVIE — couche d'accès aux données.
 *
 * Deux pilotes SQLite interchangeables, même API (SQL positionnel `?`):
 *  - node:sqlite (Node >= 22.5 — utilisé par l'image de déploiement)
 *  - sql.js (SQLite compilé en WASM — repli sans module natif, persistance fichier)
 *
 * Les tables, relations, index et règles d'accès reprennent le schéma Supabase
 * fourni dans supabase/schema.sql (RLS) : ici le contrôle d'accès est appliqué
 * côté API, chaque requête étant filtrée par profile_id / rôle.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

export const SCHEMA = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS languages (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  native_name TEXT NOT NULL,
  ui_available INTEGER NOT NULL DEFAULT 0,
  rtl INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name_key TEXT NOT NULL,
  name_i18n TEXT NOT NULL DEFAULT '{}',
  description_i18n TEXT NOT NULL DEFAULT '{}',
  icon TEXT NOT NULL DEFAULT 'film',
  sort_order INTEGER NOT NULL DEFAULT 0,
  media_kind TEXT NOT NULL DEFAULT 'movie'
);

CREATE TABLE IF NOT EXISTS genres (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name_i18n TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY,
  parent_id TEXT REFERENCES profiles(id) ON DELETE CASCADE,
  email TEXT UNIQUE,
  password_hash TEXT,
  password_salt TEXT,
  name TEXT NOT NULL,
  avatar TEXT NOT NULL DEFAULT 'gold',
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  is_kids INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  country TEXT NOT NULL DEFAULT 'international',
  created_at TEXT NOT NULL,
  last_login_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_profiles_parent ON profiles(parent_id);

CREATE TABLE IF NOT EXISTS user_preferences (
  profile_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  language TEXT NOT NULL DEFAULT 'fr',
  audio_lang TEXT NOT NULL DEFAULT 'fr',
  subtitle_lang TEXT NOT NULL DEFAULT 'fr',
  subtitles_enabled INTEGER NOT NULL DEFAULT 1,
  autoplay_next INTEGER NOT NULL DEFAULT 1,
  country TEXT NOT NULL DEFAULT 'international',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS movies (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  category_id TEXT NOT NULL REFERENCES categories(id),
  title TEXT NOT NULL,
  i18n TEXT NOT NULL DEFAULT '{}',
  release_date TEXT,
  runtime_minutes INTEGER,
  country TEXT NOT NULL,
  original_language TEXT NOT NULL,
  content_rating TEXT,
  vote_average REAL NOT NULL DEFAULT 0,
  popularity INTEGER NOT NULL DEFAULT 0,
  subcategory TEXT,
  poster_url TEXT,
  backdrop_url TEXT,
  trailer_url TEXT,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published','draft')),
  source_provider TEXT NOT NULL DEFAULT 'fox-original',
  external_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_movies_category ON movies(category_id);
CREATE INDEX IF NOT EXISTS idx_movies_title ON movies(title COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_movies_popularity ON movies(popularity DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_movies_external ON movies(source_provider, external_id);

CREATE TABLE IF NOT EXISTS series (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  category_id TEXT NOT NULL REFERENCES categories(id),
  title TEXT NOT NULL,
  i18n TEXT NOT NULL DEFAULT '{}',
  first_air_date TEXT,
  last_air_date TEXT,
  country TEXT NOT NULL,
  original_language TEXT NOT NULL,
  content_rating TEXT,
  vote_average REAL NOT NULL DEFAULT 0,
  popularity INTEGER NOT NULL DEFAULT 0,
  subcategory TEXT,
  air_status TEXT NOT NULL DEFAULT 'ended',
  poster_url TEXT,
  backdrop_url TEXT,
  trailer_url TEXT,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published','draft')),
  source_provider TEXT NOT NULL DEFAULT 'fox-original',
  external_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_series_category ON series(category_id);
CREATE INDEX IF NOT EXISTS idx_series_title ON series(title COLLATE NOCASE);
CREATE UNIQUE INDEX IF NOT EXISTS idx_series_external ON series(source_provider, external_id);

CREATE TABLE IF NOT EXISTS seasons (
  id TEXT PRIMARY KEY,
  series_id TEXT NOT NULL REFERENCES series(id) ON DELETE CASCADE,
  season_number INTEGER NOT NULL,
  title_i18n TEXT NOT NULL DEFAULT '{}',
  overview_i18n TEXT NOT NULL DEFAULT '{}',
  release_date TEXT,
  poster_url TEXT,
  UNIQUE (series_id, season_number)
);

CREATE TABLE IF NOT EXISTS episodes (
  id TEXT PRIMARY KEY,
  series_id TEXT NOT NULL REFERENCES series(id) ON DELETE CASCADE,
  season_id TEXT NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  episode_number INTEGER NOT NULL,
  title_i18n TEXT NOT NULL DEFAULT '{}',
  overview_i18n TEXT NOT NULL DEFAULT '{}',
  runtime_minutes INTEGER,
  air_date TEXT,
  thumbnail_url TEXT
);
CREATE INDEX IF NOT EXISTS idx_episodes_series ON episodes(series_id);
CREATE INDEX IF NOT EXISTS idx_episodes_season ON episodes(season_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_episodes_unique ON episodes(season_id, episode_number);

CREATE TABLE IF NOT EXISTS video_sources (
  id TEXT PRIMARY KEY,
  media_type TEXT NOT NULL CHECK (media_type IN ('movie','episode')),
  movie_id TEXT REFERENCES movies(id) ON DELETE CASCADE,
  episode_id TEXT REFERENCES episodes(id) ON DELETE CASCADE,
  label TEXT,
  url TEXT NOT NULL,
  format TEXT NOT NULL DEFAULT 'mp4' CHECK (format IN ('mp4','hls')),
  quality TEXT NOT NULL DEFAULT '720p',
  audio_langs TEXT NOT NULL DEFAULT '[]',
  subtitle_langs TEXT NOT NULL DEFAULT '[]',
  is_demo INTEGER NOT NULL DEFAULT 0,
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sources_movie ON video_sources(movie_id);
CREATE INDEX IF NOT EXISTS idx_sources_episode ON video_sources(episode_id);

CREATE TABLE IF NOT EXISTS subtitles (
  id TEXT PRIMARY KEY,
  media_type TEXT NOT NULL CHECK (media_type IN ('movie','episode')),
  movie_id TEXT REFERENCES movies(id) ON DELETE CASCADE,
  episode_id TEXT REFERENCES episodes(id) ON DELETE CASCADE,
  lang TEXT NOT NULL,
  label TEXT NOT NULL,
  src TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_subtitles_movie ON subtitles(movie_id);
CREATE INDEX IF NOT EXISTS idx_subtitles_episode ON subtitles(episode_id);

CREATE TABLE IF NOT EXISTS people (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'actor',
  country TEXT,
  photo_url TEXT
);
CREATE INDEX IF NOT EXISTS idx_people_name ON people(name COLLATE NOCASE);

CREATE TABLE IF NOT EXISTS credits (
  id TEXT PRIMARY KEY,
  media_type TEXT NOT NULL CHECK (media_type IN ('movie','series')),
  movie_id TEXT,
  series_id TEXT,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  credit_role TEXT NOT NULL DEFAULT 'cast',
  character_name TEXT
);
CREATE INDEX IF NOT EXISTS idx_credits_movie ON credits(movie_id);
CREATE INDEX IF NOT EXISTS idx_credits_series ON credits(series_id);
CREATE INDEX IF NOT EXISTS idx_credits_person ON credits(person_id);

CREATE TABLE IF NOT EXISTS title_genres (
  id TEXT PRIMARY KEY,
  media_type TEXT NOT NULL CHECK (media_type IN ('movie','series')),
  movie_id TEXT,
  series_id TEXT,
  genre_id TEXT NOT NULL REFERENCES genres(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_title_genres_movie ON title_genres(movie_id);
CREATE INDEX IF NOT EXISTS idx_title_genres_series ON title_genres(series_id);

CREATE TABLE IF NOT EXISTS favorites (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  media_type TEXT NOT NULL CHECK (media_type IN ('movie','series')),
  movie_id TEXT,
  series_id TEXT,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_favorites_unique ON favorites(profile_id, media_type, COALESCE(movie_id,''), COALESCE(series_id,''));

CREATE TABLE IF NOT EXISTS watch_history (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  media_type TEXT NOT NULL CHECK (media_type IN ('movie','episode')),
  movie_id TEXT,
  series_id TEXT,
  episode_id TEXT,
  season_number INTEGER,
  episode_number INTEGER,
  position_seconds REAL NOT NULL DEFAULT 0,
  duration_seconds REAL NOT NULL DEFAULT 0,
  progress REAL NOT NULL DEFAULT 0,
  completed INTEGER NOT NULL DEFAULT 0,
  watched_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_history_unique ON watch_history(profile_id, media_type, COALESCE(movie_id,''), COALESCE(episode_id,''));
CREATE INDEX IF NOT EXISTS idx_history_profile ON watch_history(profile_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS featured_content (
  id TEXT PRIMARY KEY,
  media_type TEXT NOT NULL CHECK (media_type IN ('movie','series')),
  movie_id TEXT REFERENCES movies(id) ON DELETE CASCADE,
  series_id TEXT REFERENCES series(id) ON DELETE CASCADE,
  tagline_i18n TEXT NOT NULL DEFAULT '{}',
  badge TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS playlists (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS playlist_items (
  id TEXT PRIMARY KEY,
  playlist_id TEXT NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
  media_type TEXT NOT NULL CHECK (media_type IN ('movie','series')),
  movie_id TEXT,
  series_id TEXT,
  added_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS search_queries (
  id TEXT PRIMARY KEY,
  term TEXT NOT NULL,
  profile_id TEXT,
  results INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_search_queries_term ON search_queries(term COLLATE NOCASE);

CREATE TABLE IF NOT EXISTS synchronization_logs (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  action TEXT NOT NULL,
  status TEXT NOT NULL,
  items_imported INTEGER NOT NULL DEFAULT 0,
  items_updated INTEGER NOT NULL DEFAULT 0,
  items_skipped INTEGER NOT NULL DEFAULT 0,
  message TEXT,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  duration_ms INTEGER
);
`;

export class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code || null;
  }
}

/** Ouvre (et initialise si besoin) la base SQLite. */
export const DEFAULT_DB_FILE = process.env.FOX_DB_PATH || path.join(process.cwd(), 'data', 'fox-movie.sqlite');

export async function openDatabase(file = DEFAULT_DB_FILE) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let driver = null;
  let core = null; // { run, get, all, exec }
  let dbmod = null;

  if (process.versions.node && Number(process.versions.node.split('.')[0]) >= 22 && !process.env.FORCE_SQLJS) {
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(file);
    driver = 'node:sqlite';
    core = {
      run(sql, params = []) {
        const st = db.prepare(sql);
        const r = st.run(...params);
        return { changes: Number(r.changes || 0) };
      },
      get(sql, params = []) {
        const st = db.prepare(sql);
        return st.get(...params);
      },
      all(sql, params = []) {
        const st = db.prepare(sql);
        return st.all(...params);
      },
      exec(sql) {
        db.exec(sql);
      },
      close() {
        db.close();
      },
    };
  } else {
    const initSqlJs = require('sql.js');
    const distDir = path.join(path.dirname(require.resolve('sql.js')), '..', 'dist');
    const SQL = await initSqlJs({ locateFile: (f) => path.join(distDir, f) });
    const data = fs.existsSync(file) ? new Uint8Array(fs.readFileSync(file)) : null;
    const db = data && data.length ? new SQL.Database(data) : new SQL.Database();
    dbmod = db;
    driver = 'sql.js';
    let dirty = false;
    let timer = null;
    const persist = () => {
      if (!dirty || !dbmod) return;
      dirty = false;
      fs.writeFileSync(file, Buffer.from(dbmod.export()));
    };
    const schedule = () => {
      dirty = true;
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        try {
          persist();
        } catch (e) {
          console.error('persist error', e.message);
        }
      }, 250);
      timer.unref?.();
    };
    core = {
      run(sql, params = []) {
        const st = db.prepare(sql);
        try {
          st.run(params);
        } finally {
          st.free();
        }
        schedule();
        return { changes: db.getRowsModified() || 0 };
      },
      get(sql, params = []) {
        const st = db.prepare(sql);
        try {
          st.bind(params);
          return st.step() ? st.getAsObject() : undefined;
        } finally {
          st.free();
        }
      },
      all(sql, params = []) {
        const st = db.prepare(sql);
        const rows = [];
        try {
          st.bind(params);
          while (st.step()) rows.push(st.getAsObject());
        } finally {
          st.free();
        }
        return rows;
      },
      exec(sql) {
        db.exec(sql);
        schedule();
      },
      close() {
        if (timer) clearTimeout(timer);
        persist();
        dbmod?.close();
        dbmod = null;
      },
    };
  }

  const api = {
    driver,
    file,
    run: (sql, params) => core.run(sql, params),
    get: (sql, params) => core.get(sql, params),
    all: (sql, params) => core.all(sql, params),
    exec: (sql) => core.exec(sql),
    tx(fn) {
      core.exec('BEGIN');
      try {
        const out = fn();
        core.exec('COMMIT');
        return out;
      } catch (e) {
        try {
          core.exec('ROLLBACK');
        } catch {}
        throw e;
      }
    },
    close() {
      core.close();
    },
  };

  api.exec(SCHEMA);
  // Migration douce : colonnes ajoutées dans les versions ultérieures.
  ensureColumn(api, 'movies', 'subcategory', 'TEXT');
  ensureColumn(api, 'series', 'subcategory', 'TEXT');
  ensureColumn(api, 'profiles', 'country', "TEXT NOT NULL DEFAULT 'international'");

  const secret = api.get("SELECT value FROM meta WHERE key = 'auth_secret'");
  if (!secret) {
    api.run("INSERT INTO meta (key, value) VALUES ('auth_secret', ?)", [
      (await import('node:crypto')).randomBytes(48).toString('hex'),
    ]);
  }
  return api;
}

function ensureColumn(db, table, column, definition) {
  const cols = db.all(`PRAGMA table_info(${table})`);
  if (cols.length && !cols.some((c) => c.name === column)) {
    try {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    } catch {}
  }
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function nowIso() {
  return new Date().toISOString();
}

export function parseJson(value, fallback) {
  if (!value) return fallback;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}
