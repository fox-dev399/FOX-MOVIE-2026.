/**
 * FOX MOVIE — adaptateur d'importation des métadonnées internationales.
 *
 * Fournisseurs réels (requêtes HTTP effectuées au moment de l'import) :
 *   - TVMaze  (https://api.tvmaze.com)           séries, saisons, épisodes, distribution
 *   - AniList (https://graphql.anilist.co)       animés, dramas asiatiques, staff, studios
 *   - TMDB    (https://api.themoviedb.org/3)     films & séries (nécessite TMDB_API_KEY)
 *
 * Règles : respect des conditions d'utilisation (User-Agent identifiable, throttling),
 * détection des doublons par (source_provider, external_id), et conservation du fait
 * que la disponibilité des métadonnées ne vaut PAS droit de diffusion vidéo :
 * aucun flux vidéo n'est importé, seules des métadonnées et affiches le sont.
 */
import crypto from 'node:crypto';
import { uid, nowIso, HttpError, parseJson } from './db.mjs';

const UA = 'FOXMovie/2.0 (metadata importer; contact: admin@foxmovie.app)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function slugify(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'title';
}

async function fetchJson(url, opts = {}, attempt = 1) {
  let res;
  try {
    res = await fetch(url, { ...opts, headers: { 'User-Agent': UA, Accept: 'application/json', ...(opts.headers || {}) }, signal: AbortSignal.timeout(12000) });
  } catch (e) {
    if (attempt < 2) { await sleep(400); return fetchJson(url, opts, attempt + 1); }
    throw new HttpError(502, `Métadonnées indisponibles (${new URL(url).hostname}) : ${e.message}`);
  }
  if (res.status === 429) {
    if (attempt < 3) { await sleep(1200 * attempt); return fetchJson(url, opts, attempt + 1); }
    throw new HttpError(429, 'Limite de requêtes du fournisseur atteinte — réessayez plus tard.');
  }
  if (!res.ok) throw new HttpError(502, `Le fournisseur a répondu ${res.status} (${new URL(url).hostname}).`);
  return res.json();
}

function stableId(prefix, value) {
  return `${prefix}_${crypto.createHash('sha1').update(String(value)).digest('hex').slice(0, 12)}`;
}

function splitGenres(names) {
  return [...new Set(names.flatMap((n) => String(n || '').split(/[|,]/)).map((s) => s.trim()).filter(Boolean))];
}

function composeOverview(...parts) {
  return parts.filter(Boolean).join('\n\n').replace(/\s+\n/g, '\n').trim();
}

function stripHtml(html) {
  return html ? String(html).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : '';
}

/* ------------------------------- Upsert catalogue --------------------------- */

