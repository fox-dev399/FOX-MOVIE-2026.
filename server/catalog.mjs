/**
 * FOX MOVIE — moteur de catalogue : sérialisation localisée, recherche,
 * recommandations, lecture (sources + pistes audio + sous-titres).
 * Aligné sur le schéma relationnel de server/db.mjs.
 */
import { parseJson, HttpError, uid, nowIso } from './db.mjs';

export const LANGS = ['fr', 'ht', 'en', 'es', 'pt', 'de', 'it', 'ar'];

export function pickLang(lang) {
  return LANGS.includes(lang) ? lang : 'fr';
}

/** i18n structuré : { title: {fr,...}, overview: {fr,...} } */
export function loc(i18n, lang, field, fallback = '') {
  if (!i18n) return fallback;
  const map = i18n[field];
  if (!map || typeof map !== 'object') return fallback;
  const l = pickLang(lang);
  return map[l] || map.fr || map.en || Object.values(map).find(Boolean) || fallback;
}

/** i18n plat : { fr: 'Action', en: 'Action', ... } */
export function locName(map, lang, fallback = '') {
  if (!map || typeof map !== 'object') return fallback;
  const l = pickLang(lang);
  return map[l] || map.fr || map.en || Object.values(map).find(Boolean) || fallback;
}

function i18nOf(row) {
  return parseJson(row.i18n || row.title_i18n || row.overview_i18n || '{}', {});
}

export function categoryOf(db, categoryId, lang) {
  const c = db.get('SELECT * FROM categories WHERE id = ?', [categoryId]);
  if (!c) return null;
  const name = parseJson(c.name_i18n, {});
  const desc = parseJson(c.description_i18n, {});
  return {
    id: c.id,
    slug: c.slug,
    name: locName(name, lang, c.slug),
    description: locName(desc, lang, ''),
    icon: c.icon,
    sortOrder: c.sort_order,
    kind: c.media_kind,
  };
}

export function allCategories(db, lang) {
  return db.all('SELECT * FROM categories ORDER BY sort_order ASC').map((c) => categoryOf(db, c.id, lang));
}

export function allGenres(db, lang) {
  return db.all('SELECT * FROM genres').map((g) => ({ id: g.id, slug: g.slug, name: locName(parseJson(g.name_i18n, {}), lang, g.slug) }));
}

export function allLanguages(db) {
  return db.all('SELECT * FROM languages ORDER BY ui_available DESC, name ASC').map((l) => ({
    code: l.code, name: l.name, nativeName: l.native_name, ui: !!l.ui_available, rtl: !!l.rtl,
  }));
}

function yearOf(date) {
  return date ? Number(String(date).slice(0, 4)) || null : null;
}

export function cardOf(db, kind, row, lang) {
  const i18n = i18nOf(row);
  const cat = categoryOf(db, row.category_id, lang);
  return {
    id: row.id,
    kind,
    slug: row.slug || row.id,
    title: loc(i18n, lang, 'title', row.title),
    originalTitle: row.title,
    overview: loc(i18n, lang, 'overview', ''),
    categorySlug: cat?.slug || '',
    categoryName: cat?.name || '',
    subcategory: row.subcategory || '',
    year: kind === 'movie' ? yearOf(row.release_date) : yearOf(row.first_air_date),
    rating: row.vote_average ?? null,
    popularity: row.popularity ?? 0,
    runtime: row.runtime_minutes ?? null,
    contentRating: row.content_rating || null,
    country: row.country || '',
    originalLanguage: row.original_language || '',
    poster: row.poster_url || `/api/img/poster/${kind}/${row.id}.svg?lang=${pickLang(lang)}`,
    backdrop: row.backdrop_url || `/api/img/backdrop/${kind}/${row.id}.svg?lang=${pickLang(lang)}`,
    source: row.source_provider ? { provider: row.source_provider, id: row.external_id || null } : null,
  };
}

export function genresOf(db, kind, id, lang) {
  const col = kind === 'movie' ? 'movie_id' : 'series_id';
  const rows = db.all(
    `SELECT g.* FROM genres g JOIN title_genres tg ON tg.genre_id = g.id WHERE tg.media_type = ? AND tg.${col} = ?`,
    [kind, id],
  );
  return rows.map((g) => ({ id: g.id, slug: g.slug, name: locName(parseJson(g.name_i18n, {}), lang, g.slug) })).sort((a, b) => a.name.localeCompare(b.name));
}

