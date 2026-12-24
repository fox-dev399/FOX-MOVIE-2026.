/**
 * FOX MOVIE — moteur de catalogue : sérialisation localisée, recherche,
 * recommandations, lecture (sources + pistes audio + sous-titres).
 */
import { parseJson, HttpError } from './db.mjs';

export const LANGS = ['fr', 'ht', 'en', 'es', 'pt', 'de', 'it', 'ar'];

export function pickLang(lang) {
  return LANGS.includes(lang) ? lang : 'fr';
}

export function loc(obj, lang, field, fallback = '') {
  if (!obj) return fallback;
  const map = obj[field];
  if (!map || typeof map !== 'object') return fallback;
  const l = pickLang(lang);
  return map[l] || map.fr || map.en || Object.values(map).find(Boolean) || fallback;
}

function localizeName(db, table, id, lang) {
  // languages table uses name_i18n JSON; genres uses name_i18n JSON
  const row = db.get(`SELECT * FROM ${table} WHERE id = ?`, [id]);
  if (!row) return { id, slug: '', name: id };
  return { id: row.id, slug: row.slug || row.code || row.id, name: loc(parseJson(row.name_i18n, {}), lang, 'name', row.code || row.id) };
}

export function genresOf(db, targetType, targetId, lang) {
  const rows = db.all(
    `SELECT g.* FROM genres g JOIN title_genres tg ON tg.genre_id = g.id WHERE tg.target_type = ? AND tg.target_id = ? ORDER BY g.sort`,
    [targetType, targetId],
  );
  return rows.map((g) => ({ id: g.id, slug: g.slug, name: loc(parseJson(g.name_i18n, {}), lang, 'name', g.slug) }));
}

function i18nOf(row) {
  return parseJson(row.i18n, {});
}

export function categoryOf(db, categoryId, lang) {
  const c = db.get('SELECT * FROM categories WHERE id = ?', [categoryId]);
  if (!c) return null;
  const i18n = parseJson(c.i18n, {});
  return {
    id: c.id,
    slug: c.slug,
    name: loc(i18n, lang, 'name', c.slug),
    description: loc(i18n, lang, 'description', ''),
    kind: c.kind,
  };
}

export function slugFor(kind, row) {
  return row.slug || row.id;
}

export function cardOf(db, kind, row, lang) {
  const i18n = i18nOf(row);
  const cat = categoryOf(db, row.category_id, lang);
  return {
    id: row.id,
    kind,
    slug: slugFor(kind, row),
    title: loc(i18n, lang, 'title', row.title),
    originalTitle: row.title,
    overview: loc(i18n, lang, 'overview', ''),
    categorySlug: cat?.slug || '',
    categoryName: cat?.name || '',
    subcategory: row.subcategory || '',
    year: row.year || (row.first_air_date ? Number(String(row.first_air_date).slice(0, 4)) : null),
    rating: row.rating ?? null,
    popularity: row.popularity ?? 0,
    runtime: row.runtime ?? null,
    country: row.country || '',
    originalLanguage: row.original_language || '',
    poster: row.poster_url || `/api/img/poster/${kind}/${row.id}.svg?lang=${pickLang(lang)}`,
    backdrop: row.backdrop_url || `/api/img/backdrop/${kind}/${row.id}.svg?lang=${pickLang(lang)}`,
    isKids: !!row.is_kids,
    source: row.source_provider ? { provider: row.source_provider, id: row.external_id } : null,
  };
}

export function posterUrl(db, kind, id, lang) {
  const table = kind === 'series' ? 'series' : 'movies';
  const row = db.get(`SELECT * FROM ${table} WHERE id = ? OR slug = ?`, [id, id]);
  if (!row) return null;
  return { row, kind, poster: row.poster_url, backdrop: row.backdrop_url };
}

export function photosOf(db, targetType, targetId, lang) {
  return db.all('SELECT id, url, position FROM movie_photos WHERE target_type = ? AND target_id = ? ORDER BY position', [targetType, targetId]).map((p) => ({ id: p.id, url: p.url }));
}

export function creditsOf(db, targetType, targetId, lang, limit = 30) {
  const rows = db.all(
    `SELECT p.*, c.role, c.character_name FROM credits c JOIN people p ON p.id = c.person_id WHERE c.target_type = ? AND c.target_id = ? LIMIT ?`,
    [targetType, targetId, limit],
  );
  return rows.map((r) => ({ id: r.id, name: r.name, role: r.role, character: r.character_name || null, image: r.image_url || `/api/img/person/${r.id}.svg` }));
}