export function createUpserter(db) {
  const now = nowIso();
  const genreBySlug = new Map(db.all('SELECT * FROM genres').map((g) => [g.slug, g]));
  const genreAliases = {
    action: 'action', adventure: 'aventure', 'science-fiction': 'scifi', 'sci-fi': 'scifi', 'science fiction': 'scifi',
    'sci fi': 'scifi', comedy: 'comedie', drama: 'drama', romance: 'romance', thriller: 'thriller', fantasy: 'fantasy',
    mystery: 'mystere', horror: 'horreur', documentary: 'documentaire', animation: 'animation', crime: 'thriller',
    musical: 'comedie', music: 'fantasy', family: 'famille', 'family movies': 'famille', 'slice of life': 'tranche-de-vie',
    'historical': 'historique', history: 'historique', superhero: 'action', military: 'action', war: 'action',
    'post-apocalyptic': 'scifi', supernatural: 'fantasy', 'school': 'tranche-de-vie', 'sports': 'action', 'drama ': 'drama',
  };

  const resolveGenre = (name) => {
    const slug = slugify(name);
    if (genreBySlug.has(slug)) return genreBySlug.get(slug).id;
    const mapped = genreAliases[String(name).toLowerCase()];
    if (mapped && genreBySlug.has(mapped)) return genreBySlug.get(mapped).id;
    return null;
  };

  const ensureCategory = (categoryId) => {
    if (!db.get('SELECT id FROM categories WHERE id = ?', [categoryId])) return db.get('SELECT id FROM categories WHERE slug = ?', [categoryId])?.id || 'films';
    return categoryId;
  };

  const uniqueSlug = (table, base, id) => {
    let slug = base;
    let n = 1;
    while (db.get(`SELECT id FROM ${table} WHERE slug = ? AND id != ?`, [slug, id])) slug = `${base}-${++n}`;
    return slug;
  };

  const ensurePerson = (name, role = 'actor') => {
    const clean = String(name || '').trim();
    if (!clean) return null;
    let row = db.get('SELECT * FROM people WHERE LOWER(name) = ?', [clean.toLowerCase()]);
    if (!row) {
      const id = `pe_${crypto.createHash('sha1').update(clean.toLowerCase()).digest('hex').slice(0, 12)}`;
      db.run('INSERT INTO people (id, name, role) VALUES (?,?,?)', [id, clean, role]);
      row = { id, name: clean, role };
    }
    return row.id;
  };

  const linkGenres = (mediaType, refId, names) => {
    const col = mediaType === 'movie' ? 'movie_id' : 'series_id';
    for (const name of splitGenres(names)) {
      const gid = resolveGenre(name);
      if (!gid) continue;
      const exists = db.get(`SELECT id FROM title_genres WHERE media_type = ? AND ${col} = ? AND genre_id = ?`, [mediaType, refId, gid]);
      if (!exists) db.run('INSERT INTO title_genres (id, media_type, movie_id, series_id, genre_id) VALUES (?,?,?,?,?)', [uid('tg'), mediaType, mediaType === 'movie' ? refId : null, mediaType === 'series' ? refId : null, gid]);
    }
  };

  const linkCredits = (mediaType, refId, list) => {
    const col = mediaType === 'movie' ? 'movie_id' : 'series_id';
    for (const { name, role, character } of list) {
      const pid = ensurePerson(name, role);
      if (!pid) continue;
      const exists = db.get(`SELECT id FROM credits WHERE media_type = ? AND ${col} = ? AND person_id = ? AND credit_role = ?`, [mediaType, refId, pid, role]);
      if (!exists) db.run('INSERT INTO credits (id, media_type, movie_id, series_id, person_id, credit_role, character_name) VALUES (?,?,?,?,?,?,?)', [
        uid('cr'), mediaType, mediaType === 'movie' ? refId : null, mediaType === 'series' ? refId : null, pid, role, character || null,
      ]);
    }
  };

  const findByExternal = (table, provider, externalId) => db.get(`SELECT * FROM ${table} WHERE source_provider = ? AND external_id = ?`, [provider, String(externalId)]);
  const findByTitle = (table, title) => db.get(`SELECT * FROM ${table} WHERE LOWER(title) = ?`, [String(title || '').trim().toLowerCase()]);

  const upsertMovie = (payload) => {
    const { provider, externalId, title, categoryId = 'films', subcategory, overview, releaseDate, runtime, country = 'international', originalLanguage = 'en', rating = 0, popularity = 40, genres = [], cast = [], posterUrl, backdropUrl, i18n = {}, status = 'published' } = payload;
    let row = findByExternal('movies', provider, externalId);
    let dedupe = 'updated';
    if (!row) {
      const byTitle = findByTitle('movies', title);
      if (byTitle && byTitle.country === country) { row = byTitle; dedupe = 'merged-title'; }
    }
    const fullI18n = JSON.stringify({ title: { fr: title, en: title, ...(i18n.title || {}) }, overview: { fr: overview || '', en: overview || '', ...(i18n.overview || {}) } });
    try {
      if (row) {
        db.run(
          `UPDATE movies SET category_id=?, subcategory=?, i18n=?, release_date=COALESCE(?, release_date), runtime_minutes=COALESCE(?, runtime_minutes), country=?, original_language=?, vote_average=?, popularity=?, poster_url=COALESCE(?, poster_url), backdrop_url=COALESCE(?, backdrop_url), source_provider=?, external_id=COALESCE(?, external_id), status=?, updated_at=? WHERE id=?`,
          [ensureCategory(categoryId), subcategory || row.subcategory, fullI18n, releaseDate || null, runtime || null, country, originalLanguage, rating, popularity, posterUrl || null, backdropUrl || null, provider, String(externalId), status, now, row.id],
        );
      } else {
        const id = stableId('mv', `${provider}:${externalId}`);
        const slug = uniqueSlug('movies', `${slugify(title)}-${String(externalId).slice(-4)}`, id);
        db.run(
          `INSERT INTO movies (id, slug, category_id, title, i18n, release_date, runtime_minutes, country, original_language, vote_average, popularity, subcategory, poster_url, backdrop_url, status, source_provider, external_id, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          [id, slug, ensureCategory(categoryId), title, fullI18n, releaseDate || null, runtime || null, country, originalLanguage, rating, popularity, subcategory || null, posterUrl || null, backdropUrl || null, status, provider, String(externalId), now, now],
        );
        row = db.get('SELECT * FROM movies WHERE id = ?', [id]);
        dedupe = 'inserted';
      }
    } catch (e) {
      throw new HttpError(500, `Échec d'enregistrement du film « ${title} » : ${e.message}`);
    }
    linkGenres('movie', row.id, genres);
    linkCredits('movie', row.id, cast);
    return { kind: 'movie', id: row.id, title, dedupe };
  };

  const upsertSeries = (payload) => {
    const { provider, externalId, title, categoryId = 'series', subcategory, overview, firstAirDate, lastAirDate, country = 'international', originalLanguage = 'en', rating = 0, popularity = 40, genres = [], cast = [], posterUrl, backdropUrl, airStatus = 'ended', status = 'published', seasons = [], i18n = {} } = payload;
    let row = findByExternal('series', provider, externalId);
    let dedupe = 'updated';
    if (!row) {
      const byTitle = findByTitle('series', title);
      if (byTitle && byTitle.country === country) { row = byTitle; dedupe = 'merged-title'; }
    }
    const fullI18n = JSON.stringify({ title: { fr: title, en: title, ...(i18n.title || {}) }, overview: { fr: overview || '', en: overview || '', ...(i18n.overview || {}) } });
    if (row) {
      db.run(
        `UPDATE series SET category_id=?, subcategory=?, i18n=?, first_air_date=COALESCE(?, first_air_date), last_air_date=COALESCE(?, last_air_date), country=?, original_language=?, vote_average=?, popularity=?, poster_url=COALESCE(?, poster_url), backdrop_url=COALESCE(?, backdrop_url), air_status=?, source_provider=?, external_id=COALESCE(?, external_id), status=?, updated_at=? WHERE id=?`,
        [ensureCategory(categoryId), subcategory || row.subcategory, fullI18n, firstAirDate || null, lastAirDate || null, country, originalLanguage, rating, popularity, posterUrl || null, backdropUrl || null, airStatus, provider, String(externalId), status, now, row.id],
      );
    } else {
      const id = stableId('sr', `${provider}:${externalId}`);
      const slug = uniqueSlug('series', `${slugify(title)}-${String(externalId).slice(-4)}`, id);
      db.run(
        `INSERT INTO series (id, slug, category_id, title, i18n, first_air_date, last_air_date, country, original_language, vote_average, popularity, subcategory, air_status, poster_url, backdrop_url, status, source_provider, external_id, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [id, slug, ensureCategory(categoryId), title, fullI18n, firstAirDate || null, lastAirDate || null, country, originalLanguage, rating, popularity, subcategory || null, airStatus, posterUrl || null, backdropUrl || null, status, provider, String(externalId), now, now],
      );
      row = db.get('SELECT * FROM series WHERE id = ?', [id]);
      dedupe = 'inserted';
    }
    linkGenres('series', row.id, genres);
    linkCredits('series', row.id, cast);
    let episodeCount = 0;
    for (const season of seasons) {
      const seasonTitle = season.title || null;
      let srow = db.get('SELECT * FROM seasons WHERE series_id = ? AND season_number = ?', [row.id, season.number]);
      if (!srow) {
        const sid = `${row.id}_s${season.number}`;
        db.run('INSERT INTO seasons (id, series_id, season_number, title_i18n, overview_i18n, release_date, poster_url) VALUES (?,?,?,?,?,?,?)', [
          sid, row.id, season.number,
          JSON.stringify({ fr: seasonTitle || `Saison ${season.number}`, en: seasonTitle || `Season ${season.number}` }),
          JSON.stringify({ fr: season.overview || '', en: season.overview || '' }),
          season.airDate || null, season.poster || null,
        ]);
        srow = { id: sid };
      } else if (season.overview || season.airDate || season.poster) {
        db.run('UPDATE seasons SET overview_i18n = ?, release_date = COALESCE(?, release_date), poster_url = COALESCE(?, poster_url) WHERE id = ?', [
          JSON.stringify({ fr: season.overview || '', en: season.overview || '' }), season.airDate || null, season.poster || null, srow.id,
        ]);
      }
      for (const ep of season.episodes || []) {
        const epId = `${srow.id}_e${ep.number}`;
        const existing = db.get('SELECT id FROM episodes WHERE season_id = ? AND episode_number = ?', [srow.id, ep.number]);
        const titleI18n = JSON.stringify({ fr: ep.title || `Épisode ${ep.number}`, en: ep.title || `Episode ${ep.number}` });
        const overviewI18n = JSON.stringify({ fr: ep.overview || '', en: ep.overview || '' });
        if (existing) {
          db.run('UPDATE episodes SET title_i18n = ?, overview_i18n = ?, runtime_minutes = COALESCE(?, runtime_minutes), air_date = COALESCE(?, air_date), thumbnail_url = COALESCE(?, thumbnail_url) WHERE id = ?', [
            titleI18n, overviewI18n, ep.runtime || null, ep.airDate || null, ep.image || null, existing.id,
          ]);
        } else {
          db.run('INSERT INTO episodes (id, series_id, season_id, episode_number, title_i18n, overview_i18n, runtime_minutes, air_date, thumbnail_url) VALUES (?,?,?,?,?,?,?,?,?)', [
            epId, row.id, srow.id, ep.number, titleI18n, overviewI18n, ep.runtime || null, ep.airDate || null, ep.image || null,
          ]);
        }
        episodeCount++;
      }
    }
    return { kind: 'series', id: row.id, title, dedupe, episodes: episodeCount };
  };

  return { upsertMovie, upsertSeries, findByExternal };
}

/* --------------------------------- Fournisseurs ----------------------------- */

export async function tvmazeSearch(q, opts = {}) {
  const data = await fetchJson(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`);
  return (Array.isArray(data) ? data : []).slice(0, opts.limit || 8).map((it) => {
    const s = it.show || {};
    return {
      provider: 'tvmaze', externalId: s.id, kind: 'series',
      title: s.name, overview: stripHtml(s.summary), year: s.premiered ? Number(s.premiered.slice(0, 4)) : null,
      firstAirDate: s.premiered || null, country: s.network?.country?.code || s.webChannel?.country?.code || 'US',
      originalLanguage: s.language || 'en', rating: Number(s.rating?.average || 0), genres: s.genres || [],
      status: s.status === 'Running' ? 'continuing' : 'ended',
      image: s.image?.original || s.image?.medium || null,
      url: s.url || null,
    };
  });
}

export async function importFromTvMaze(db, externalId, opts = {}) {
  const s = await fetchJson(`https://api.tvmaze.com/shows/${encodeURIComponent(externalId)}?embed[]=episodes&embed[]=cast&embed[]=seasons`);
  const cast = (s._embedded?.cast || []).slice(0, 15).map((c) => ({ name: c.person?.name, role: 'cast', character: c.character?.name || null }));
  const seasons = (s._embedded?.seasons || []).map((sea) => {
    const eps = (s._embedded?.episodes || []).filter((e) => e.season === sea.number).map((e) => ({
      number: e.number, title: e.name, overview: stripHtml(e.summary), runtime: e.runtime || null, airDate: e.airdate || null, image: e.image?.original || null,
    }));
    return { number: sea.number, title: sea.name || null, overview: stripHtml(sea.summary), airDate: sea.premiereDate || null, poster: sea.image?.original || null, episodes: eps };
  }).filter((sea) => sea.episodes.length > 0);
  const upserter = createUpserter(db);
  const category = opts.categoryId || guessCategory(s.genres || []);
  return upserter.upsertSeries({
    provider: 'tvmaze', externalId: s.id, title: s.name, categoryId: category,
    overview: stripHtml(s.summary), firstAirDate: s.premiered || null, lastAirDate: s.ended || null,
    country: s.network?.country?.code || s.webChannel?.country?.code || 'US', originalLanguage: s.language || 'en',
    rating: Number(s.rating?.average || 0), popularity: 55 + Math.min(40, Number(s.weight || 0)),
    genres: s.genres || [], cast, posterUrl: s.image?.original || null, airStatus: s.status === 'Running' ? 'continuing' : 'ended',
    status: opts.status || 'published', seasons,
  });
}

export async function anilistSearch(q, opts = {}) {
  const query = `query ($search: String, $perPage: Int) { Page(perPage: $perPage) { media(search: $search, sort: POPULARITY_DESC) { id format title { romaji english native } description(asHtml: false) seasonYear episodes chapters genres averageScore popularity countryOfOrigin siteUrl coverImage { extraLarge large } bannerImage studios(isMain: true) { nodes { name } } startDate { year month day } } } }`;
  const data = await fetchJson('https://graphql.anilist.co', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables: { search: q, perPage: opts.limit || 8 } }) });
  const media = data?.data?.Page?.media || [];
  return media.map((m) => ({
    provider: 'anilist', externalId: m.id, kind: 'series',
    title: m.title?.english || m.title?.romaji || m.title?.native,
    overview: m.description ? stripHtml(m.description).slice(0, 1200) : '',
    year: m.seasonYear || null, firstAirDate: m.startDate?.year ? `${m.startDate.year}-${String(m.startDate.month || 1).padStart(2, '0')}-${String(m.startDate.day || 1).padStart(2, '0')}` : null,
    country: m.countryOfOrigin || 'JP', originalLanguage: m.countryOfOrigin === 'JP' ? 'ja' : m.countryOfOrigin === 'CN' ? 'zh' : m.countryOfOrigin === 'KR' ? 'ko' : 'ja',
    rating: m.averageScore ? Math.round(m.averageScore) / 10 : 0, genres: m.genres || [], episodes: m.episodes || null,
    format: m.format, studio: m.studios?.nodes?.[0]?.name || null, image: m.coverImage?.extraLarge || m.bannerImage || null,
    url: m.siteUrl || null,
  }));
}

export async function importFromAniList(db, externalId, opts = {}) {
  const query = `query ($id: Int) { Media(id: $id) { id format title { romaji english native } description(asHtml: false) seasonYear episodes duration genres averageScore popularity countryOfOrigin siteUrl coverImage { extraLarge large } bannerImage startDate { year month day } endDate { year month day } studios(isMain: true) { nodes { name } } characters(sort: ROLE, perPage: 12) { edges { role node { name { full } } } } staff(perPage: 6) { edges { role node { name { full } } } } } }`;
  const data = await fetchJson('https://graphql.anilist.co', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables: { id: Number(externalId) } }) });
  const m = data?.data?.Media;
  if (!m) throw new HttpError(404, 'Animé introuvable sur AniList.');
  const title = m.title?.english || m.title?.romaji || m.title?.native;
  const cast = (m.characters?.edges || []).map((e) => ({ name: e.node?.name?.full, role: 'cast', character: e.node?.name?.full?.split(' ')?.[0] || null }));
  const crew = (m.staff?.edges || []).filter((e) => /Direct|Creator|Orig/i.test(e.role || '')).map((e) => ({ name: e.node?.name?.full, role: 'director' }));
  const isFilm = m.format === 'MOVIE';
  const genres = [...(m.genres || [])];
  const category = opts.categoryId || (isFilm ? 'films' : guessCategory(genres, opts.kind));
  const subcategory = opts.subcategory || guessSub(m.genres || []);
  const startYear = m.startDate?.year || m.seasonYear || null;
  const upserter = createUpserter(db);
  let seasons = [];
  if (!isFilm && m.episodes) {
    const count = Math.min(50, m.episodes);
    seasons = [{ number: 1, episodes: Array.from({ length: count }, (_, i) => ({ number: i + 1, title: `Épisode ${i + 1}`, overview: '', runtime: m.duration || 24, airDate: null })) }];
  }
  return upserter.upsertSeries({
    provider: 'anilist', externalId: m.id, title, categoryId: category, subcategory: subcategory || undefined,
    overview: composeOverview(stripHtml(m.description || '').slice(0, 1500), m.studios?.nodes?.[0]?.name ? `Studio : ${m.studios.nodes[0].name}.` : ''),
    firstAirDate: m.startDate?.year ? `${m.startDate.year}-${String(m.startDate.month || 1).padStart(2, '0')}-${String(m.startDate.day || 1).padStart(2, '0')}` : null,
    lastAirDate: m.endDate?.year ? `${m.endDate.year}-${String(m.endDate.month || 12).padStart(2, '0')}-${String(m.endDate.day || 28).padStart(2, '0')}` : null,
    country: m.countryOfOrigin || 'JP',
    originalLanguage: m.countryOfOrigin === 'JP' ? 'ja' : m.countryOfOrigin === 'CN' ? 'zh' : m.countryOfOrigin === 'KR' ? 'ko' : 'ja',
    rating: m.averageScore ? Math.round(m.averageScore) / 10 : 0, popularity: 60 + Math.min(40, Math.round((m.popularity || 0) / 1000)),
    genres, cast: [...cast, ...crew], posterUrl: m.coverImage?.extraLarge || null, backdropUrl: m.bannerImage || null,
    airStatus: m.episodes ? 'ended' : 'continuing', status: opts.status || 'published', seasons,
  });
}