export function creditsOf(db, kind, id, limit = 30) {
  const col = kind === 'movie' ? 'movie_id' : 'series_id';
  const rows = db.all(
    `SELECT p.*, c.credit_role, c.character_name FROM credits c JOIN people p ON p.id = c.person_id WHERE c.media_type = ? AND c.${col} = ? ORDER BY CASE c.credit_role WHEN 'director' THEN 0 ELSE 1 END, p.name LIMIT ?`,
    [kind, id, limit],
  );
  return rows.map((r) => ({
    id: r.id, name: r.name, role: r.credit_role, character: r.character_name || null,
    image: r.photo_url || `/api/img/person/${r.id}.svg`,
  }));
}

export function subtitlesOf(db, mediaType, refId) {
  const col = mediaType === 'movie' ? 'movie_id' : 'episode_id';
  return db.all(`SELECT * FROM subtitles WHERE media_type = ? AND ${col} = ? ORDER BY is_default DESC, lang ASC`, [mediaType, refId]).map((s) => ({
    id: s.id, lang: s.lang, label: s.label, src: s.src, isDefault: !!s.is_default,
  }));
}

export function playbackOf(db, mediaType, refId) {
  const col = mediaType === 'movie' ? 'movie_id' : 'episode_id';
  const rows = db.all(`SELECT * FROM video_sources WHERE media_type = ? AND ${col} = ? ORDER BY is_default DESC, quality DESC`, [mediaType, refId]);
  const subs = subtitlesOf(db, mediaType, refId);
  const sources = rows.map((s) => ({
    id: s.id, label: s.label || s.quality, url: s.url, format: s.format, quality: s.quality,
    audioLangs: parseJson(s.audio_langs, []), subtitleLangs: parseJson(s.subtitle_langs, []),
    isDemo: !!s.is_demo, isDefault: !!s.is_default,
  }));
  const audioLangs = [...new Set(sources.flatMap((s) => s.audioLangs))];
  return { sources, subtitles: subs, audioLangs };
}

export function similarTitles(db, kind, row, lang, limit = 12) {
  const col = kind === 'movie' ? 'movie_id' : 'series_id';
  const table = kind === 'movie' ? 'movies' : 'series';
  const genreIds = db.all(`SELECT genre_id FROM title_genres WHERE media_type = ? AND ${col} = ?`, [kind, row.id]).map((r) => r.genre_id);
  const picked = [];
  const seen = new Set([row.id]);
  if (genreIds.length) {
    const ph = genreIds.map(() => '?').join(',');
    const byGenre = db.all(
      `SELECT t.id, COUNT(*) AS shared FROM title_genres tg JOIN ${table} t ON t.id = tg.${col} WHERE tg.media_type = ? AND tg.genre_id IN (${ph}) AND tg.${col} != ? AND t.status = 'published' GROUP BY t.id ORDER BY shared DESC, t.popularity DESC LIMIT ?`,
      [kind, ...genreIds, row.id, limit * 2],
    );
    for (const r of byGenre) { if (!seen.has(r.id)) { seen.add(r.id); picked.push(r.id); } }
  }
  if (picked.length < limit) {
    const byCat = db.all(`SELECT id FROM ${table} WHERE category_id = ? AND status = 'published' ORDER BY popularity DESC LIMIT ?`, [row.category_id, limit * 3]);
    for (const r of byCat) { if (!seen.has(r.id)) { seen.add(r.id); picked.push(r.id); } if (picked.length >= limit) break; }
  }
  return picked.slice(0, limit).map((id) => db.get(`SELECT * FROM ${table} WHERE id = ?`, [id])).filter(Boolean).map((r) => cardOf(db, kind, r, lang));
}

export function movieDetail(db, idOrSlug, lang) {
  const row = db.get("SELECT * FROM movies WHERE (id = ? OR slug = ?) AND status = 'published'", [idOrSlug, idOrSlug]);
  if (!row) throw new HttpError(404, 'Film introuvable.');
  const i18n = i18nOf(row);
  const playback = playbackOf(db, 'movie', row.id);
  return {
    ...cardOf(db, 'movie', row, lang),
    tagline: loc(i18n, lang, 'tagline', ''),
    releaseDate: row.release_date || null,
    durationMinutes: row.runtime_minutes || null,
    genres: genresOf(db, 'movie', row.id, lang),
    cast: creditsOf(db, 'movie', row.id),
    trailerUrl: row.trailer_url || null,
    ...playback,
    playbackTarget: { mediaType: 'movie', id: row.id },
    similar: similarTitles(db, 'movie', row, lang, 12),
    updatedAt: row.updated_at,
  };
}