export function subtitlesOf(db, sourceId, lang) {
  const rows = db.all('SELECT * FROM subtitles WHERE source_id = ? ORDER BY is_default DESC, language_code', [sourceId]);
  return rows.map((s) => ({ id: s.id, lang: s.language_code, label: s.label, src: s.src, isDefault: !!s.is_default }));
}

export function playbackOf(db, mediaType, ep, lang) {
  const targetType = mediaType === 'movie' ? 'movie' : 'episode';
  const targetId = ep.id;
  const rows = db.all(
    'SELECT * FROM video_sources WHERE target_type = ? AND target_id = ? AND is_active = 1 ORDER BY is_default DESC, sort_order ASC',
    [targetType, targetId],
  );
  const sources = rows.map((s) => ({
    id: s.id,
    label: s.label,
    url: s.url,
    format: s.format,
    quality: s.quality,
    audioLangs: parseJson(s.audio_langs, ['fr']),
    subtitleLangs: parseJson(s.subtitle_langs, []),
    isDemo: !!s.is_demo,
    provider: s.provider || '',
    subtitles: subtitlesOf(db, s.id, lang),
    tracks: parseJson(s.tracks, null),
  }));
  const audioLangs = [...new Set(sources.flatMap((s) => s.audioLangs))];
  return { sources, audioLangs };
}