export async function tmdbSearch(q, opts = {}) {
  const key = process.env.TMDB_API_KEY;
  if (!key) throw new HttpError(503, 'TMDB_API_KEY non configurée : ajoutez-la dans Settings → Environment variables pour activer l’import TMDB.');
  const kind = opts.kind === 'movie' ? 'movie' : 'tv';
  const lang = opts.lang === 'en' ? 'en-US' : 'fr-FR';
  const data = await fetchJson(`https://api.themoviedb.org/3/search/${kind}?api_key=${encodeURIComponent(key)}&language=${lang}&query=${encodeURIComponent(q)}&page=1`);
  const img = 'https://image.tmdb.org/t/p';
  return (data.results || []).slice(0, opts.limit || 8).map((r) => ({
    provider: 'tmdb', externalId: r.id, kind: kind === 'movie' ? 'movie' : 'series',
    title: r.title || r.name, overview: r.overview || '', year: Number(String(r.release_date || r.first_air_date || '').slice(0, 4)) || null,
    releaseDate: r.release_date || null, firstAirDate: r.first_air_date || null, rating: r.vote_average ? Math.round(r.vote_average * 10) / 10 : 0,
    popularity: Math.round(r.popularity || 0), originalLanguage: r.original_language || 'en', genres: [], country: r.origin_country?.[0] || 'US',
    image: r.poster_path ? `${img}/w500${r.poster_path}` : null, backdrop: r.backdrop_path ? `${img}/w1280${r.backdrop_path}` : null, url: `https://www.themoviedb.org/${kind}/${r.id}`,
  }));
}