export function episodeSummary(db, ep, lang) {
  const titleI18n = parseJson(ep.title_i18n, {});
  const overviewI18n = parseJson(ep.overview_i18n, {});
  const playback = playbackOf(db, 'episode', ep.id);
  return {
    id: ep.id,
    seriesId: ep.series_id,
    seasonId: ep.season_id,
    seasonNumber: ep.season_number ?? null,
    episodeNumber: ep.episode_number,
    title: locName(titleI18n, lang, ep.title_i18n ? '' : `Épisode ${ep.episode_number}`) || `Épisode ${ep.episode_number}`,
    overview: locName(overviewI18n, lang, ''),
    airDate: ep.air_date || null,
    runtime: ep.runtime_minutes || null,
    still: ep.thumbnail_url || `/api/img/still/${ep.id}.svg?lang=${pickLang(lang)}`,
    audioLangs: playback.audioLangs,
    subtitleLangs: playback.subtitles.map((s) => s.lang),
    hasVideo: playback.sources.length > 0,
  };
}

export function seriesDetail(db, idOrSlug, lang) {
  const row = db.get("SELECT * FROM series WHERE (id = ? OR slug = ?) AND status = 'published'", [idOrSlug, idOrSlug]);
  if (!row) throw new HttpError(404, 'Série introuvable.');
  const i18n = i18nOf(row);
  const seasons = db.all('SELECT * FROM seasons WHERE series_id = ? ORDER BY season_number ASC', [row.id]).map((s) => {
    const episodes = db.all('SELECT * FROM episodes WHERE season_id = ? ORDER BY episode_number ASC', [s.id]).map((e) => ({ ...episodeSummary(db, e, lang), seasonNumber: s.season_number }));
    return {
      id: s.id,
      seasonNumber: s.season_number,
      title: locName(parseJson(s.title_i18n, {}), lang, `Saison ${s.season_number}`),
      overview: locName(parseJson(s.overview_i18n, {}), lang, ''),
      poster: s.poster_url || null,
      airDate: s.release_date || null,
      episodes,
    };
  });
  const flat = seasons.flatMap((s) => s.episodes);
  const firstEpisode = flat.find((e) => e.hasVideo) || flat[0] || null;
  const audioLangs = [...new Set(flat.flatMap((e) => e.audioLangs))];
  const subtitleLangs = [...new Set(flat.flatMap((e) => e.subtitleLangs))];
  return {
    ...cardOf(db, 'series', row, lang),
    tagline: loc(i18n, lang, 'tagline', ''),
    airStatus: row.air_status || 'ended',
    firstAirDate: row.first_air_date || null,
    lastAirDate: row.last_air_date || null,
    genres: genresOf(db, 'series', row.id, lang),
    cast: creditsOf(db, 'series', row.id),
    trailerUrl: row.trailer_url || null,
    seasons,
    episodeCount: flat.length,
    seasonCount: seasons.length,
    audioLangs,
    subtitleLangs,
    firstEpisode,
    firstPlayback: firstEpisode ? playbackOf(db, 'episode', firstEpisode.id) : { sources: [], subtitles: [], audioLangs: [] },
    playbackTarget: firstEpisode ? { mediaType: 'episode', id: firstEpisode.id } : null,
    similar: similarTitles(db, 'series', row, lang, 12),
    updatedAt: row.updated_at,
  };
}

export function episodeDetail(db, id, lang) {
  const ep = db.get('SELECT * FROM episodes WHERE id = ?', [id]);
  if (!ep) throw new HttpError(404, 'Épisode introuvable.');
  const series = db.get('SELECT * FROM series WHERE id = ?', [ep.series_id]);
  if (!series) throw new HttpError(404, 'Série introuvable.');
  const list = db.all('SELECT * FROM episodes WHERE series_id = ? ORDER BY season_id ASC, episode_number ASC', [series.id]);
  const ordered = list.map((e) => {
    const s = db.get('SELECT season_number FROM seasons WHERE id = ?', [e.season_id]);
    return { ...e, season_number: s?.season_number ?? 1 };
  });
  const idx = ordered.findIndex((e) => e.id === ep.id);
  const prevEp = idx > 0 ? ordered[idx - 1] : null;
  const nextEp = idx >= 0 && idx < ordered.length - 1 ? ordered[idx + 1] : null;
  const playback = playbackOf(db, 'episode', ep.id);
  return {
    ...episodeSummary(db, { ...ep, season_number: ordered[idx]?.season_number ?? 1 }, lang),
    series: cardOf(db, 'series', series, lang),
    ...playback,
    prev: prevEp ? episodeSummary(db, prevEp, lang) : null,
    next: nextEp ? episodeSummary(db, nextEp, lang) : null,
    episodes: ordered.map((e) => episodeSummary(db, e, lang)),
  };
}