export function movieDetail(db, idOrSlug, lang) {
  const row = db.get("SELECT * FROM movies WHERE (id = ? OR slug = ?) AND status = 'published'", [idOrSlug, idOrSlug]);
  if (!row) throw new HttpError(404, 'Film introuvable.');
  const card = cardOf(db, 'movie', row, lang);
  const i18n = i18nOf(row);
  const { sources, audioLangs } = playbackOf(db, 'movie', row, lang);
  const rating = row.rating ?? 0;
  const tagline = loc(i18n, lang, 'tagline', '');
  return {
    ...card,
    tagline,
    status: row.status,
    durationMinutes: row.runtime || null,
    genres: genresOf(db, 'movie', row.id, lang),
    cast: creditsOf(db, 'movie', row.id, lang),
    photos: photosOf(db, 'movie', row.id, lang),
    trailerUrl: row.trailer_url || null,
    sources,
    audioLangs,
    playbackTarget: { mediaType: 'movie', id: row.id },
    similar: similarTitles(db, 'movie', row, lang, 12),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function seasonRows(db, seriesId) {
  return db.all('SELECT * FROM seasons WHERE series_id = ? ORDER BY season_number ASC', [seriesId]);
}

export function episodeSummary(db, ep, lang) {
  const i18n = parseJson(ep.i18n, {});
  const sources = db.all('SELECT * FROM video_sources WHERE target_type = ? AND target_id = ? AND is_active = 1', ['episode', ep.id]);
  const audioLangs = [...new Set(sources.flatMap((s) => parseJson(s.audio_langs, [])))];
  const subLangs = [...new Set(sources.flatMap((s) => parseJson(s.subtitle_langs, [])))];
  return {
    id: ep.id,
    seriesId: ep.series_id,
    seasonNumber: ep.season_number,
    episodeNumber: ep.episode_number,
    title: loc(i18n, lang, 'title', ep.title || `Épisode ${ep.episode_number}`),
    overview: loc(i18n, lang, 'overview', ep.overview || ''),
    airDate: ep.air_date || null,
    runtime: ep.runtime || null,
    still: ep.still_url || `/api/img/still/${ep.id}.svg?lang=${pickLang(lang)}`,
    audioLangs,
    subtitleLangs: subLangs,
    hasVideo: sources.length > 0,
  };
}

export function seriesDetail(db, idOrSlug, lang) {
  const row = db.get("SELECT * FROM series WHERE (id = ? OR slug = ?) AND status = 'published'", [idOrSlug, idOrSlug]);
  if (!row) throw new HttpError(404, 'Série introuvable.');
  const card = cardOf(db, 'series', row, lang);
  const i18n = i18nOf(row);
  const seasons = seasonRows(db, row.id).map((s) => {
    const episodes = db.all('SELECT * FROM episodes WHERE season_id = ? ORDER BY episode_number ASC', [s.id]);
    return {
      id: s.id,
      seasonNumber: s.season_number,
      title: loc(parseJson(s.i18n, {}), lang, 'name', s.name || `Saison ${s.season_number}`),
      overview: s.overview || '',
      poster: s.poster_url || card.poster,
      airDate: s.air_date || null,
      episodes: episodes.map((e) => episodeSummary(db, e, lang)),
    };
  });
  const flat = seasons.flatMap((s) => s.episodes.map((e) => ({ ...e, seasonNumber: s.seasonNumber })));
  const firstEpisode = flat[0] || null;
  const audioLangs = [...new Set(flat.flatMap((e) => e.audioLangs))];
  const subtitleLangs = [...new Set(flat.flatMap((e) => e.subtitleLangs))];
  return {
    ...card,
    tagline: loc(i18n, lang, 'tagline', ''),
    statusOf: row.status_of || 'returning',
    firstAirDate: row.first_air_date || null,
    genres: genresOf(db, 'series', row.id, lang),
    cast: creditsOf(db, 'series', row.id, lang),
    photos: photosOf(db, 'series', row.id, lang),
    trailerUrl: row.trailer_url || null,
    seasons,
    episodeCount: flat.length,
    seasonCount: seasons.length,
    audioLangs,
    subtitleLangs,
    firstEpisode,
    playbackTarget: firstEpisode ? { mediaType: 'episode', id: firstEpisode.id } : null,
    similar: similarTitles(db, 'series', row, lang, 12),
    playback: firstEpisode ? playbackOf(db, 'episode', db.get('SELECT * FROM episodes WHERE id = ?', [firstEpisode.id]), lang) : { sources: [], audioLangs: [] },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function episodeDetail(db, id, lang) {
  const ep = db.get('SELECT * FROM episodes WHERE id = ?', [id]);
  if (!ep) throw new HttpError(404, 'Épisode introuvable.');
  const series = db.get('SELECT * FROM series WHERE id = ?', [ep.series_id]);
  if (!series) throw new HttpError(404, 'Série introuvable.');
  const list = db.all('SELECT * FROM episodes WHERE series_id = ? ORDER BY season_number ASC, episode_number ASC', [series.id]);
  const idx = list.findIndex((e) => e.id === ep.id);
  const prev = idx > 0 ? list[idx - 1] : null;
  const next = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;
  const { sources, audioLangs } = playbackOf(db, 'episode', ep, lang);
  return {
    ...episodeSummary(db, ep, lang),
    series: cardOf(db, 'series', series, lang),
    sources,
    audioLangs,
    prev: prev ? episodeSummary(db, prev, lang) : null,
    next: next ? episodeSummary(db, next, lang) : null,
    episodes: list.map((e) => episodeSummary(db, e, lang)),
  };
}

export function similarTitles(db, kind, row, lang, limit = 12) {
  const genreIds = db.all('SELECT genre_id FROM title_genres WHERE target_type = ? AND target_id = ?', [kind, row.id]).map((r) => r.genre_id);
  const table = kind === 'movie' ? 'movies' : 'series';
  let ids = [];
  if (genreIds.length) {
    const ph = genreIds.map(() => '?').join(',');
    ids = db.all(
      `SELECT DISTINCT tg.target_id FROM title_genres tg JOIN ${table} t ON t.id = tg.target_id WHERE tg.target_type = ? AND tg.genre_id IN (${ph}) AND tg.target_id != ? AND t.status = 'published' LIMIT ${limit * 2}`,
      [kind, ...genreIds, row.id],
    ).map((r) => r.target_id);
  }
  const sameCat = db.all(`SELECT id FROM ${table} WHERE category_id = ? AND id != ? AND status = 'published' ORDER BY popularity DESC LIMIT ${limit * 2}`, [row.category_id, row.id]).map((r) => r.id);
  const merged = [...new Set([...ids, ...sameCat])].slice(0, limit);
  return merged.map((id) => db.get(`SELECT * FROM ${table} WHERE id = ?`, [id])).filter(Boolean).map((r) => cardOf(db, kind, r, lang));
}

/* ---------------------------------- Listing --------------------------------- */

const SORTS = {
  popularity: 't.popularity DESC, t.rating DESC',
  rating: 't.rating DESC, t.popularity DESC',
  recent: 'COALESCE(t.year, 0) DESC, t.created_at DESC',
  title: 't.title ASC',
  added: 't.created_at DESC',
};

export function listTitles(db, params = {}) {
  const lang = pickLang(params.lang);
  const type = params.type === 'series' ? 'series' : params.type === 'movie' ? 'movie' : params.type === 'auto' ? 'auto' : null;
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = Math.min(60, Math.max(1, Number(params.pageSize) || 24));
  const sort = SORTS[params.sort] || SORTS.popularity;

  const buildFor = (kind) => {
    const table = kind === 'movie' ? 'movies' : 'series';
    const where = ["t.status = 'published'"];
    const args = [];
    if (params.category) {
      where.push('t.category_id = (SELECT id FROM categories WHERE slug = ?)');
      args.push(params.category);
    }
    if (params.subcategory) {
      where.push('t.subcategory = ?');
      args.push(params.subcategory);
    }
    if (params.genre) {
      where.push('t.id IN (SELECT target_id FROM title_genres WHERE target_type = ? AND genre_id = ?)');
      args.push(kind, params.genre);
    }
    if (params.country) {
      where.push('t.country = ?');
      args.push(params.country);
    }
    if (params.language) {
      where.push('t.original_language = ?');
      args.push(params.language);
    }
    if (params.year) {
      where.push('t.year = ?');
      args.push(Number(params.year));
    }
    if (params.yearFrom) {
      where.push('t.year >= ?');
      args.push(Number(params.yearFrom));
    }
    if (params.yearTo) {
      where.push('t.year <= ?');
      args.push(Number(params.yearTo));
    }
    if (params.kids === '1' || params.kids === true) {
      where.push('t.is_kids = 1');
    }
    if (params.q) {
      const like = `%${String(params.q).toLowerCase()}%`;
      where.push('(LOWER(t.title) LIKE ? OR LOWER(t.i18n) LIKE ?)');
      args.push(like, like);
    }
    const sql = `SELECT t.* FROM ${table} t WHERE ${where.join(' AND ')} ORDER BY ${sort}`;
    return { kind, sql, args };
  };

  const parts = type && type !== 'auto' ? [buildFor(type)] : [buildFor('movie'), buildFor('series')];
  for (const p of parts) {
    p.rows = db.all(p.sql, p.args);
  }
  let rows = parts.flatMap((p) => p.rows.map((r) => ({ kind: p.kind, row: r })));
  // Tri global pour type=auto (multi-espèces)
  if (parts.length > 1) {
    const cmp = {
      popularity: (a, b) => (b.row.popularity || 0) - (a.row.popularity || 0) || (b.row.rating || 0) - (a.row.rating || 0),
      rating: (a, b) => (b.row.rating || 0) - (a.row.rating || 0),
      recent: (a, b) => (b.row.year || 0) - (a.row.year || 0),
      title: (a, b) => loc(i18nOf(a.row), lang, 'title', a.row.title).localeCompare(loc(i18nOf(b.row), lang, 'title', b.row.title)),
      added: (a, b) => String(b.row.created_at).localeCompare(String(a.row.created_at)),
    };
    rows.sort(cmp[params.sort] || cmp.popularity);
  }
  const total = rows.length;
  const start = (page - 1) * pageSize;
  const items = rows.slice(start, start + pageSize).map(({ kind, row }) => cardOf(db, kind, row, lang));
  return { items, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

export function homeRails(db, lang, ctx) {
  const pick = (category, limit = 14, extra = {}) => listTitles(db, { category, lang, pageSize: limit, ...extra }).items;
  const rails = [];
  const trending = listTitles(db, { lang, sort: 'popularity', pageSize: 14 }).items;
  rails.push({ key: 'trending', items: trending, layout: 'landscape' });
  const newTitles = listTitles(db, { lang, sort: 'recent', pageSize: 14 }).items;
  rails.push({ key: 'newReleases', items: newTitles, layout: 'poster' });
  const topRated = listTitles(db, { lang, sort: 'rating', pageSize: 14 }).items;
  rails.push({ key: 'topRated', items: topRated, layout: 'poster' });
  rails.push({ key: 'dramas', items: pick('dramas', 14), layout: 'poster' });
  rails.push({ key: 'animes', items: pick('animes', 14), layout: 'poster' });
  rails.push({ key: 'series', items: pick('series', 14), layout: 'poster' });
  rails.push({ key: 'movies', items: pick('films', 14), layout: 'poster' });
  rails.push({ key: 'animations', items: pick('animations', 14), layout: 'poster' });
  rails.push({ key: 'documentaries', items: pick('documentaires', 12), layout: 'landscape' });
  rails.push({ key: 'tv', items: pick('tv', 12), layout: 'landscape' });
  // Boost genre doré : sélection "éditoriale"
  const genres = ['drama', 'sci-fi', 'action', 'romance', 'thriller', 'fantasy'];
  const g = genres[Math.floor(Date.now() / 60000) % genres.length];
  rails.push({ key: 'editorial', genre: g, items: listTitles(db, { genre: g, lang, pageSize: 14, sort: 'rating' }).items, layout: 'poster' });
  return rails.filter((r) => r.items.length > 0);
}

export function featuredContent(db, lang) {
  const rows = db.all(
    `SELECT f.*, m.id AS mv_id, m.slug AS mv_slug, m.title AS mv_title, m.poster_url AS mv_poster, m.backdrop_url AS mv_backdrop, m.rating AS mv_rating, m.runtime AS mv_runtime, m.country AS mv_country, m.i18n AS mv_i18n FROM featured_content f LEFT JOIN movies m ON f.media_type='movie' AND f.media_id = m.id WHERE f.is_active = 1 ORDER BY f.sort_order ASC`,
  );
  const out = [];
  for (const f of rows) {
    if (f.media_type === 'movie' && f.mv_id) {
      const row = db.get('SELECT * FROM movies WHERE id = ?', [f.media_id]);
      if (row && row.status === 'published') {
        out.push({ ...cardOf(db, 'movie', row, lang), badge: f.badge || null, sortOrder: f.sort_order, genres: genresOf(db, 'movie', row.id, lang).slice(0, 3) });
      }
    } else if (f.media_type === 'series') {
      const row = db.get('SELECT * FROM series WHERE id = ?', [f.media_id]);
      if (row && row.status === 'published') {
        out.push({ ...cardOf(db, 'series', row, lang), badge: f.badge || null, sortOrder: f.sort_order, genres: genresOf(db, 'series', row.id, lang).slice(0, 3) });
      }
    }
  }
  return out;
}

export function similarContent(db, row, lang, limit = 10) {
  return similarTitles(db, 'series', row, lang, limit);
}

/* ----------------------------------- Search --------------------------------- */

function countryMatches(db, q, lang) {
  const codes = db.all('SELECT DISTINCT country FROM movies UNION SELECT DISTINCT country FROM series').map((r) => r.country).filter(Boolean);
  const needle = q.toLowerCase();
  const hits = [];
  for (const code of codes) {
    if (code.toLowerCase() === needle || code.toLowerCase().includes(needle)) {
      hits.push(code);
      continue;
    }
    const disp = (n) => { try { return new Intl.DisplayNames([n], { type: 'region' }).of(code) || ''; } catch { return ''; } };
    for (const l of [lang, 'en', 'fr']) {
      const name = disp(l).toLowerCase();
      if (name && (name.includes(needle) || needle.includes(name))) {
        hits.push(code);
        break;
      }
    }
  }
  return [...new Set(hits)];
}

function matchGenreIds(db, q) {
  const needle = q.toLowerCase();
  return db.all('SELECT * FROM genres').filter((g) => {
    const i18n = parseJson(g.name_i18n, {});
    return g.slug.includes(needle) || Object.values(i18n).some((v) => String(v).toLowerCase().includes(needle)) || g.slug.replace(/-/g, ' ').includes(needle);
  }).map((g) => g.id);
}

function matchPersonIds(db, q) {
  const like = `%${q.toLowerCase()}%`;
  return db.all('SELECT id FROM people WHERE LOWER(name) LIKE ?', [like]).map((r) => r.id);
}

export function searchTitles(db, params = {}) {
  const lang = pickLang(params.lang);
  const q = String(params.q || '').trim();
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = Math.min(60, Math.max(1, Number(params.pageSize) || 24));
  const kindFilter = params.type === 'movie' || params.type === 'series' ? params.type : null;

  const hitsMovie = [] as Array<any>;
  const hitsSeries = [] as Array<any>;
  let result;

  if (q.length > 0 && q.length <= 80) {
    const like = `%${q.toLowerCase()}%`;
    const countryHits = countryMatches(db, q, lang);
    const genreHits = matchGenreIds(db, q);
    const personHits = matchPersonIds(db, q);
    const yearHit = /^(19|20)\d\d$/.test(q) ? Number(q) : null;

    const collect = (kind, table) => {
      const where = ["t.status = 'published'"];
      const args = [];
      const ors = [];
      ors.push('LOWER(t.title) LIKE ?');
      args.push(like);
      ors.push('LOWER(t.i18n) LIKE ?');
      args.push(like);
      ors.push('LOWER(t.subcategory) LIKE ?');
      args.push(like);
      if (countryHits.length) {
        ors.push(`t.country IN (${countryHits.map(() => '?').join(',')})`);
        args.push(...countryHits);
      }
      if (genreHits.length) {
        ors.push(`t.id IN (SELECT target_id FROM title_genres WHERE target_type = ? AND genre_id IN (${genreHits.map(() => '?').join(',')}))`);
        args.push(kind, ...genreHits);
      }
      if (personHits.length) {
        ors.push(`t.id IN (SELECT target_id FROM credits WHERE target_type = ? AND person_id IN (${personHits.map(() => '?').join(',')}))`);
        args.push(kind, ...personHits);
      }
      if (yearHit) {
        ors.push('t.year = ?');
        args.push(yearHit);
      }
      where.push(`(${ors.join(' OR ')})`);
      const extra = [];
      const extraArgs = [];
      for (const [k, col] of [['genre', 'genre'], ['country', 'country'], ['language', 'language'], ['year', 'year']]) {
        const v = params[k];
        if (v) {
          extra.push(k === 'genre' ? `t.id IN (SELECT target_id FROM title_genres WHERE target_type = ? AND genre_id = ?)` : `t.${k === 'language' ? 'original_language' : col} = ?`);
          if (k === 'genre') extraArgs.push(kind, v); else extraArgs.push(k === 'year' ? Number(v) : v);
        }
      }
      if (params.category) {
        extra.push('t.category_id = (SELECT id FROM categories WHERE slug = ?)');
        extraArgs.push(params.category);
      }
      if (extra.length) where.push(...extra);
      if (params.yearFrom) { where.push('t.year >= ?'); extraArgs.push(Number(params.yearFrom)); }
      if (params.yearTo) { where.push('t.year <= ?'); extraArgs.push(Number(params.yearTo)); }
      const rows = db.all(`SELECT t.* FROM ${table} t WHERE ${where.join(' AND ')} ORDER BY t.popularity DESC LIMIT 200`, [...args, ...extraArgs]);
      return rows;
    };

    const movies = kindFilter === 'series' ? [] : collect('movie', 'movies');
    const series = kindFilter === 'movie' ? [] : collect('series', 'series');
    hitsMovie.push(...movies);
    hitsSeries.push(...series);
    // On intègre aussi les personnes / pays / genres comme résultats enrichis pour "recherche acteurs/pays/genres"
    const people = db.all('SELECT * FROM people WHERE LOWER(name) LIKE ? LIMIT 8', [like]).map((p) => ({ id: p.id, name: p.name, image: p.image_url || `/api/img/person/${p.id}.svg` }));
    const genreRows = db.all('SELECT * FROM genres').filter((g) => {
      const i18n = parseJson(g.name_i18n, {});
      return g.slug.includes(q.toLowerCase()) || Object.values(i18n).some((v) => String(v).toLowerCase().includes(q.toLowerCase()));
    }).slice(0, 8).map((g) => ({ id: g.id, slug: g.slug, name: loc(parseJson(g.name_i18n, {}), lang, 'name', g.slug) }));
    const cats = db.all('SELECT * FROM categories').map((c) => ({ ...categoryOf(db, c.id, lang), kind: c.kind })).filter((c) => c && (c.name.toLowerCase().includes(q.toLowerCase()) || c.slug.includes(q.toLowerCase())));
    const countries = [...new Set([...countryMatches(db, q, lang)])].map((code) => ({ code, name: displayCountry(code, lang) }));
    result = { people, genres: genreRows, categories: cats, countries, matchedGenres: genreHits };
  } else {
    // Recherche vide → filtre avancé par chips
    const listM = listTitles(db, { ...params, type: 'movie', pageSize: 60, page: 1 });
    const listS = listTitles(db, { ...params, type: 'series', pageSize: 60, page: 1 });
    hitsMovie.push(...listM.items.map((i) => db.get('SELECT * FROM movies WHERE id = ?', [i.id])));
    hitsSeries.push(...listS.items.map((i) => db.get('SELECT * FROM series WHERE id = ?', [i.id])));
    result = { people: [], genres: [], categories: [], countries: [], matchedGenres: [] };
  }

  const merged = [
    ...hitsMovie.map((r) => ({ kind: 'movie', row: r })),
    ...hitsSeries.map((r) => ({ kind: 'series', row: r })),
  ];
  const sort = params.sort || 'popularity';
  const cmp = {
    popularity: (a, b) => (b.row.popularity || 0) - (a.row.popularity || 0),
    rating: (a, b) => (b.row.rating || 0) - (a.row.rating || 0),
    recent: (a, b) => (b.row.year || 0) - (a.row.year || 0),
  };
  merged.sort(cmp[sort] || cmp.popularity);
  const total = merged.length;
  const items = merged.slice((page - 1) * pageSize, page * pageSize).map(({ kind, row }) => cardOf(db, kind, row, lang));
  return { q, items, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)), ...result };
}

export function displayCountry(code, lang) {
  if (!code) return '';
  if (code === 'international') return { fr: 'International', en: 'International', es: 'Internacional', pt: 'Internacional', de: 'International', it: 'Internazionale', ar: 'دولي', ht: 'Entènasyonal' }[pickLang(lang)];
  try {
    return new Intl.DisplayNames([pickLang(lang)], { type: 'region' }).of(code) || code;
  } catch {
    return code;
  }
}

export function searchSuggestions(db, q, lang) {
  const needle = String(q || '').trim().toLowerCase();
  if (!needle) return [];
  const like = `%${needle}%`;
  const movies = db.all("SELECT id, slug, title, i18n FROM movies WHERE status='published' AND LOWER(i18n) LIKE ? ORDER BY popularity DESC LIMIT 6", [like]);
  const series = db.all("SELECT id, slug, title, i18n FROM series WHERE status='published' AND LOWER(i18n) LIKE ? ORDER BY popularity DESC LIMIT 6", [like]);
  const people = db.all('SELECT id, name FROM people WHERE LOWER(name) LIKE ? LIMIT 4', [like]);
  const genres = db.all('SELECT id, slug, name_i18n FROM genres').filter((g) => Object.values(parseJson(g.name_i18n, {})).some((v) => String(v).toLowerCase().includes(needle))).slice(0, 4);
  return [
    ...movies.map((m) => ({ type: 'title', kind: 'movie', id: m.id, slug: m.slug || m.id, label: loc(i18nOf(m), lang, 'title', m.title), sub: 'Film' })),
    ...series.map((m) => ({ type: 'title', kind: 'series', id: m.id, slug: m.slug || m.id, label: loc(i18nOf(m), lang, 'title', m.title), sub: 'Série' })),
    ...people.map((p) => ({ type: 'person', id: p.id, label: p.name, sub: 'Artiste' })),
    ...genres.map((g) => ({ type: 'genre', id: g.id, slug: g.slug, label: loc(parseJson(g.name_i18n, {}), lang, 'name', g.slug), sub: 'Genre' })),
  ].slice(0, 12);
}

export function popularSearches(db) {
  const rows = db.all('SELECT term, COUNT(*) AS n, MAX(created_at) AS last FROM search_queries GROUP BY term ORDER BY n DESC, last DESC LIMIT 10');
  return rows.map((r) => r.term);
}

export function logSearch(db, term, profileId) {
  const t = String(term || '').trim().slice(0, 60);
  if (t.length < 2) return;
  db.run('INSERT INTO search_queries (id, term, profile_id, created_at) VALUES (?,?,?,?)', [`sq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, t, profileId || null, new Date().toISOString()]);
}

/* ------------------------------- Recommandations ---------------------------- */

export function tasteProfile(db, profileId) {
  const history = db.all('SELECT * FROM watch_history WHERE profile_id = ? ORDER BY updated_at DESC LIMIT 40', [profileId]);
  const favorites = db.all('SELECT * FROM favorites WHERE profile_id = ? ORDER BY created_at DESC LIMIT 30', [profileId]);
  const pref = db.get('SELECT * FROM user_preferences WHERE profile_id = ?', [profileId]);
  const genreWeights = {};
  const langWeights = {};
  const countryWeights = {};
  const seen = new Set();
  const addTaste = (kind, id, weight) => {
    const table = kind === 'movie' ? 'movies' : 'series';
    const row = db.get(`SELECT * FROM ${table} WHERE id = ?`, [id]);
    if (!row) return;
    seen.add(`${kind}:${id}`);
    for (const g of db.all('SELECT genre_id FROM title_genres WHERE target_type = ? AND target_id = ?', [kind, id])) {
      genreWeights[g.genre_id] = (genreWeights[g.genre_id] || 0) + weight;
    }
    if (row.original_language) langWeights[row.original_language] = (langWeights[row.original_language] || 0) + weight;
    if (row.country) countryWeights[row.country] = (countryWeights[row.country] || 0) + weight;
  };
  for (const h of history) {
    if (h.media_type === 'movie') addTaste('movie', h.movie_id, 1);
    else if (h.series_id) addTaste('series', h.series_id, 1);
  }
  for (const f of favorites) addTaste(f.media_type, f.media_id, 2);
  return { genreWeights, langWeights, countryWeights, seen, history, favorites, pref };
}

export function recommendForProfile(db, profileId, lang, limit = 14) {
  const taste = tasteProfile(db, profileId);
  const pref = taste.pref;
  if (pref) {
    for (const l of [pref.audio_lang]) if (l) taste.langWeights[l] = (taste.langWeights[l] || 0) + 2;
  }
  const candidates = [
    ...db.all("SELECT * FROM movies WHERE status='published' ORDER BY popularity DESC LIMIT 300").map((r) => ({ kind: 'movie', row: r })),
    ...db.all("SELECT * FROM series WHERE status='published' ORDER BY popularity DESC LIMIT 300").map((r) => ({ kind: 'series', row: r })),
  ];
  const scored = candidates.map(({ kind, row }) => {
    const genres = db.all('SELECT genre_id FROM title_genres WHERE target_type = ? AND target_id = ?', [kind, row.id]).map((g) => g.genre_id);
    let score = (row.popularity || 0) / 20 + (row.rating || 0);
    for (const g of genres) score += (taste.genreWeights[g] || 0) * 3;
    score += (taste.langWeights[row.original_language] || 0) * 2.5;
    score += (taste.countryWeights[row.country] || 0) * 2;
    if (taste.seen.has(`${kind}:${row.id}`)) score -= 30;
    return { kind, row, score, genres };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(({ kind, row }) => cardOf(db, kind, row, lang));
}

export function recommendationRails(db, profileId, lang, country) {
  const taste = tasteProfile(db, profileId);
  const rails = [];
  const forYou = recommendForProfile(db, profileId, lang, 14);
  if (forYou.length) rails.push({ key: 'forYou', items: forYou, layout: 'poster' });

  // Parce que vous avez regardé
  const last = taste.history[0];
  if (last) {
    let seedKind = null;
    let seedRow = null;
    if (last.media_type === 'movie' && last.movie_id) { seedKind = 'movie'; seedRow = db.get('SELECT * FROM movies WHERE id = ?', [last.movie_id]); }
    else if (last.series_id) { seedKind = 'series'; seedRow = db.get('SELECT * FROM series WHERE id = ?', [last.series_id]); }
    if (seedRow && seedKind) {
      const similar = similarTitles(db, seedKind, seedRow, lang, 16).filter((s) => !taste.seen.has(`${s.kind}:${s.id}`) || s.kind !== seedKind || s.id !== seedRow.id);
      if (similar.length) rails.push({ key: 'becauseYouWatched', seed: cardOf(db, seedKind, seedRow, lang), items: similar.slice(0, 14), layout: 'poster' });
    }
  }

  // Dramas similaire
  const topGenre = Object.entries(taste.genreWeights).sort((a, b) => b[1] - a[1])[0]?.[0];
  const dramas = db.all("SELECT id FROM series WHERE category_id = 'dramas' AND status='published' ORDER BY popularity DESC LIMIT 20").map((r) => db.get('SELECT * FROM series WHERE id = ?', [r.id]));
  if (dramas.length) {
    const sorted = topGenre
      ? dramas.sort((a, b) => {
          const sa = db.all('SELECT genre_id FROM title_genres WHERE target_type = ? AND target_id = ?', ['series', a.id]).some((g) => g.genre_id === topGenre) ? 1 : 0;
          const sb = db.all('SELECT genre_id FROM title_genres WHERE target_type = ? AND target_id = ?', ['series', b.id]).some((g) => g.genre_id === topGenre) ? 1 : 0;
          return sb - sa || (b.popularity || 0) - (a.popularity || 0);
        })
      : dramas;
    rails.push({ key: 'similarDramas', items: sorted.slice(0, 14).map((r) => cardOf(db, 'series', r, lang)), layout: 'poster' });
  }

  // Plus de contenus similaires (genre dominant)
  if (topGenre) {
    const items = listTitles(db, { genre: topGenre, lang, pageSize: 14, sort: 'rating' }).items;
    if (items.length) rails.push({ key: 'moreLike', genre: topGenre, items, layout: 'poster' });
  }

  // Tendances dans votre pays
  const watchedCountries = Object.entries(taste.countryWeights).sort((a, b) => b[1] - a[1]);
  const targetCountry = country || watchedCountries[0]?.[0] || taste.pref?.country || null;
  let trending;
  let trendCountry = targetCountry;
  if (targetCountry && targetCountry !== 'international') {
    trending = listTitles(db, { country: targetCountry, lang, pageSize: 14, sort: 'popularity' }).items;
  } else trending = [];
  if (trending.length < 6) {
    trendCountry = null;
    trending = listTitles(db, { lang, pageSize: 14, sort: 'popularity' }).items;
  }
  rails.push({ key: 'trendingInCountry', country: trendCountry, items: trending, layout: 'landscape' });
  return rails;
}