export async function importFromTmdb(db, externalId, opts = {}) {
  const key = process.env.TMDB_API_KEY;
  if (!key) throw new HttpError(503, 'TMDB_API_KEY non configurée : ajoutez-la dans Settings → Environment variables pour activer l’import TMDB.');
  const kind = opts.kind === 'movie' ? 'movie' : 'tv';
  const lang = opts.lang === 'en' ? 'en-US' : 'fr-FR';
  const img = 'https://image.tmdb.org/t/p';
  const base = await fetchJson(`https://api.themoviedb.org/3/${kind}/${encodeURIComponent(externalId)}?api_key=${encodeURIComponent(key)}&language=${lang}&append_to_response=credits,genres${kind === 'tv' ? ',external_ids' : ''}`);
  const title = base.title || base.name;
  const genres = (base.genres || []).map((g) => g.name);
  const cast = (base.credits?.cast || []).slice(0, 12).map((c) => ({ name: c.name, role: 'cast', character: c.character || null }));
  const crew = (base.credits?.crew || []).filter((c) => c.job === 'Director' || c.job === 'Creator' || c.job === 'Writer').slice(0, 4).map((c) => ({ name: c.name, role: c.job === 'Director' || c.job === 'Creator' ? 'director' : 'cast' }));
  const country = base.production_countries?.[0]?.iso_3166_1 || base.origin_country?.[0] || 'US';
  const upserter = createUpserter(db);
  if (kind === 'movie') {
    return upserter.upsertMovie({
      provider: 'tmdb', externalId: base.id, title, categoryId: opts.categoryId || 'films', subcategory: opts.subcategory || null,
      overview: base.overview || '', releaseDate: base.release_date || null, runtime: base.runtime || null, country,
      originalLanguage: base.original_language || 'en', rating: base.vote_average || 0, popularity: Math.round(base.popularity || 40),
      genres, cast: [...cast, ...crew], posterUrl: base.poster_path ? `${img}/w500${base.poster_path}` : null,
      backdropUrl: base.backdrop_path ? `${img}/w1280${base.backdrop_path}` : null, status: opts.status || 'published',
    });
  }
  const seasonList = [];
  for (const s of (base.seasons || []).filter((x) => x.season_number > 0).slice(0, Number(opts.maxSeasons || 2))) {
    await sleep(120);
    let detail = null;
    try {
      detail = await fetchJson(`https://api.themoviedb.org/3/tv/${encodeURIComponent(externalId)}/season/${s.season_number}?api_key=${encodeURIComponent(key)}&language=${lang}`);
    } catch { detail = null; }
    seasonList.push({
      number: s.season_number, title: s.name || null, overview: s.overview || '', airDate: s.air_date || null,
      poster: s.poster_path ? `${img}/w500${s.poster_path}` : null,
      episodes: (detail?.episodes || []).map((e) => ({ number: e.episode_number, title: e.name || `Épisode ${e.episode_number}`, overview: e.overview || '', runtime: e.runtime || null, airDate: e.air_date || null, image: e.still_path ? `${img}/w300${e.still_path}` : null })),
    });
  }
  return upserter.upsertSeries({
    provider: 'tmdb', externalId: base.id, title, categoryId: opts.categoryId || guessCategory(genres), subcategory: opts.subcategory || null,
    overview: base.overview || '', firstAirDate: base.first_air_date || null, lastAirDate: base.last_air_date || null, country,
    originalLanguage: base.original_language || 'en', rating: base.vote_average || 0, popularity: Math.round(base.popularity || 40),
    genres, cast: [...cast, ...crew], posterUrl: base.poster_path ? `${img}/w500${base.poster_path}` : null,
    backdropUrl: base.backdrop_path ? `${img}/w1280${base.backdrop_path}` : null,
    airStatus: base.status === 'Returning Series' ? 'continuing' : 'ended', status: opts.status || 'published', seasons: seasonList,
  });
}