/* ---------------------------------- Listing --------------------------------- */

const SORTS = {
  popularity: 't.popularity DESC, t.vote_average DESC',
  rating: 't.vote_average DESC, t.popularity DESC',
  recent: 'COALESCE(t.release_date, t.first_air_date) DESC',
  title: 't.title ASC',
  added: 't.created_at DESC',
};

function buildWhere(kind, params, includeQ = true) {
  const table = kind === 'movie' ? 'movies' : 'series';
  void table;
  const where = ["t.status = 'published'"];
  const args = [];
  const col = kind === 'movie' ? 'movie_id' : 'series_id';
  const dateCol = kind === 'movie' ? 'release_date' : 'first_air_date';
  if (params.category) { where.push('t.category_id = ?'); args.push(params.category); }
  if (params.subcategory) { where.push('t.subcategory = ?'); args.push(params.subcategory); }
  if (params.genre) {
    where.push(`t.id IN (SELECT ${col} FROM title_genres WHERE media_type = ? AND genre_id = ?)`);
    args.push(kind, params.genre);
  }
  if (params.country) { where.push('t.country = ?'); args.push(params.country); }
  if (params.language) { where.push('t.original_language = ?'); args.push(params.language); }
  if (params.year) { where.push(`SUBSTR(t.${dateCol},1,4) = ?`); args.push(String(params.year)); }
  if (params.yearFrom) { where.push(`SUBSTR(t.${dateCol},1,4) >= ?`); args.push(String(params.yearFrom)); }
  if (params.yearTo) { where.push(`SUBSTR(t.${dateCol},1,4) <= ?`); args.push(String(params.yearTo)); }
  if (params.excludeId) { where.push('t.id != ?'); args.push(params.excludeId); }
  if (includeQ && params.q) {
    const like = `%${String(params.q).toLowerCase()}%`;
    where.push('(LOWER(t.title) LIKE ? OR LOWER(t.i18n) LIKE ?)');
    args.push(like, like);
  }
  return { where, args, table };
}

export function listTitles(db, params = {}) {
  const lang = pickLang(params.lang);
  const type = params.type === 'movie' ? 'movie' : params.type === 'series' ? 'series' : 'auto';
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = Math.min(60, Math.max(1, Number(params.pageSize) || 24));
  const sortKey = SORTS[params.sort] ? params.sort : 'popularity';
  const order = SORTS[sortKey];
  const kinds = type === 'auto' ? ['movie', 'series'] : [type];
  let rows = [];
  for (const kind of kinds) {
    const { where, args, table } = buildWhere(kind, params);
    const found = db.all(`SELECT t.* FROM ${table} t WHERE ${where.join(' AND ')} ORDER BY ${order}`, args);
    rows.push(...found.map((row) => ({ kind, row })));
  }
  if (kinds.length > 1) {
    const titleOf = (r) => loc(i18nOf(r.row), lang, 'title', r.row.title);
    const cmp = {
      popularity: (a, b) => (b.row.popularity || 0) - (a.row.popularity || 0) || (b.row.vote_average || 0) - (a.row.vote_average || 0),
      rating: (a, b) => (b.row.vote_average || 0) - (a.row.vote_average || 0) || (b.row.popularity || 0) - (a.row.popularity || 0),
      recent: (a, b) => String(b.row.release_date || b.row.first_air_date || '').localeCompare(String(a.row.release_date || a.row.first_air_date || '')),
      title: (a, b) => titleOf(a).localeCompare(titleOf(b)),
      added: (a, b) => String(b.row.created_at).localeCompare(String(a.row.created_at)),
    };
    rows.sort(cmp[sortKey]);
  }
  const total = rows.length;
  const items = rows.slice((page - 1) * pageSize, page * pageSize).map(({ kind, row }) => cardOf(db, kind, row, lang));
  return { items, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

export function featuredContent(db, lang) {
  const rows = db.all("SELECT * FROM featured_content WHERE active = 1 ORDER BY sort_order ASC");
  const out = [];
  for (const f of rows) {
    if (f.media_type === 'movie' && f.movie_id) {
      const row = db.get("SELECT * FROM movies WHERE id = ? AND status = 'published'", [f.movie_id]);
      if (row) out.push({
        ...cardOf(db, 'movie', row, lang),
        badge: f.badge || null,
        tagline: locName(parseJson(f.tagline_i18n, {}), lang, loc(i18nOf(row), lang, 'tagline', '')),
        genres: genresOf(db, 'movie', row.id, lang).slice(0, 3),
        featureId: f.id,
      });
    } else if (f.media_type === 'series' && f.series_id) {
      const row = db.get("SELECT * FROM series WHERE id = ? AND status = 'published'", [f.series_id]);
      if (row) out.push({
        ...cardOf(db, 'series', row, lang),
        badge: f.badge || null,
        tagline: locName(parseJson(f.tagline_i18n, {}), lang, loc(i18nOf(row), lang, 'tagline', '')),
        genres: genresOf(db, 'series', row.id, lang).slice(0, 3),
        featureId: f.id,
      });
    }
  }
  return out;
}

export function homeRails(db, lang) {
  const pick = (category, limit = 14, extra = {}) => listTitles(db, { category, lang, pageSize: limit, ...extra }).items;
  const rails = [
    { key: 'trending', items: listTitles(db, { lang, sort: 'popularity', pageSize: 14 }).items, layout: 'landscape' },
    { key: 'newReleases', items: listTitles(db, { lang, sort: 'recent', pageSize: 14 }).items, layout: 'poster' },
    { key: 'topRated', items: listTitles(db, { lang, sort: 'rating', pageSize: 14 }).items, layout: 'poster' },
    { key: 'dramas', items: pick('dramas'), layout: 'poster' },
    { key: 'animes', items: pick('animes'), layout: 'poster' },
    { key: 'series', items: pick('series'), layout: 'poster' },
    { key: 'films', items: pick('films'), layout: 'poster' },
    { key: 'animations', items: pick('animations'), layout: 'poster' },
    { key: 'documentaries', items: pick('documentaires', 12), layout: 'landscape' },
    { key: 'tv', items: pick('tv', 12), layout: 'landscape' },
  ];
  const editorialGenres = ['drama', 'scifi', 'action', 'romance', 'thriller', 'fantasy'];
  const genreSlug = editorialGenres[Math.floor(Date.now() / 600000) % editorialGenres.length];
  const genreRow = db.get('SELECT * FROM genres WHERE slug = ?', [genreSlug]);
  if (genreRow) {
    rails.push({ key: 'editorial', genre: { id: genreRow.id, slug: genreRow.slug, name: locName(parseJson(genreRow.name_i18n, {}), lang, genreRow.slug) }, items: pick(null, 14, { genre: genreRow.id, sort: 'rating' }), layout: 'poster' });
  }
  return rails.filter((r) => r.items.length > 0);
}

/* ----------------------------------- Search --------------------------------- */

export function displayCountry(code, lang) {
  if (!code) return '';
  if (code === 'international') return { fr: 'International', en: 'International', es: 'Internacional', pt: 'Internacional', de: 'International', it: 'Internazionale', ar: 'دولي', ht: 'Entènasyonal' }[pickLang(lang)];
  try {
    return new Intl.DisplayNames([pickLang(lang)], { type: 'region' }).of(code) || code;
  } catch {
    return code;
  }
}

export function countryOptions(db, lang) {
  const codes = db.all('SELECT DISTINCT country FROM movies UNION SELECT DISTINCT country FROM series').map((r) => r.country).filter(Boolean);
  return codes.map((code) => ({ code, name: displayCountry(code, lang) })).sort((a, b) => a.name.localeCompare(b.name));
}

function countryMatches(db, q, lang) {
  const needle = q.toLowerCase();
  const hits = [];
  for (const { code } of countryOptions(db, lang)) {
    if (code.toLowerCase() === needle || displayCountry(code, lang).toLowerCase().includes(needle)) { hits.push(code); continue; }
    for (const l of ['en', 'fr', 'es']) {
      const nm = (() => { try { return new Intl.DisplayNames([l], { type: 'region' }).of(code) || ''; } catch { return ''; } })();
      if (nm && nm.toLowerCase().includes(needle)) { hits.push(code); break; }
    }
  }
  return [...new Set(hits)];
}

function matchGenreIds(db, q) {
  const needle = q.toLowerCase();
  return db.all('SELECT * FROM genres').filter((g) => g.slug.includes(needle) || g.slug.replace(/-/g, ' ').includes(needle) || Object.values(parseJson(g.name_i18n, {})).some((v) => String(v).toLowerCase().includes(needle))).map((g) => g.id);
}

export function searchTitles(db, params = {}) {
  const lang = pickLang(params.lang);
  const q = String(params.q || '').trim().slice(0, 80);
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = Math.min(60, Math.max(1, Number(params.pageSize) || 24));
  const kindFilter = params.type === 'movie' || params.type === 'series' ? params.type : 'auto';
  const like = `%${q.toLowerCase()}%`;

  const countryHits = q ? countryMatches(db, q, lang) : [];
  const genreHits = q ? matchGenreIds(db, q) : [];
  const personHits = q ? db.all('SELECT id, name FROM people WHERE LOWER(name) LIKE ? LIMIT 20', [like]) : [];
  const personIds = personHits.map((p) => p.id);
  const yearHit = /^(19|20)\d{2}$/.test(q) ? q : null;

  const collect = (kind) => {
    const table = kind === 'movie' ? 'movies' : 'series';
    const col = kind === 'movie' ? 'movie_id' : 'series_id';
    const dateCol = kind === 'movie' ? 'release_date' : 'first_air_date';
    const where = ["t.status = 'published'"];
    const args = [];
    if (q) {
      const ors = ['LOWER(t.title) LIKE ?', 'LOWER(t.i18n) LIKE ?', 'LOWER(COALESCE(t.subcategory,\'\')) LIKE ?'];
      args.push(like, like, like);
      if (countryHits.length) { ors.push(`t.country IN (${countryHits.map(() => '?').join(',')})`); args.push(...countryHits); }
      if (genreHits.length) { ors.push(`t.id IN (SELECT ${col} FROM title_genres WHERE media_type = ? AND genre_id IN (${genreHits.map(() => '?').join(',')}))`); args.push(kind, ...genreHits); }
      if (personIds.length) { ors.push(`t.id IN (SELECT ${col} FROM credits WHERE media_type = ? AND person_id IN (${personIds.map(() => '?').join(',')}))`); args.push(kind, ...personIds); }
      if (yearHit) { ors.push(`SUBSTR(t.${dateCol},1,4) = ?`); args.push(yearHit); }
      where.push(`(${ors.join(' OR ')})`);
    }
    if (params.category) { where.push('t.category_id = ?'); args.push(params.category); }
    if (params.genre) { where.push(`t.id IN (SELECT ${col} FROM title_genres WHERE media_type = ? AND genre_id = ?)`); args.push(kind, params.genre); }
    if (params.country) { where.push('t.country = ?'); args.push(params.country); }
    if (params.language) { where.push('t.original_language = ?'); args.push(params.language); }
    if (params.year) { where.push(`SUBSTR(t.${dateCol},1,4) = ?`); args.push(String(params.year)); }
    if (params.yearFrom) { where.push(`SUBSTR(t.${dateCol},1,4) >= ?`); args.push(String(params.yearFrom)); }
    if (params.yearTo) { where.push(`SUBSTR(t.${dateCol},1,4) <= ?`); args.push(String(params.yearTo)); }
    if (params.person) { where.push(`t.id IN (SELECT ${col} FROM credits WHERE media_type = ? AND person_id = ?)`); args.push(kind, params.person); }
    return db.all(`SELECT t.* FROM ${table} t WHERE ${where.join(' AND ')} ORDER BY t.popularity DESC LIMIT 300`, args);
  };

  const movies = kindFilter === 'series' ? [] : collect('movie');
  const series = kindFilter === 'movie' ? [] : collect('series');
  const merged = [...movies.map((row) => ({ kind: 'movie', row })), ...series.map((row) => ({ kind: 'series', row }))];
  const sort = params.sort || 'popularity';
  const cmp = {
    popularity: (a, b) => (b.row.popularity || 0) - (a.row.popularity || 0),
    rating: (a, b) => (b.row.vote_average || 0) - (a.row.vote_average || 0),
    recent: (a, b) => String(b.row.release_date || b.row.first_air_date || '').localeCompare(String(a.row.release_date || a.row.first_air_date || '')),
  };
  merged.sort(cmp[sort] || cmp.popularity);
  const total = merged.length;
  const items = merged.slice((page - 1) * pageSize, page * pageSize).map(({ kind, row }) => cardOf(db, kind, row, lang));

  const people = personHits.slice(0, 8).map((p) => ({ id: p.id, name: p.name, image: `/api/img/person/${p.id}.svg` }));
  const genres = genreHits.slice(0, 8).map((id) => {
    const g = db.get('SELECT * FROM genres WHERE id = ?', [id]);
    return { id: g.id, slug: g.slug, name: locName(parseJson(g.name_i18n, {}), lang, g.slug) };
  });
  const categories = q ? allCategories(db, lang).filter((c) => c.name.toLowerCase().includes(q.toLowerCase()) || c.slug.includes(q.toLowerCase())) : [];
  const countries = countryHits.map((code) => ({ code, name: displayCountry(code, lang) }));

  return { q, items, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)), people, genres, categories, countries };
}