function guessCategory(genres = [], hint) {
  const g = genres.map((x) => String(x).toLowerCase());
  if (hint === 'dramas') return 'dramas';
  if (hint === 'animations') return 'animations';
  if (g.includes('documentary') || g.includes('documentaire')) return 'documentaires';
  if (g.includes('animation') && !g.includes('anime')) return 'animations';
  if (g.includes('reality') || g.includes('talk show') || g.includes('game-show') || g.includes('tv show')) return 'tv';
  return 'series';
}

function guessSub(genres = []) {
  const g = genres.map((x) => String(x).toLowerCase());
  if (g.includes('shounen') || g.includes('shonen') || g.includes('action')) return 'shonen';
  if (g.includes('shoujo') || g.includes('shojo') || g.includes('romance')) return 'shojo';
  if (g.includes('isekai') || g.includes('fantasy')) return 'isekai';
  if (g.includes('mystery') || g.includes('mystere') || g.includes('mystère')) return 'mystere';
  if (g.includes('comedy') || g.includes('comedie')) return 'comedie';
  if (g.includes('adventure') || g.includes('aventure')) return 'aventure';
  if (g.includes('romance')) return 'romance';
  return 'action';
}

export async function searchProvider(db, { provider, q, kind, lang }) {
  void db;
  if (!q || String(q).trim().length < 2) throw new HttpError(400, 'Saisissez au moins 2 caractères.');
  if (provider === 'tvmaze') return tvmazeSearch(q, { limit: 10 });
  if (provider === 'anilist') return anilistSearch(q, { limit: 10, kind });
  if (provider === 'tmdb') return tmdbSearch(q, { limit: 10, kind, lang });
  throw new HttpError(400, 'Fournisseur inconnu (tvmaze, anilist, tmdb).');
}