export function searchSuggestions(db, q, lang) {
  const needle = String(q || '').trim().toLowerCase().slice(0, 60);
  if (!needle) return [];
  const like = `%${needle}%`;
  const movies = db.all("SELECT id, slug, title, i18n FROM movies WHERE status = 'published' AND (LOWER(title) LIKE ? OR LOWER(i18n) LIKE ?) ORDER BY popularity DESC LIMIT 6", [like, like]);
  const series = db.all("SELECT id, slug, title, i18n FROM series WHERE status = 'published' AND (LOWER(title) LIKE ? OR LOWER(i18n) LIKE ?) ORDER BY popularity DESC LIMIT 6", [like, like]);
  const people = db.all('SELECT id, name FROM people WHERE LOWER(name) LIKE ? LIMIT 4', [like]);
  const genres = allGenres(db, lang).filter((g) => g.name.toLowerCase().includes(needle) || g.slug.includes(needle)).slice(0, 4);
  return [
    ...movies.map((m) => ({ type: 'title', kind: 'movie', id: m.id, slug: m.slug || m.id, label: loc(i18nOf(m), lang, 'title', m.title) })),
    ...series.map((m) => ({ type: 'title', kind: 'series', id: m.id, slug: m.slug || m.id, label: loc(i18nOf(m), lang, 'title', m.title) })),
    ...people.map((p) => ({ type: 'person', id: p.id, label: p.name })),
    ...genres.map((g) => ({ type: 'genre', slug: g.slug, label: g.name })),
  ].slice(0, 12);
}

export function popularSearches(db) {
  return db.all('SELECT term, COUNT(*) AS n, MAX(created_at) AS last FROM search_queries GROUP BY term ORDER BY n DESC, last DESC LIMIT 10').map((r) => r.term);
}

export function logSearch(db, term, profileId, results) {
  const t = String(term || '').trim().slice(0, 60);
  if (t.length < 2) return;
  db.run('INSERT INTO search_queries (id, term, profile_id, results, created_at) VALUES (?,?,?,?,?)', [uid('sq'), t, profileId || null, Number(results) || 0, nowIso()]);
}

/* ------------------------------- Recommandations ---------------------------- */

function titleGenres(db, kind, id) {
  const col = kind === 'movie' ? 'movie_id' : 'series_id';
  return db.all(`SELECT genre_id FROM title_genres WHERE media_type = ? AND ${col} = ?`, [kind, id]).map((g) => g.genre_id);
}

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
    for (const g of titleGenres(db, kind, id)) genreWeights[g] = (genreWeights[g] || 0) + weight;
    if (row.original_language) langWeights[row.original_language] = (langWeights[row.original_language] || 0) + weight;
    if (row.country) countryWeights[row.country] = (countryWeights[row.country] || 0) + weight;
  };
  // Les épisodes remontent à leur série
  for (const h of history) {
    if (h.movie_id) addTaste('movie', h.movie_id, 1);
    if (h.series_id) addTaste('series', h.series_id, 1);
  }
  for (const f of favorites) addTaste(f.media_type === 'movie' ? 'movie' : 'series', f.movie_id || f.series_id, 2);
  return { genreWeights, langWeights, countryWeights, seen, history, favorites, pref };
}