export async function importProvider(db, { provider, externalId, options = {} }) {
  if (!externalId) throw new HttpError(400, 'Identifiant externe requis.');
  const started = Date.now();
  let result;
  try {
    if (provider === 'tvmaze') result = await importFromTvMaze(db, externalId, options);
    else if (provider === 'anilist') result = await importFromAniList(db, externalId, options);
    else if (provider === 'tmdb') result = await importFromTmdb(db, externalId, options);
    else throw new HttpError(400, 'Fournisseur inconnu (tvmaze, anilist, tmdb).');
  } catch (e) {
    db.run("INSERT INTO synchronization_logs (id, provider, action, status, message, items_imported, started_at, finished_at, duration_ms) VALUES (?,?,?,?,?,?,?,?,?)", [
      uid('sy'), provider, 'import', 'error', String(e.message).slice(0, 300), 0, new Date(started).toISOString(), nowIso(), Date.now() - started,
    ]);
    throw e;
  }
  db.run("INSERT INTO synchronization_logs (id, provider, action, status, message, items_imported, started_at, finished_at, duration_ms) VALUES (?,?,?,?,?,?,?,?,?)", [
    uid('sy'), provider, 'import', 'success', `${result.kind} « ${result.title} » (${result.dedupe})`, 1, new Date(started).toISOString(), nowIso(), Date.now() - started,
  ]);
  return result;
}

export function syncLogs(db, limit = 50) {
  return db.all('SELECT * FROM synchronization_logs ORDER BY started_at DESC LIMIT ?', [limit]);
}

export function providerStatus() {
  return [
    { id: 'tvmaze', name: 'TVMaze', configured: true, keyRequired: false, scope: 'Séries, saisons, épisodes, distribution' },
    { id: 'anilist', name: 'AniList', configured: true, keyRequired: false, scope: 'Animés, dramas asiatiques, studios' },
    { id: 'tmdb', name: 'TMDB', configured: !!process.env.TMDB_API_KEY, keyRequired: true, scope: 'Films & séries mondiales, affiches officielles', envVar: 'TMDB_API_KEY' },
  ];
}

export { parseJson };