export function recommendForProfile(db, profileId, lang, limit = 14) {
  const taste = tasteProfile(db, profileId);
  const pref = taste.pref;
  if (pref) {
    if (pref.audio_lang) taste.langWeights[pref.audio_lang] = (taste.langWeights[pref.audio_lang] || 0) + 2;
    if (pref.country && pref.country !== 'international') taste.countryWeights[pref.country] = (taste.countryWeights[pref.country] || 0) + 1.5;
  }
  const candidates = [
    ...db.all("SELECT * FROM movies WHERE status = 'published' ORDER BY popularity DESC LIMIT 300").map((r) => ({ kind: 'movie', row: r })),
    ...db.all("SELECT * FROM series WHERE status = 'published' ORDER BY popularity DESC LIMIT 300").map((r) => ({ kind: 'series', row: r })),
  ];
  const scored = candidates.map(({ kind, row }) => {
    let score = (row.popularity || 0) / 20 + (row.vote_average || 0);
    for (const g of titleGenres(db, kind, row.id)) score += (taste.genreWeights[g] || 0) * 3;
    score += (taste.langWeights[row.original_language] || 0) * 2.5;
    score += (taste.countryWeights[row.country] || 0) * 2;
    if (taste.seen.has(`${kind}:${row.id}`)) score -= 60;
    return { kind, row, score };
  });
  scored.sort((a, b) => b.score - a.score || (b.row.vote_average || 0) - (a.row.vote_average || 0));
  return scored.slice(0, limit).map(({ kind, row }) => cardOf(db, kind, row, lang));
}

export function recommendationRails(db, profileId, lang, country) {
  const taste = tasteProfile(db, profileId);
  const rails = [];
  const forYou = recommendForProfile(db, profileId, lang, 14);
  if (forYou.length) rails.push({ key: 'forYou', items: forYou, layout: 'poster' });

  const last = taste.history[0];
  if (last) {
    const kind = last.movie_id ? 'movie' : 'series';
    const id = last.movie_id || last.series_id;
    const table = kind === 'movie' ? 'movies' : 'series';
    const seedRow = id ? db.get(`SELECT * FROM ${table} WHERE id = ? AND status = 'published'`, [id]) : null;
    if (seedRow) {
      const similar = similarTitles(db, kind, seedRow, lang, 16).filter((s) => !(taste.seen.has(`${s.kind}:${s.id}`) && s.id === seedRow.id));
      if (similar.length) rails.push({ key: 'becauseYouWatched', seed: cardOf(db, kind, seedRow, lang), items: similar.slice(0, 14), layout: 'poster' });
    }
  }

  const topGenre = Object.entries(taste.genreWeights).sort((a, b) => b[1] - a[1])[0]?.[0];
  const dramaRows = db.all("SELECT * FROM series WHERE category_id = 'dramas' AND status = 'published' ORDER BY popularity DESC LIMIT 24");
  if (dramaRows.length) {
    const sorted = topGenre ? [...dramaRows].sort((a, b) => Number(titleGenres(db, 'series', b.id).includes(topGenre)) - Number(titleGenres(db, 'series', a.id).includes(topGenre)) || (b.popularity || 0) - (a.popularity || 0)) : dramaRows;
    rails.push({ key: 'similarDramas', items: sorted.slice(0, 14).map((r) => cardOf(db, 'series', r, lang)), layout: 'poster' });
  }

  if (topGenre) {
    const g = db.get('SELECT * FROM genres WHERE id = ?', [topGenre]);
    const items = listTitles(db, { genre: topGenre, lang, pageSize: 14, sort: 'rating' }).items;
    if (g && items.length) rails.push({ key: 'moreLike', genre: { id: g.id, slug: g.slug, name: locName(parseJson(g.name_i18n, {}), lang, g.slug) }, items, layout: 'poster' });
  }

  const watchedCountries = Object.entries(taste.countryWeights).sort((a, b) => b[1] - a[1]);
  let trendCountry = country || watchedCountries[0]?.[0] || taste.pref?.country || null;
  let trending = [];
  if (trendCountry && trendCountry !== 'international') trending = listTitles(db, { country: trendCountry, lang, pageSize: 14, sort: 'popularity' }).items;
  if (trending.length < 6) { trendCountry = null; trending = listTitles(db, { lang, pageSize: 14, sort: 'popularity' }).items; }
  rails.push({ key: 'trendingInCountry', country: trendCountry, items: trending, layout: 'landscape' });
  return rails;
}
