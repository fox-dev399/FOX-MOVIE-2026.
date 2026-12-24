/**
 * FOX MOVIE — API REST complète.
 * Public : catalogue, recherche, recommandations (anonymes ou personnalisées), images SVG.
 * Comptes : inscription/connexion gratuites, profils multiples, préférences, favoris, historique, listes.
 * Admin  : CRUD contenus/saisons/épisodes/sources/sous-titres, vedettes, genres, langues, utilisateurs, stats, imports.
 * Aucune route de paiement, d'abonnement ou de contenu verrouillé n'existe.
 */
import express from 'express';
import crypto from 'node:crypto';
import { HttpError, uid, nowIso, parseJson } from './db.mjs';
import {
  allCategories, allGenres, allLanguages, pickLang, movieDetail, seriesDetail, episodeDetail,
  listTitles, featuredContent, homeRails, searchTitles, searchSuggestions, popularSearches, logSearch,
  recommendationRails, countryOptions, cardOf, locName, displayCountry, genresOf, playbackOf,
} from './catalog.mjs';
import { posterSvg, backdropSvg, stillSvg, logoMarkSvg } from './posters.mjs';
import { registerAccount, authenticate, requireAuth, requireAdmin, hashPassword } from './auth.mjs';
import { searchProvider, importProvider, syncLogs, providerStatus, createUpserter } from './metadata.mjs';

const LANGS_EXPORT = ['fr', 'ht', 'en', 'es', 'pt', 'de', 'it', 'ar'];
const AVATARS = ['gold', 'crown', 'star', 'panda', 'fox', 'lion', 'wolf', 'owl'];
const VIDEO_FORMATS = new Set(['mp4', 'hls']);
const MAX_IMAGE_BYTES = 1_600_000;

export function createApi(db) {
  const api = express.Router();
  const authRequired = requireAuth(db);
  const adminRequired = [authRequired, requireAdmin];

  const auth = db.__auth;
  const actor = (req) => (req.profile ? { profile: req.profile, account: req.account } : null);

  /* --------------------------------- Helpers ------------------------------- */

  const publicProfile = (p) => ({
    id: p.id, parentId: p.parent_id || null, name: p.name, avatar: p.avatar, isKids: !!p.is_kids,
    role: p.role, country: p.country, email: p.parent_id ? null : p.email, status: p.status,
    createdAt: p.created_at, lastLoginAt: p.last_login_at || null, hasPassword: !!p.password_hash,
  });

  const getPrefs = (profileId) => {
    let p = db.get('SELECT * FROM user_preferences WHERE profile_id = ?', [profileId]);
    if (!p) {
      db.run('INSERT INTO user_preferences (profile_id, updated_at) VALUES (?,?)', [profileId, nowIso()]);
      p = db.get('SELECT * FROM user_preferences WHERE profile_id = ?', [profileId]);
    }
    return { language: p.language, audioLang: p.audio_lang, subtitleLang: p.subtitle_lang, subtitlesEnabled: !!p.subtitles_enabled, autoplayNext: !!p.autoplay_next, country: p.country, updatedAt: p.updated_at };
  };

  const profilesOf = (account) => db.all('SELECT * FROM profiles WHERE parent_id = ? ORDER BY created_at ASC', [account.id]).map(publicProfile);

  /** Valide une source vidéo/ sous-titre (URL http(s) ou chemin local /media, /subs). */
  const safeMediaUrl = (value, kind) => {
    const v = String(value || '').trim();
    if (!v || v.length > 500) throw new HttpError(400, 'URL de média invalide.');
    if (v.startsWith('/')) {
      if (!/^\/(media|subs|uploads)\/[A-Za-z0-9._\-/]+$/.test(v) || v.includes('..')) throw new HttpError(400, 'Chemin média local non autorisé.');
      return v;
    }
    let u;
    try { u = new URL(v); } catch { throw new HttpError(400, 'URL de média invalide.'); }
    if (!/^https?:$/.test(u.protocol)) throw new HttpError(400, 'Seules les URL http(s) ou les chemins locaux sont acceptés.');
    if (kind === 'subtitle' && !/\.(vtt)$/i.test(u.pathname)) throw new HttpError(400, 'Les sous-titres doivent être des fichiers WebVTT (.vtt).');
    return u.toString();
  };

  const safeImage = (value) => {
    if (value === undefined || value === null || value === '') return null;
    const v = String(value);
    if (v.startsWith('data:image/')) {
      if (v.length > MAX_IMAGE_BYTES) throw new HttpError(413, 'Image trop volumineuse (1,5 Mo maximum).');
      if (!/^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(v)) throw new HttpError(400, 'Format d’image non pris en charge.');
      return v;
    }
    return safeMediaUrl(v, 'image');
  };

  const slugify = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'titre';

  const uniqueSlug = (table, base, id) => {
    let slug = base;
    let n = 1;
    while (db.get(`SELECT id FROM ${table} WHERE slug = ? AND id != ?`, [slug, id || ''])) slug = `${base}-${++n}`;
    return slug;
  };

  const parseIdList = (v) => (Array.isArray(v) ? v : String(v || '').split(',')).map((s) => String(s).trim()).filter(Boolean);

  const pick = (obj, keys) => {
    const out = {};
    for (const k of keys) if (obj[k] !== undefined) out[k] = obj[k];
    return out;
  };

  /* --------------------------------- Santé ---------------------------------- */

  api.get('/health', (req, res) => {
    const movies = db.get('SELECT COUNT(*) AS n FROM movies').n;
    const series = db.get('SELECT COUNT(*) AS n FROM series').n;
    const episodes = db.get('SELECT COUNT(*) AS n FROM episodes').n;
    res.json({ ok: true, service: 'fox-movie', brand: 'FOX MOVIE', slogan: 'THE WORLD OF ENTERTAINMENT.', free: true, payments: false, driver: db.driver, counts: { movies, series, episodes }, time: nowIso() });
  });

  api.get('/config', (req, res) => {
    const lang = pickLang(req.query.lang);
    res.json({
      brand: { name: 'FOX MOVIE', slogan: 'THE WORLD OF ENTERTAINMENT.', free: true },
      uiLanguages: LANGS_EXPORT.map((code) => ({ code, name: db.get('SELECT name FROM languages WHERE code = ?', [code])?.name || code, nativeName: db.get('SELECT native_name FROM languages WHERE code = ?', [code])?.native_name || code, rtl: code === 'ar' })),
      contentLanguages: db.all('SELECT * FROM languages WHERE ui_available = 0 ORDER BY name ASC').map((l) => ({ code: l.code, name: l.name, nativeName: l.native_name })),
      categories: allCategories(db, lang),
      genres: allGenres(db, lang),
      countries: countryOptions(db, lang),
      avatars: AVATARS,
      providers: providerStatus(),
    });
  });

  /* --------------------------- Catalogue public ----------------------------- */

  api.get('/home', (req, res) => {
    const lang = pickLang(req.query.lang);
    res.json({ hero: featuredContent(db, lang), rails: homeRails(db, lang), categories: allCategories(db, lang).filter((c) => c.kind !== 'mixed' || true) });
  });

  api.get('/featured', (req, res) => res.json({ items: featuredContent(db, pickLang(req.query.lang)) }));

  api.get('/titles', (req, res) => {
    const lang = pickLang(req.query.lang);
    const params = {
      lang, type: req.query.type, category: req.query.category, subcategory: req.query.subcategory,
      genre: req.query.genre, country: req.query.country, language: req.query.language, year: req.query.year,
      yearFrom: req.query.yearFrom, yearTo: req.query.yearTo, sort: req.query.sort, q: req.query.q,
      page: req.query.page, pageSize: req.query.pageSize, excludeId: req.query.excludeId,
    };
    const result = listTitles(db, params);
    if (req.query.category) {
      const cat = allCategories(db, lang).find((c) => c.slug === req.query.category);
      return res.json({ ...result, category: cat || null, facets: { genres: allGenres(db, lang), countries: countryOptions(db, lang), languages: allLanguages(db).filter((l) => !l.ui) } });
    }
    res.json(result);
  });

  api.get('/movies/:idOrSlug', (req, res) => {
    res.json(movieDetail(db, req.params.idOrSlug, pickLang(req.query.lang)));
  });

  api.get('/series/:idOrSlug', (req, res) => {
    res.json(seriesDetail(db, req.params.idOrSlug, pickLang(req.query.lang)));
  });

  api.get('/episodes/:id', (req, res) => {
    res.json(episodeDetail(db, req.params.id, pickLang(req.query.lang)));
  });

  api.get('/people/:id', (req, res) => {
    const lang = pickLang(req.query.lang);
    const person = db.get('SELECT * FROM people WHERE id = ?', [req.params.id]);
    if (!person) throw new HttpError(404, 'Personne introuvable.');
    const credits = db.all('SELECT * FROM credits WHERE person_id = ?', [person.id]);
    const items = [];
    for (const c of credits) {
      if (c.movie_id) { const m = db.get("SELECT * FROM movies WHERE id = ? AND status = 'published'", [c.movie_id]); if (m) items.push(cardOf(db, 'movie', m, lang)); }
      if (c.series_id) { const s = db.get("SELECT * FROM series WHERE id = ? AND status = 'published'", [c.series_id]); if (s) items.push(cardOf(db, 'series', s, lang)); }
    }
    res.json({ id: person.id, name: person.name, role: person.role, image: person.photo_url || `/api/img/person/${person.id}.svg`, credits: items });
  });

  /* -------------------------------- Recherche -------------------------------- */

  api.get('/search', (req, res) => {
    const lang = pickLang(req.query.lang);
    const q = String(req.query.q || '').trim().slice(0, 80);
    const result = searchTitles(db, {
      lang, q, type: req.query.type, category: req.query.category, genre: req.query.genre, country: req.query.country,
      language: req.query.language, year: req.query.year, yearFrom: req.query.yearFrom, yearTo: req.query.yearTo,
      person: req.query.person, sort: req.query.sort, page: req.query.page, pageSize: req.query.pageSize,
    });
    if (q && req.query.track !== '0' && Number(req.query.page || 1) === 1) logSearch(db, q, req.profile?.id, result.total);
    res.json({ ...result, history: req.profile ? recentSearches(req.profile.id) : [], popular: popularSearches(db), facets: { genres: allGenres(db, lang), countries: countryOptions(db, lang), categories: allCategories(db, lang), languages: allLanguages(db).filter((l) => !l.ui) } });
  });

  api.get('/search/suggest', (req, res) => {
    res.json({ items: searchSuggestions(db, req.query.q, pickLang(req.query.lang)) });
  });

  api.get('/search/popular', (req, res) => {
    res.json({ terms: popularSearches(db), history: req.profile ? recentSearches(req.profile.id) : [], trending: listTitles(db, { lang: pickLang(req.query.lang), sort: 'popularity', pageSize: 10 }).items });
  });

  function recentSearches(profileId) {
    return db.all('SELECT term, MAX(created_at) AS last, COUNT(*) AS n FROM search_queries WHERE profile_id = ? GROUP BY term ORDER BY last DESC LIMIT 10', [profileId]).map((r) => r.term);
  }

  api.delete('/search/history', authRequired, (req, res) => {
    db.run('DELETE FROM search_queries WHERE profile_id = ?', [req.profile.id]);
    res.json({ ok: true });
  });

  api.get('/trends', (req, res) => {
    const lang = pickLang(req.query.lang);
    res.json({ items: listTitles(db, { lang, sort: 'popularity', pageSize: 12 }).items });
  });

  /* ----------------------------- Recommandations ----------------------------- */

  api.get('/recommendations', (req, res) => {
    const lang = pickLang(req.query.lang);
    if (!req.profile) {
      const items = listTitles(db, { lang, sort: 'rating', pageSize: 16 }).items;
      return res.json({ personalized: false, rails: [{ key: 'popular', items, layout: 'poster' }] });
    }
    const profile = req.profile;
    if (profile.is_kids) {
      const kidsItems = db.all("SELECT * FROM movies WHERE status = 'published' AND category_id IN ('animations','films') ORDER BY popularity DESC LIMIT 16").map((r) => cardOf(db, 'movie', r, lang));
      return res.json({ personalized: true, kids: true, rails: [{ key: 'forYou', items: kidsItems, layout: 'poster' }, { key: 'trendingInCountry', items: kidsItems.slice(0, 12), layout: 'landscape' }] });
    }
    const prefs = getPrefs(profile.id);
    const country = profile.country || prefs.country || req.query.country || null;
    res.json({ personalized: true, rails: recommendationRails(db, profile.id, lang, country) });
  });

  /* ---------------------------------- Images --------------------------------- */

  api.get('/img/:kind/:raw', (req, res) => {
    const lang = pickLang(req.query.lang);
    const kind = req.params.kind;
    const id = req.params.raw.replace(/\.(svg|png|jpg)$/i, '');
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    if (kind === 'logo') return res.send(logoMarkSvg(Number(req.query.size) || 64));
    if (kind === 'person') {
      const p = db.get('SELECT * FROM people WHERE id = ?', [id]);
      const name = p?.name || 'FOX MOVIE';
      return res.send(posterSvg({ id, title: name, subtitle: p?.role === 'director' ? 'Réalisation' : 'Interprète', category: 'FOX MOVIE', seed: id }));
    }
    if (kind === 'still') {
      const ep = db.get('SELECT * FROM episodes WHERE id = ?', [id]);
      const ser = ep ? db.get('SELECT * FROM series WHERE id = ?', [ep.series_id]) : null;
      const t = ep ? locName(parseJson(ep.title_i18n, {}), lang, `Épisode ${ep.episode_number}`) : 'FOX MOVIE';
      return res.send(stillSvg({ id, title: t, subtitle: ser?.title || 'FOX MOVIE', seed: id }));
    }
    const table = kind === 'backdrop' || kind === 'poster' ? null : null;
    void table;
    const isSeries = req.query.type === 'series' || req.query.type === 'tv';
    const row = isSeries || id.startsWith('sr_') || id.includes('_s') ? db.get('SELECT * FROM series WHERE id = ?', [id]) : db.get('SELECT * FROM movies WHERE id = ?', [id]);
    const real = row || db.get('SELECT * FROM movies WHERE id = ?', [id]) || db.get('SELECT * FROM series WHERE id = ?', [id]);
    const title = real ? locName({ ...parseJson(real.i18n, {}).title }, lang, real.title) : 'FOX MOVIE';
    const cat = real ? db.get('SELECT slug FROM categories WHERE id = ?', [real.category_id])?.slug || '' : '';
    const year = real ? (real.release_date || real.first_air_date || '').slice(0, 4) : '';
    const rating = real?.vote_average ? String(real.vote_average) : '';
    const seed = real?.id || id;
    if (kind === 'backdrop') return res.send(backdropSvg({ id, title, subtitle: cat.toUpperCase(), seed, year, rating }));
    return res.send(posterSvg({ id, title, subtitle: cat.toUpperCase(), category: cat.toUpperCase(), year, rating, seed }));
  });

  /* ---------------------------------- Auth ----------------------------------- */

  const authLimiter = new Map();
  const rateLimit = (req, res, next) => {
    const ip = req.ip || 'local';
    const now = Date.now();
    const entry = authLimiter.get(ip) || { count: 0, reset: now + 60000 };
    if (now > entry.reset) { entry.count = 0; entry.reset = now + 60000; }
    entry.count += 1;
    authLimiter.set(ip, entry);
    if (entry.count > 30) return res.status(429).json({ error: 'rate_limited', message: 'Trop de tentatives. Réessayez dans une minute.' });
    next();
  };

  api.post('/auth/register', rateLimit, (req, res) => {
    const { email, password, name, country } = req.body || {};
    const account = registerAccount(db, { email, password, name, country });
    const profile = db.get('SELECT * FROM profiles WHERE id = ?', [account.id]);
    const token = auth.issueToken(account, account.id);
    res.status(201).json({ token, account: publicProfile(account), profile: publicProfile(profile), profiles: profilesOf(account), preferences: getPrefs(profile.id), free: true });
  });

  api.post('/auth/login', rateLimit, (req, res) => {
    const { email, password, profileId } = req.body || {};
    const account = authenticate(db, { email, password });
    let profile = account;
    if (profileId) {
      const sub = db.get('SELECT * FROM profiles WHERE id = ? AND parent_id = ?', [profileId, account.id]);
      if (!sub) throw new HttpError(404, 'Profil introuvable.');
      profile = sub;
    }
    const token = auth.issueToken(account, profile.id);
    res.json({ token, account: publicProfile(account), profile: publicProfile(profile), profiles: profilesOf(account), preferences: getPrefs(profile.id), free: true });
  });

  api.get('/auth/me', authRequired, (req, res) => {
    res.json({ account: publicProfile(req.account), profile: publicProfile(req.profile), profiles: profilesOf(req.account), preferences: getPrefs(req.profile.id) });
  });

  api.post('/auth/switch-profile', authRequired, (req, res) => {
    const { profileId } = req.body || {};
    let target = req.account;
    if (profileId && profileId !== req.account.id) {
      target = db.get('SELECT * FROM profiles WHERE id = ? AND parent_id = ?', [profileId, req.account.id]);
      if (!target) throw new HttpError(404, 'Profil introuvable.');
    }
    const token = auth.issueToken(req.account, target.id);
    res.json({ token, profile: publicProfile(target), account: publicProfile(req.account), profiles: profilesOf(req.account), preferences: getPrefs(target.id) });
  });

  api.patch('/auth/password', authRequired, (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    const account = db.get('SELECT * FROM profiles WHERE id = ? AND parent_id IS NULL', [req.account.id]);
    authenticate(db, { email: account.email, password: currentPassword });
    if (!newPassword || String(newPassword).length < 8) throw new HttpError(400, 'Le nouveau mot de passe doit contenir au moins 8 caractères.');
    const { hash, salt } = hashPassword(newPassword);
    db.run('UPDATE profiles SET password_hash = ?, password_salt = ? WHERE id = ?', [hash, salt, account.id]);
    res.json({ ok: true });
  });

  /* --------------------------------- Profils --------------------------------- */

  api.get('/profiles', authRequired, (req, res) => {
    res.json({ profiles: [publicProfile(req.account), ...profilesOf(req.account)], activeProfileId: req.profile.id });
  });

  api.post('/profiles', authRequired, (req, res) => {
    const { name, avatar, isKids } = req.body || {};
    const clean = String(name || '').trim().slice(0, 40);
    if (!clean) throw new HttpError(400, 'Le nom du profil est requis.');
    const count = db.get('SELECT COUNT(*) AS n FROM profiles WHERE parent_id = ?', [req.account.id]).n;
    if (count >= 6) throw new HttpError(400, 'Maximum 6 profils par compte.');
    const id = uid('pf');
    const now = nowIso();
    db.run('INSERT INTO profiles (id, parent_id, name, avatar, is_kids, country, created_at) VALUES (?,?,?,?,?,?,?)', [id, req.account.id, clean, AVATARS.includes(avatar) ? avatar : 'gold', isKids ? 1 : 0, req.account.country || 'international', now]);
    db.run('INSERT INTO user_preferences (profile_id, language, audio_lang, subtitle_lang, updated_at) VALUES (?,?,?,?,?)', [id, getPrefs(req.profile.id).language, 'fr', 'fr', now]);
    res.status(201).json({ profile: publicProfile(db.get('SELECT * FROM profiles WHERE id = ?', [id])) });
  });

  api.patch('/profiles/:id', authRequired, (req, res) => {
    const target = db.get('SELECT * FROM profiles WHERE id = ?', [req.params.id]);
    if (!target) throw new HttpError(404, 'Profil introuvable.');
    if (target.id !== req.account.id && target.parent_id !== req.account.id) throw new HttpError(403, "Vous n'avez pas accès à ce profil.");
    const body = req.body || {};
    if (body.name !== undefined) {
      const clean = String(body.name).trim().slice(0, 40);
      if (!clean) throw new HttpError(400, 'Le nom du profil est requis.');
      db.run('UPDATE profiles SET name = ? WHERE id = ?', [clean, target.id]);
    }
    if (body.avatar !== undefined) {
      if (!AVATARS.includes(body.avatar)) throw new HttpError(400, 'Avatar inconnu.');
      db.run('UPDATE profiles SET avatar = ? WHERE id = ?', [body.avatar, target.id]);
    }
    if (body.isKids !== undefined && target.parent_id) db.run('UPDATE profiles SET is_kids = ? WHERE id = ?', [body.isKids ? 1 : 0, target.id]);
    if (body.country !== undefined) db.run('UPDATE profiles SET country = ? WHERE id = ?', [String(body.country).slice(0, 60), target.id]);
    res.json({ profile: publicProfile(db.get('SELECT * FROM profiles WHERE id = ?', [target.id])) });
  });

  api.delete('/profiles/:id', authRequired, (req, res) => {
    const target = db.get('SELECT * FROM profiles WHERE id = ?', [req.params.id]);
    if (!target) throw new HttpError(404, 'Profil introuvable.');
    if (target.id === req.account.id) throw new HttpError(400, 'Le profil administrateur du compte ne peut pas être supprimé.');
    if (target.parent_id !== req.account.id) throw new HttpError(403, "Vous n'avez pas accès à ce profil.");
    db.run('DELETE FROM profiles WHERE id = ?', [target.id]);
    res.json({ ok: true });
  });

  /* --------------------------------- Préférences ------------------------------ */

  api.get('/preferences', authRequired, (req, res) => res.json({ preferences: getPrefs(req.profile.id) }));

  api.patch('/preferences', authRequired, (req, res) => {
    const body = req.body || {};
    const current = getPrefs(req.profile.id);
    const next = { ...current };
    if (body.language !== undefined) { if (!LANGS_EXPORT.includes(body.language)) throw new HttpError(400, 'Langue d’interface non prise en charge.'); next.language = body.language; }
    if (body.audioLang !== undefined) next.audioLang = String(body.audioLang).slice(0, 8);
    if (body.subtitleLang !== undefined) next.subtitleLang = String(body.subtitleLang).slice(0, 8);
    if (body.subtitlesEnabled !== undefined) next.subtitlesEnabled = !!body.subtitlesEnabled;
    if (body.autoplayNext !== undefined) next.autoplayNext = !!body.autoplayNext;
    if (body.country !== undefined) next.country = String(body.country).slice(0, 60);
    db.run('UPDATE user_preferences SET language=?, audio_lang=?, subtitle_lang=?, subtitles_enabled=?, autoplay_next=?, country=?, updated_at=? WHERE profile_id=?', [
      next.language, next.audioLang, next.subtitleLang, next.subtitlesEnabled ? 1 : 0, next.autoplayNext ? 1 : 0, next.country, nowIso(), req.profile.id,
    ]);
    if (body.country !== undefined) db.run('UPDATE profiles SET country = ? WHERE id = ?', [next.country, req.profile.id]);
    res.json({ preferences: getPrefs(req.profile.id) });
  });

  /* --------------------------------- Favoris --------------------------------- */

  api.get('/favorites', authRequired, (req, res) => {
    const lang = pickLang(req.query.lang);
    const rows = db.all('SELECT * FROM favorites WHERE profile_id = ? ORDER BY created_at DESC', [req.profile.id]);
    const items = [];
    for (const f of rows) {
      const kind = f.media_type === 'movie' ? 'movie' : 'series';
      const row = db.get(`SELECT * FROM ${kind === 'movie' ? 'movies' : 'series'} WHERE id = ?`, [f.movie_id || f.series_id]);
      if (row) items.push({ ...cardOf(db, kind, row, lang), favoriteId: f.id, favoritedAt: f.created_at });
    }
    res.json({ items, total: items.length });
  });

  api.post('/favorites', authRequired, (req, res) => {
    const { kind, id } = req.body || {};
    if (kind !== 'movie' && kind !== 'series') throw new HttpError(400, 'Type de contenu invalide.');
    const row = db.get(`SELECT id FROM ${kind === 'movie' ? 'movies' : 'series'} WHERE id = ? OR slug = ?`, [id, id]);
    if (!row) throw new HttpError(404, 'Contenu introuvable.');
    const existing = db.get('SELECT * FROM favorites WHERE profile_id = ? AND media_type = ? AND COALESCE(movie_id,\'\') = ? AND COALESCE(series_id,\'\') = ?', [req.profile.id, kind, kind === 'movie' ? row.id : '', kind === 'series' ? row.id : '']);
    if (existing) return res.json({ favorited: true, favoriteId: existing.id });
    const fid = uid('fv');
    db.run('INSERT INTO favorites (id, profile_id, media_type, movie_id, series_id, created_at) VALUES (?,?,?,?,?,?)', [fid, req.profile.id, kind, kind === 'movie' ? row.id : null, kind === 'series' ? row.id : null, nowIso()]);
    res.status(201).json({ favorited: true, favoriteId: fid });
  });

  api.delete('/favorites', authRequired, (req, res) => {
    const kind = req.query.kind || req.body?.kind;
    const id = req.query.id || req.body?.id;
    if (!kind || !id) throw new HttpError(400, 'Paramètres manquants.');
    const row = db.get(`SELECT id FROM ${kind === 'movie' ? 'movies' : 'series'} WHERE id = ? OR slug = ?`, [id, id]);
    const refId = row?.id || id;
    db.run('DELETE FROM favorites WHERE profile_id = ? AND media_type = ? AND COALESCE(movie_id, series_id) = ?', [req.profile.id, kind, refId]);
    res.json({ favorited: false });
  });

  /** Statut favori pour un contenu (public si non connecté → false). */
  api.get('/favorites/status', (req, res) => {
    const kind = req.query.kind;
    const id = req.query.id;
    if (!req.profile) return res.json({ favorited: false });
    const row = db.get(`SELECT id FROM ${kind === 'movie' ? 'movies' : 'series'} WHERE id = ? OR slug = ?`, [id, id]);
    const f = db.get('SELECT id FROM favorites WHERE profile_id = ? AND media_type = ? AND COALESCE(movie_id, series_id) = ?', [req.profile.id, kind, row?.id || id]);
    res.json({ favorited: !!f });
  });

  /* --------------------------- Historique de lecture -------------------------- */

  api.get('/history', authRequired, (req, res) => {
    const lang = pickLang(req.query.lang);
    const rows = db.all('SELECT * FROM watch_history WHERE profile_id = ? ORDER BY updated_at DESC LIMIT 100', [req.profile.id]);
    const items = [];
    for (const h of rows) {
      const entry = historyEntry(db, h, lang);
      if (entry) items.push(entry);
    }
    res.json({ items, total: items.length });
  });

  api.get('/continue-watching', authRequired, (req, res) => {
    const lang = pickLang(req.query.lang);
    const rows = db.all('SELECT * FROM watch_history WHERE profile_id = ? AND completed = 0 AND progress > 0.01 ORDER BY updated_at DESC LIMIT 20', [req.profile.id]);
    const items = rows.map((h) => historyEntry(db, h, lang)).filter(Boolean);
    res.json({ items });
  });

  api.delete('/history/:id', authRequired, (req, res) => {
    db.run('DELETE FROM watch_history WHERE id = ? AND profile_id = ?', [req.params.id, req.profile.id]);
    res.json({ ok: true });
  });

  api.delete('/history', authRequired, (req, res) => {
    db.run('DELETE FROM watch_history WHERE profile_id = ?', [req.profile.id]);
    res.json({ ok: true });
  });

  function historyEntry(db, h, lang) {
    if (h.media_type === 'movie' && h.movie_id) {
      const row = db.get('SELECT * FROM movies WHERE id = ?', [h.movie_id]);
      if (!row) return null;
      const card = cardOf(db, 'movie', row, lang);
      return {
        id: h.id, mediaType: 'movie', progress: h.progress, positionSeconds: h.position_seconds, durationSeconds: h.duration_seconds,
        completed: !!h.completed, updatedAt: h.updated_at, title: card, target: { mediaType: 'movie', id: row.id },
        episode: null, series: null, playbackUrl: `/api/playlist/movie/${row.id}`,
      };
    }
    if (h.media_type === 'episode' && h.episode_id) {
      const ep = db.get('SELECT * FROM episodes WHERE id = ?', [h.episode_id]);
      const ser = ep ? db.get('SELECT * FROM series WHERE id = ?', [ep.series_id]) : null;
      if (!ep || !ser) return null;
      const se = db.get('SELECT season_number FROM seasons WHERE id = ?', [ep.season_id]);
      const title = locName(parseJson(ep.title_i18n, {}), lang, `Épisode ${ep.episode_number}`);
      return {
        id: h.id, mediaType: 'episode', progress: h.progress, positionSeconds: h.position_seconds, durationSeconds: h.duration_seconds,
        completed: !!h.completed, updatedAt: h.updated_at, title: cardOf(db, 'series', ser, lang),
        episode: { id: ep.id, episodeNumber: ep.episode_number, seasonNumber: se?.season_number || h.season_number || 1, title, still: ep.thumbnail_url || `/api/img/still/${ep.id}.svg?lang=${lang}` },
        series: cardOf(db, 'series', ser, lang),
        target: { mediaType: 'episode', id: ep.id }, playbackUrl: `/api/playlist/episode/${ep.id}`,
      };
    }
    return null;
  }

  api.post('/history/progress', authRequired, (req, res) => {
    const body = req.body || {};
    const mediaType = body.mediaType === 'episode' ? 'episode' : 'movie';
    const position = Math.max(0, Number(body.positionSeconds) || 0);
    const duration = Math.max(0, Number(body.durationSeconds) || 0);
    const progress = duration > 0 ? Math.min(1, Math.max(0, position / duration)) : 0;
    const completed = progress >= 0.95 || !!body.completed ? 1 : 0;
    let movieId = null, seriesId = null, episodeId = null, seasonNumber = null, episodeNumber = null;
    if (mediaType === 'movie') {
      const m = db.get('SELECT id FROM movies WHERE id = ? OR slug = ?', [body.movieId, body.movieId]);
      if (!m) throw new HttpError(404, 'Film introuvable.');
      movieId = m.id;
    } else {
      const ep = db.get('SELECT * FROM episodes WHERE id = ?', [body.episodeId]);
      if (!ep) throw new HttpError(404, 'Épisode introuvable.');
      const s = db.get('SELECT season_number FROM seasons WHERE id = ?', [ep.season_id]);
      episodeId = ep.id; seriesId = ep.series_id; seasonNumber = s?.season_number || 1; episodeNumber = ep.episode_number;
    }
    const now = nowIso();
    const existing = db.get('SELECT id FROM watch_history WHERE profile_id = ? AND media_type = ? AND COALESCE(movie_id,\'\') = ? AND COALESCE(episode_id,\'\') = ?', [req.profile.id, mediaType, movieId || '', episodeId || '']);
    if (existing) {
      db.run('UPDATE watch_history SET position_seconds=?, duration_seconds=?, progress=?, completed=?, watched_at=CASE WHEN ? = 1 THEN ? ELSE watched_at END, updated_at=? WHERE id=?', [
        position, duration, progress, completed, completed, now, now, existing.id,
      ]);
      return res.json({ historyId: existing.id, progress, completed: !!completed });
    }
    const id = uid('wh');
    db.run('INSERT INTO watch_history (id, profile_id, media_type, movie_id, series_id, episode_id, season_number, episode_number, position_seconds, duration_seconds, progress, completed, watched_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [
      id, req.profile.id, mediaType, movieId, seriesId, episodeId, seasonNumber, episodeNumber, position, duration, progress, completed, now, now,
    ]);
    res.status(201).json({ historyId: id, progress, completed: !!completed });
  });

  /** Reprise : dernier point de lecture pour une vidéo. */
  api.get('/history/resume', (req, res) => {
    const mediaType = req.query.mediaType === 'episode' ? 'episode' : 'movie';
    const refId = mediaType === 'movie' ? req.query.movieId : req.query.episodeId;
    if (!req.profile) return res.json({ positionSeconds: 0, completed: false });
    const h = db.get('SELECT * FROM watch_history WHERE profile_id = ? AND media_type = ? AND COALESCE(movie_id, episode_id) = ?', [req.profile.id, mediaType, refId]);
    res.json(h ? { positionSeconds: h.position_seconds, durationSeconds: h.duration_seconds, progress: h.progress, completed: !!h.completed } : { positionSeconds: 0, completed: false });
  });

  /* --------------------------------- Listes --------------------------------- */

  api.get('/playlists', authRequired, (req, res) => {
    const lang = pickLang(req.query.lang);
    const lists = db.all('SELECT * FROM playlists WHERE profile_id = ? ORDER BY created_at DESC', [req.profile.id]).map((p) => ({
      id: p.id, name: p.name, createdAt: p.created_at,
      items: db.all('SELECT * FROM playlist_items WHERE playlist_id = ? ORDER BY added_at DESC', [p.id]).map((it) => playlistItem(db, it, lang)).filter(Boolean),
    }));
    res.json({ items: lists });
  });

  function playlistItem(db, it, lang) {
    const kind = it.media_type === 'movie' ? 'movie' : 'series';
    const row = db.get(`SELECT * FROM ${kind === 'movie' ? 'movies' : 'series'} WHERE id = ?`, [it.movie_id || it.series_id]);
    return row ? { itemId: it.id, ...cardOf(db, kind, row, lang) } : null;
  }

  api.post('/playlists', authRequired, (req, res) => {
    const name = String(req.body?.name || '').trim().slice(0, 60);
    if (!name) throw new HttpError(400, 'Nom de liste requis.');
    const count = db.get('SELECT COUNT(*) AS n FROM playlists WHERE profile_id = ?', [req.profile.id]).n;
    if (count >= 30) throw new HttpError(400, 'Maximum 30 listes par profil.');
    const id = uid('pl');
    db.run('INSERT INTO playlists (id, profile_id, name, created_at) VALUES (?,?,?,?)', [id, req.profile.id, name, nowIso()]);
    res.status(201).json({ playlist: { id, name, createdAt: nowIso(), items: [] } });
  });

  api.delete('/playlists/:id', authRequired, (req, res) => {
    const pl = db.get('SELECT * FROM playlists WHERE id = ? AND profile_id = ?', [req.params.id, req.profile.id]);
    if (!pl) throw new HttpError(404, 'Liste introuvable.');
    db.run('DELETE FROM playlists WHERE id = ?', [pl.id]);
    res.json({ ok: true });
  });

  api.post('/playlists/:id/items', authRequired, (req, res) => {
    const pl = db.get('SELECT * FROM playlists WHERE id = ? AND profile_id = ?', [req.params.id, req.profile.id]);
    if (!pl) throw new HttpError(404, 'Liste introuvable.');
    const { kind, id } = req.body || {};
    if (kind !== 'movie' && kind !== 'series') throw new HttpError(400, 'Type invalide.');
    const row = db.get(`SELECT id FROM ${kind === 'movie' ? 'movies' : 'series'} WHERE id = ? OR slug = ?`, [id, id]);
    if (!row) throw new HttpError(404, 'Contenu introuvable.');
    const exists = db.get('SELECT id FROM playlist_items WHERE playlist_id = ? AND media_type = ? AND COALESCE(movie_id, series_id) = ?', [pl.id, kind, row.id]);
    if (exists) return res.json({ ok: true, itemId: exists.id });
    const itemId = uid('pi');
    db.run('INSERT INTO playlist_items (id, playlist_id, media_type, movie_id, series_id, added_at) VALUES (?,?,?,?,?,?)', [itemId, pl.id, kind, kind === 'movie' ? row.id : null, kind === 'series' ? row.id : null, nowIso()]);
    res.status(201).json({ ok: true, itemId });
  });

  api.delete('/playlists/:id/items/:itemId', authRequired, (req, res) => {
    const pl = db.get('SELECT * FROM playlists WHERE id = ? AND profile_id = ?', [req.params.id, req.profile.id]);
    if (!pl) throw new HttpError(404, 'Liste introuvable.');
    db.run('DELETE FROM playlist_items WHERE id = ? AND playlist_id = ?', [req.params.itemId, pl.id]);
    res.json({ ok: true });
  });

  /* ------------------------- Source de lecture unifiée ------------------------ */

  api.get('/playlist/:mediaType/:id', (req, res) => {
    const mediaType = req.params.mediaType === 'episode' ? 'episode' : 'movie';
    const lang = pickLang(req.query.lang);
    if (mediaType === 'movie') {
      const d = movieDetail(db, req.params.id, lang);
      return res.json({ mediaType, movie: d, sources: d.sources, subtitles: d.subtitles, audioLangs: d.audioLangs, next: null, prev: null, resume: null, preferences: req.profile ? getPrefs(req.profile.id) : null });
    }
    const d = episodeDetail(db, req.params.id, lang);
    res.json({ mediaType, episode: d, series: d.series, sources: d.sources, subtitles: d.subtitles, audioLangs: d.audioLangs, next: d.next, prev: d.prev, episodes: d.episodes, resume: null, preferences: req.profile ? getPrefs(req.profile.id) : null });
  });

  /* ---------------------------------- Admin ---------------------------------- */

  api.get('/admin/overview', ...adminRequired, (req, res) => {
    const count = (t, w = '1=1') => db.get(`SELECT COUNT(*) AS n FROM ${t} WHERE ${w}`).n;
    const topMovies = db.all("SELECT * FROM movies WHERE status='published' ORDER BY popularity DESC LIMIT 5").map((r) => ({ id: r.id, title: r.title, popularity: r.popularity, rating: r.vote_average, kind: 'movie' }));
    const recentLogs = syncLogs(db, 8);
    const watchByDay = db.all("SELECT SUBSTR(updated_at,1,10) AS day, COUNT(*) AS n FROM watch_history GROUP BY day ORDER BY day DESC LIMIT 7").reverse();
    const byCategory = db.all("SELECT c.id, c.slug, c.name_i18n, (SELECT COUNT(*) FROM movies m WHERE m.category_id = c.id) + (SELECT COUNT(*) FROM series s WHERE s.category_id = c.id) AS total FROM categories c ORDER BY c.sort_order");
    res.json({
      totals: { movies: count('movies'), series: count('series'), episodes: count('episodes'), seasons: count('seasons'), users: count('profiles', 'parent_id IS NULL'), profiles: count('profiles'), favorites: count('favorites'), history: count('watch_history'), sources: count('video_sources'), subtitles: count('subtitles'), people: count('people') },
      featured: db.get('SELECT COUNT(*) AS n FROM featured_content WHERE active = 1').n,
      syncLogs: recentLogs,
      topTitles: topMovies,
      watchByDay,
      byCategory: byCategory.map((c) => ({ id: c.id, slug: c.slug, name: locName(parseJson(c.name_i18n, {}), 'fr', c.slug), total: c.total })),
      providers: providerStatus(),
    });
  });

  api.get('/admin/catalog', ...adminRequired, (req, res) => {
    const type = req.query.type === 'series' ? 'movies_or_series' : req.query.type;
    void type;
    const kind = req.query.type === 'movie' ? 'movie' : req.query.type === 'series' ? 'series' : 'all';
    const q = String(req.query.q || '').trim().toLowerCase();
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(60, Number(req.query.pageSize) || 20);
    const rows = [];
    const like = `%${q}%`;
    if (kind !== 'series') {
      const list = q ? db.all("SELECT * FROM movies WHERE LOWER(title) LIKE ? OR LOWER(country) LIKE ? OR LOWER(status) LIKE ? ORDER BY updated_at DESC", [like, like, like]) : db.all('SELECT * FROM movies ORDER BY updated_at DESC');
      rows.push(...list.map((r) => ({ kind: 'movie', id: r.id, slug: r.slug, title: r.title, categoryId: r.category_id, subcategory: r.subcategory, country: r.country, language: r.original_language, date: r.release_date, rating: r.vote_average, popularity: r.popularity, status: r.status, provider: r.source_provider, externalId: r.external_id, poster: r.poster_url || `/api/img/poster/movie/${r.id}.svg`, updatedAt: r.updated_at, sourceCount: db.get("SELECT COUNT(*) AS n FROM video_sources WHERE media_type='movie' AND movie_id=?", [r.id]).n })));
    }
    if (kind !== 'movie') {
      const list = q ? db.all("SELECT * FROM series WHERE LOWER(title) LIKE ? OR LOWER(country) LIKE ? OR LOWER(status) LIKE ? ORDER BY updated_at DESC", [like, like, like]) : db.all('SELECT * FROM series ORDER BY updated_at DESC');
      rows.push(...list.map((r) => ({ kind: 'series', id: r.id, slug: r.slug, title: r.title, categoryId: r.category_id, subcategory: r.subcategory, country: r.country, language: r.original_language, date: r.first_air_date, rating: r.vote_average, popularity: r.popularity, status: r.status, provider: r.source_provider, externalId: r.external_id, poster: r.poster_url || `/api/img/poster/series/${r.id}.svg`, updatedAt: r.updated_at, seasons: db.get('SELECT COUNT(*) AS n FROM seasons WHERE series_id=?', [r.id]).n, episodes: db.get('SELECT COUNT(*) AS n FROM episodes WHERE series_id=?', [r.id]).n })));
    }
    rows.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    const total = rows.length;
    res.json({ items: rows.slice((page - 1) * pageSize, page * pageSize), total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) });
  });

  const parseI18nField = (value) => {
    if (value === undefined) return undefined;
    if (typeof value === 'object' && value !== null) return value;
    return String(value);
  };
  const buildI18n = (title, body, existing = '{}') => {
    const base = parseJson(existing, {});
    const titleMap = { ...(base.title || {}), fr: title };
    const out = { ...base, title: titleMap, overview: { ...(base.overview || {}) } };
    if (body.overview !== undefined) {
      out.overview.fr = String(body.overview);
      out.overview.en = String(body.overview);
    }
    for (const l of LANGS_EXPORT) {
      if (body[`title_${l}`] && String(body[`title_${l}`]).trim()) out.title[l] = String(body[`title_${l}`]).trim().slice(0, 200);
      if (body[`overview_${l}`] !== undefined && String(body[`overview_${l}`]).trim() !== '') out.overview[l] = String(body[`overview_${l}`]).trim().slice(0, 4000);
    }
    if (out.overview.fr === undefined) out.overview.fr = '';
    if (out.overview.en === undefined) out.overview.en = out.overview.fr;
    return JSON.stringify(out);
  };

  const validateCategory = (categoryId) => {
    const c = db.get('SELECT id FROM categories WHERE id = ? OR slug = ?', [categoryId, categoryId]);
    if (!c) throw new HttpError(400, 'Catégorie inconnue.');
    return c.id;
  };

  const validateGenres = (genres) => {
    const ids = parseIdList(genres);
    return ids.map((slugOrId) => {
      const g = db.get('SELECT id FROM genres WHERE id = ? OR slug = ?', [slugOrId, slugOrId]);
      if (!g) throw new HttpError(400, `Genre inconnu : ${slugOrId}`);
      return g.id;
    });
  };

  const setTitleGenres = (kind, id, genreIds) => {
    const col = kind === 'movie' ? 'movie_id' : 'series_id';
    db.run(`DELETE FROM title_genres WHERE media_type = ? AND ${col} = ?`, [kind, id]);
    for (const gid of genreIds) db.run('INSERT INTO title_genres (id, media_type, movie_id, series_id, genre_id) VALUES (?,?,?,?,?)', [uid('tg'), kind, kind === 'movie' ? id : null, kind === 'series' ? id : null, gid]);
  };

  const ensurePerson = (name) => {
    const clean = String(name || '').trim().slice(0, 120);
    if (!clean) return null;
    let p = db.get('SELECT * FROM people WHERE LOWER(name) = ?', [clean.toLowerCase()]);
    if (!p) {
      const id = `pe_${crypto.createHash('sha1').update(clean.toLowerCase()).digest('hex').slice(0, 12)}`;
      db.run('INSERT INTO people (id, name, role) VALUES (?,?,?)', [id, clean, 'actor']);
      p = { id };
    }
    return p.id;
  };

  const setCredits = (kind, id, castList) => {
    const col = kind === 'movie' ? 'movie_id' : 'series_id';
    const rows = db.all(`SELECT * FROM credits WHERE media_type = ? AND ${col} = ?`, [kind, id]);
    for (const r of rows) db.run('DELETE FROM credits WHERE id = ?', [r.id]);
    for (const c of castList || []) {
      const pid = ensurePerson(c.name);
      if (!pid) continue;
      db.run('INSERT INTO credits (id, media_type, movie_id, series_id, person_id, credit_role, character_name) VALUES (?,?,?,?,?,?,?)', [uid('cr'), kind, kind === 'movie' ? id : null, kind === 'series' ? id : null, pid, c.role === 'director' ? 'director' : 'cast', c.character ? String(c.character).slice(0, 120) : null]);
    }
  };

  const validateMovieBody = (body, partial = false) => {
    const errors = [];
    if (!partial || body.title !== undefined) { if (!String(body.title || '').trim()) errors.push('Le titre est requis.'); }
    if (body.format !== undefined && !['mp4', 'hls'].includes(body.format)) errors.push('Format de lecture invalide.');
    if (body.rating !== undefined && (Number(body.rating) < 0 || Number(body.rating) > 10)) errors.push('La note doit être entre 0 et 10.');
    if (errors.length) throw new HttpError(400, errors.join(' '));
  };

  api.post('/admin/movies', ...adminRequired, (req, res) => {
    const body = req.body || {};
    validateMovieBody(body);
    const id = uid('mv');
    const now = nowIso();
    const title = String(body.title).trim().slice(0, 200);
    const slug = uniqueSlug('movies', slugify(body.slug || title), id);
    const categoryId = validateCategory(body.categoryId || 'films');
    db.run(
      `INSERT INTO movies (id, slug, category_id, title, i18n, release_date, runtime_minutes, country, original_language, content_rating, vote_average, popularity, subcategory, poster_url, backdrop_url, trailer_url, status, source_provider, external_id, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [id, slug, categoryId, title, buildI18n(title, body), body.releaseDate || null, body.runtime ? Number(body.runtime) : null, (body.country || 'international').slice(0, 60), (body.originalLanguage || 'fr').slice(0, 8), body.contentRating || null, Number(body.rating) || 0, Number(body.popularity) || 40, body.subcategory || null, safeImage(body.poster) || null, safeImage(body.backdrop) || null, body.trailerUrl ? safeMediaUrl(body.trailerUrl, 'video') : null, body.status === 'draft' ? 'draft' : 'published', 'admin', null, now, now],
    );
    if (body.genres) setTitleGenres('movie', id, validateGenres(body.genres));
    if (body.cast) setCredits('movie', id, body.cast);
    if (body.source && body.source.url) addSource('movie', id, body.source);
    res.status(201).json({ id, slug, movie: movieDetail(db, id, pickLang(req.query.lang)) });
  });

  api.patch('/admin/movies/:id', ...adminRequired, (req, res) => {
    const row = db.get('SELECT * FROM movies WHERE id = ? OR slug = ?', [req.params.id, req.params.id]);
    if (!row) throw new HttpError(404, 'Film introuvable.');
    const body = req.body || {};
    validateMovieBody(body, true);
    const title = body.title !== undefined ? String(body.title).trim().slice(0, 200) : row.title;
    const i18n = body.title !== undefined || body.overview !== undefined || LANGS_EXPORT.some((l) => body[`title_${l}`] !== undefined || body[`overview_${l}`] !== undefined)
      ? buildI18n(title, body, row.i18n) : row.i18n;
    const slug = body.slug !== undefined ? uniqueSlug('movies', slugify(body.slug || title), row.id) : row.slug;
    db.run(
      `UPDATE movies SET slug=?, category_id=?, title=?, i18n=?, release_date=?, runtime_minutes=?, country=?, original_language=?, content_rating=?, vote_average=?, popularity=?, subcategory=?, poster_url=?, backdrop_url=?, trailer_url=?, status=?, updated_at=? WHERE id=?`,
      [slug, body.categoryId ? validateCategory(body.categoryId) : row.category_id, title, i18n,
        body.releaseDate !== undefined ? body.releaseDate || null : row.release_date,
        body.runtime !== undefined ? (body.runtime ? Number(body.runtime) : null) : row.runtime_minutes,
        body.country !== undefined ? String(body.country).slice(0, 60) : row.country,
        body.originalLanguage !== undefined ? String(body.originalLanguage).slice(0, 8) : row.original_language,
        body.contentRating !== undefined ? body.contentRating || null : row.content_rating,
        body.rating !== undefined ? Number(body.rating) || 0 : row.vote_average,
        body.popularity !== undefined ? Number(body.popularity) || 0 : row.popularity,
        body.subcategory !== undefined ? body.subcategory || null : row.subcategory,
        body.poster !== undefined ? safeImage(body.poster) : row.poster_url,
        body.backdrop !== undefined ? safeImage(body.backdrop) : row.backdrop_url,
        body.trailerUrl !== undefined ? (body.trailerUrl ? safeMediaUrl(body.trailerUrl, 'video') : null) : row.trailer_url,
        body.status !== undefined ? (body.status === 'draft' ? 'draft' : 'published') : row.status,
        nowIso(), row.id],
    );
    if (body.genres !== undefined) setTitleGenres('movie', row.id, validateGenres(body.genres));
    if (body.cast !== undefined) setCredits('movie', row.id, body.cast);
    res.json({ ok: true, movie: movieDetail(db, row.id, pickLang(req.query.lang)) });
  });

  api.delete('/admin/movies/:id', ...adminRequired, (req, res) => {
    const row = db.get('SELECT * FROM movies WHERE id = ? OR slug = ?', [req.params.id, req.params.id]);
    if (!row) throw new HttpError(404, 'Film introuvable.');
    db.run('DELETE FROM movies WHERE id = ?', [row.id]);
    res.json({ ok: true });
  });

  api.post('/admin/series', ...adminRequired, (req, res) => {
    const body = req.body || {};
    if (!String(body.title || '').trim()) throw new HttpError(400, 'Le titre est requis.');
    const id = uid('sr');
    const now = nowIso();
    const title = String(body.title).trim().slice(0, 200);
    const slug = uniqueSlug('series', slugify(body.slug || title), id);
    const categoryId = validateCategory(body.categoryId || 'series');
    db.run(
      `INSERT INTO series (id, slug, category_id, title, i18n, first_air_date, last_air_date, country, original_language, content_rating, vote_average, popularity, subcategory, air_status, poster_url, backdrop_url, trailer_url, status, source_provider, external_id, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [id, slug, categoryId, title, buildI18n(title, body), body.firstAirDate || null, body.lastAirDate || null, (body.country || 'international').slice(0, 60), (body.originalLanguage || 'fr').slice(0, 8), body.contentRating || null, Number(body.rating) || 0, Number(body.popularity) || 40, body.subcategory || null, body.airStatus === 'continuing' ? 'continuing' : 'ended', safeImage(body.poster) || null, safeImage(body.backdrop) || null, body.trailerUrl ? safeMediaUrl(body.trailerUrl, 'video') : null, body.status === 'draft' ? 'draft' : 'published', 'admin', null, now, now],
    );
    if (body.genres) setTitleGenres('series', id, validateGenres(body.genres));
    if (body.cast) setCredits('series', id, body.cast);
    res.status(201).json({ id, slug, series: seriesDetail(db, id, pickLang(req.query.lang)) });
  });

  api.patch('/admin/series/:id', ...adminRequired, (req, res) => {
    const row = db.get('SELECT * FROM series WHERE id = ? OR slug = ?', [req.params.id, req.params.id]);
    if (!row) throw new HttpError(404, 'Série introuvable.');
    const body = req.body || {};
    const title = body.title !== undefined ? String(body.title).trim().slice(0, 200) : row.title;
    if (body.title !== undefined && !title) throw new HttpError(400, 'Le titre est requis.');
    const i18n = body.title !== undefined || body.overview !== undefined || LANGS_EXPORT.some((l) => body[`title_${l}`] !== undefined || body[`overview_${l}`] !== undefined) ? buildI18n(title, body, row.i18n) : row.i18n;
    const slug = body.slug !== undefined ? uniqueSlug('series', slugify(body.slug || title), row.id) : row.slug;
    db.run(
      `UPDATE series SET slug=?, category_id=?, title=?, i18n=?, first_air_date=?, last_air_date=?, country=?, original_language=?, content_rating=?, vote_average=?, popularity=?, subcategory=?, air_status=?, poster_url=?, backdrop_url=?, trailer_url=?, status=?, updated_at=? WHERE id=?`,
      [slug, body.categoryId ? validateCategory(body.categoryId) : row.category_id, title, i18n,
        body.firstAirDate !== undefined ? body.firstAirDate || null : row.first_air_date,
        body.lastAirDate !== undefined ? body.lastAirDate || null : row.last_air_date,
        body.country !== undefined ? String(body.country).slice(0, 60) : row.country,
        body.originalLanguage !== undefined ? String(body.originalLanguage).slice(0, 8) : row.original_language,
        body.contentRating !== undefined ? body.contentRating || null : row.content_rating,
        body.rating !== undefined ? Number(body.rating) || 0 : row.vote_average,
        body.popularity !== undefined ? Number(body.popularity) || 0 : row.popularity,
        body.subcategory !== undefined ? body.subcategory || null : row.subcategory,
        body.airStatus !== undefined ? (body.airStatus === 'continuing' ? 'continuing' : 'ended') : row.air_status,
        body.poster !== undefined ? safeImage(body.poster) : row.poster_url,
        body.backdrop !== undefined ? safeImage(body.backdrop) : row.backdrop_url,
        body.trailerUrl !== undefined ? (body.trailerUrl ? safeMediaUrl(body.trailerUrl, 'video') : null) : row.trailer_url,
        body.status !== undefined ? (body.status === 'draft' ? 'draft' : 'published') : row.status,
        nowIso(), row.id],
    );
    if (body.genres !== undefined) setTitleGenres('series', row.id, validateGenres(body.genres));
    if (body.cast !== undefined) setCredits('series', row.id, body.cast);
    res.json({ ok: true, series: seriesDetail(db, row.id, pickLang(req.query.lang)) });
  });

  api.delete('/admin/series/:id', ...adminRequired, (req, res) => {
    const row = db.get('SELECT * FROM series WHERE id = ? OR slug = ?', [req.params.id, req.params.id]);
    if (!row) throw new HttpError(404, 'Série introuvable.');
    db.run('DELETE FROM series WHERE id = ?', [row.id]);
    res.json({ ok: true });
  });

  /* Saisons */
  api.post('/admin/series/:id/seasons', ...adminRequired, (req, res) => {
    const s = db.get('SELECT * FROM series WHERE id = ? OR slug = ?', [req.params.id, req.params.id]);
    if (!s) throw new HttpError(404, 'Série introuvable.');
    const number = Number(req.body?.seasonNumber);
    if (!Number.isInteger(number) || number < 0) throw new HttpError(400, 'Numéro de saison invalide.');
    if (db.get('SELECT id FROM seasons WHERE series_id = ? AND season_number = ?', [s.id, number])) throw new HttpError(409, 'Cette saison existe déjà.');
    const id = `${s.id}_s${number}_${crypto.randomBytes(3).toString('hex')}`;
    const body = req.body || {};
    const title = String(body.title || `Saison ${number}`).slice(0, 120);
    db.run('INSERT INTO seasons (id, series_id, season_number, title_i18n, overview_i18n, release_date, poster_url) VALUES (?,?,?,?,?,?,?)', [
      id, s.id, number, JSON.stringify({ fr: title, en: body.titleEn ? String(body.titleEn).slice(0, 120) : title, ...localizeAll(body, 'title', title) }), JSON.stringify({ fr: String(body.overview || ''), en: String(body.overviewEn || body.overview || '') }), body.airDate || null, safeImage(body.poster) || null,
    ]);
    res.status(201).json({ id, seasonNumber: number, title, overview: body.overview || '', airDate: body.airDate || null, episodes: [] });
  });

  api.patch('/admin/seasons/:id', ...adminRequired, (req, res) => {
    const s = db.get('SELECT * FROM seasons WHERE id = ?', [req.params.id]);
    if (!s) throw new HttpError(404, 'Saison introuvable.');
    const body = req.body || {};
    const titleMap = parseJson(s.title_i18n, {});
    const overviewMap = parseJson(s.overview_i18n, {});
    if (body.title !== undefined) { titleMap.fr = String(body.title).slice(0, 120); titleMap.en = titleMap.en || titleMap.fr; }
    if (body.overview !== undefined) { overviewMap.fr = String(body.overview); overviewMap.en = overviewMap.en || overviewMap.fr; }
    for (const l of LANGS_EXPORT) {
      if (body[`title_${l}`] !== undefined) titleMap[l] = String(body[`title_${l}`]).slice(0, 120);
      if (body[`overview_${l}`] !== undefined) overviewMap[l] = String(body[`overview_${l}`]);
    }
    if (body.seasonNumber !== undefined) {
      const n = Number(body.seasonNumber);
      if (!Number.isInteger(n) || n < 0) throw new HttpError(400, 'Numéro de saison invalide.');
      if (db.get('SELECT id FROM seasons WHERE series_id = ? AND season_number = ? AND id != ?', [s.series_id, n, s.id])) throw new HttpError(409, 'Numéro de saison déjà utilisé.');
      db.run('UPDATE seasons SET season_number = ? WHERE id = ?', [n, s.id]);
    }
    db.run('UPDATE seasons SET title_i18n=?, overview_i18n=?, release_date=?, poster_url=? WHERE id=?', [
      JSON.stringify(titleMap), JSON.stringify(overviewMap),
      body.airDate !== undefined ? body.airDate || null : s.release_date,
      body.poster !== undefined ? safeImage(body.poster) : s.poster_url, s.id,
    ]);
    res.json({ ok: true });
  });

  api.delete('/admin/seasons/:id', ...adminRequired, (req, res) => {
    const s = db.get('SELECT * FROM seasons WHERE id = ?', [req.params.id]);
    if (!s) throw new HttpError(404, 'Saison introuvable.');
    db.run('DELETE FROM seasons WHERE id = ?', [s.id]);
    res.json({ ok: true });
  });

  function localizeAll(body, field, fallback) {
    const out = {};
    for (const l of LANGS_EXPORT) if (body[`${field}_${l}`]) out[l] = String(body[`${field}_${l}`]).slice(0, 4000);
    if (fallback !== undefined) for (const l of LANGS_EXPORT) if (!out[l]) out[l] = fallback;
    return out;
  }

  /* Épisodes */
  api.post('/admin/seasons/:id/episodes', ...adminRequired, (req, res) => {
    const s = db.get('SELECT * FROM seasons WHERE id = ?', [req.params.id]);
    if (!s) throw new HttpError(404, 'Saison introuvable.');
    const body = req.body || {};
    const number = Number(body.episodeNumber);
    if (!Number.isInteger(number) || number < 1) throw new HttpError(400, 'Numéro d’épisode invalide.');
    if (db.get('SELECT id FROM episodes WHERE season_id = ? AND episode_number = ?', [s.id, number])) throw new HttpError(409, 'Cet épisode existe déjà dans la saison.');
    const id = `${s.id}_e${number}_${crypto.randomBytes(3).toString('hex')}`;
    const title = String(body.title || `Épisode ${number}`).slice(0, 200);
    db.run('INSERT INTO episodes (id, series_id, season_id, episode_number, title_i18n, overview_i18n, runtime_minutes, air_date, thumbnail_url) VALUES (?,?,?,?,?,?,?,?,?)', [
      id, s.series_id, s.id, number,
      JSON.stringify({ fr: title, en: body.titleEn ? String(body.titleEn).slice(0, 200) : title, ...localizeAll(body, 'title') }),
      JSON.stringify({ fr: String(body.overview || ''), en: String(body.overviewEn || body.overview || ''), ...localizeAll(body, 'overview') }),
      body.runtime ? Number(body.runtime) : null, body.airDate || null, safeImage(body.thumbnail) || null,
    ]);
    if (body.source && body.source.url) addSource('episode', id, body.source);
    if (body.subtitles && Array.isArray(body.subtitles)) for (const sub of body.subtitles) addSubtitle('episode', id, sub);
    res.status(201).json({ id, episodeNumber: number, title, overview: body.overview || '', airDate: body.airDate || null, still: `/api/img/still/${id}.svg`, audioLangs: [], subtitleLangs: [], hasVideo: !!(body.source && body.source.url) });
  });

  api.patch('/admin/episodes/:id', ...adminRequired, (req, res) => {
    const ep = db.get('SELECT * FROM episodes WHERE id = ?', [req.params.id]);
    if (!ep) throw new HttpError(404, 'Épisode introuvable.');
    const body = req.body || {};
    const titleMap = parseJson(ep.title_i18n, {});
    const overviewMap = parseJson(ep.overview_i18n, {});
    if (body.title !== undefined) { titleMap.fr = String(body.title).slice(0, 200); titleMap.en = titleMap.en || titleMap.fr; }
    if (body.overview !== undefined) { overviewMap.fr = String(body.overview); overviewMap.en = overviewMap.en || overviewMap.fr; }
    for (const l of LANGS_EXPORT) {
      if (body[`title_${l}`] !== undefined) titleMap[l] = String(body[`title_${l}`]).slice(0, 200);
      if (body[`overview_${l}`] !== undefined) overviewMap[l] = String(body[`overview_${l}`]);
    }
    if (body.episodeNumber !== undefined) {
      const n = Number(body.episodeNumber);
      if (!Number.isInteger(n) || n < 1) throw new HttpError(400, 'Numéro d’épisode invalide.');
      if (db.get('SELECT id FROM episodes WHERE season_id = ? AND episode_number = ? AND id != ?', [ep.season_id, n, ep.id])) throw new HttpError(409, 'Numéro d’épisode déjà utilisé.');
      db.run('UPDATE episodes SET episode_number = ? WHERE id = ?', [n, ep.id]);
    }
    db.run('UPDATE episodes SET title_i18n=?, overview_i18n=?, runtime_minutes=?, air_date=?, thumbnail_url=? WHERE id=?', [
      JSON.stringify(titleMap), JSON.stringify(overviewMap),
      body.runtime !== undefined ? (body.runtime ? Number(body.runtime) : null) : ep.runtime_minutes,
      body.airDate !== undefined ? body.airDate || null : ep.air_date,
      body.thumbnail !== undefined ? safeImage(body.thumbnail) : ep.thumbnail_url, ep.id,
    ]);
    res.json({ ok: true });
  });

  api.delete('/admin/episodes/:id', ...adminRequired, (req, res) => {
    const ep = db.get('SELECT * FROM episodes WHERE id = ?', [req.params.id]);
    if (!ep) throw new HttpError(404, 'Épisode introuvable.');
    db.run('DELETE FROM episodes WHERE id = ?', [ep.id]);
    res.json({ ok: true });
  });

  /* Sources vidéo autorisées */
  function addSource(mediaType, refId, source) {
    const format = source.format === 'hls' ? 'hls' : 'mp4';
    const url = safeMediaUrl(source.url, 'video');
    if (format === 'hls' && !/\.m3u8(\?|$)/i.test(url)) throw new HttpError(400, 'Une source HLS doit pointer vers un fichier .m3u8.');
    if (format === 'mp4' && /\.m3u8(\?|$)/i.test(url)) throw new HttpError(400, 'Cette URL est un flux HLS : choisissez le format HLS.');
    const audio = parseIdList(source.audioLangs || ['fr']);
    const subs = parseIdList(source.subtitleLangs || []);
    const id = uid('vs');
    const isDefault = source.isDefault ? 1 : 0;
    if (isDefault) db.run(`UPDATE video_sources SET is_default = 0 WHERE media_type = ? AND COALESCE(movie_id, episode_id) = ?`, [mediaType, refId]);
    db.run('INSERT INTO video_sources (id, media_type, movie_id, episode_id, label, url, format, quality, audio_langs, subtitle_langs, is_demo, is_default, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', [
      id, mediaType, mediaType === 'movie' ? refId : null, mediaType === 'episode' ? refId : null,
      String(source.label || source.quality || 'Source').slice(0, 120), url, format, String(source.quality || '720p').slice(0, 20),
      JSON.stringify(audio), JSON.stringify(subs), 0, isDefault, nowIso(),
    ]);
    return id;
  }

  api.post('/admin/sources', ...adminRequired, (req, res) => {
    const body = req.body || {};
    const mediaType = body.mediaType === 'episode' ? 'episode' : 'movie';
    const refId = mediaType === 'movie' ? body.movieId : body.episodeId;
    const exists = mediaType === 'movie' ? db.get('SELECT id FROM movies WHERE id = ?', [refId]) : db.get('SELECT id FROM episodes WHERE id = ?', [refId]);
    if (!exists) throw new HttpError(404, 'Contenu introuvable.');
    const id = addSource(mediaType, exists.id, body);
    res.status(201).json({ id, source: db.get('SELECT * FROM video_sources WHERE id = ?', [id]) });
  });

  api.delete('/admin/sources/:id', ...adminRequired, (req, res) => {
    const s = db.get('SELECT * FROM video_sources WHERE id = ?', [req.params.id]);
    if (!s) throw new HttpError(404, 'Source introuvable.');
    db.run('DELETE FROM video_sources WHERE id = ?', [s.id]);
    res.json({ ok: true });
  });

  /* Sous-titres */
  function addSubtitle(mediaType, refId, sub) {
    const lang = String(sub.lang || 'fr').slice(0, 8);
    const src = safeMediaUrl(sub.src, 'subtitle');
    const label = String(sub.label || lang.toUpperCase()).slice(0, 80);
    const id = uid('st');
    if (sub.isDefault) db.run(`UPDATE subtitles SET is_default = 0 WHERE media_type = ? AND COALESCE(movie_id, episode_id) = ?`, [mediaType, refId]);
    db.run('INSERT INTO subtitles (id, media_type, movie_id, episode_id, lang, label, src, is_default) VALUES (?,?,?,?,?,?,?,?)', [
      id, mediaType, mediaType === 'movie' ? refId : null, mediaType === 'episode' ? refId : null, lang, label, src, sub.isDefault ? 1 : 0,
    ]);
    return id;
  }

  api.post('/admin/subtitles', ...adminRequired, (req, res) => {
    const body = req.body || {};
    const mediaType = body.mediaType === 'episode' ? 'episode' : 'movie';
    const refId = mediaType === 'movie' ? body.movieId : body.episodeId;
    const exists = mediaType === 'movie' ? db.get('SELECT id FROM movies WHERE id = ?', [refId]) : db.get('SELECT id FROM episodes WHERE id = ?', [refId]);
    if (!exists) throw new HttpError(404, 'Contenu introuvable.');
    const id = addSubtitle(mediaType, exists.id, body);
    res.status(201).json({ id, subtitle: db.get('SELECT * FROM subtitles WHERE id = ?', [id]) });
  });

  api.delete('/admin/subtitles/:id', ...adminRequired, (req, res) => {
    const s = db.get('SELECT * FROM subtitles WHERE id = ?', [req.params.id]);
    if (!s) throw new HttpError(404, 'Sous-titre introuvable.');
    db.run('DELETE FROM subtitles WHERE id = ?', [s.id]);
    res.json({ ok: true });
  });

  /* Détail admin d'un contenu (saisons, épisodes, sources, sous-titres) */
  api.get('/admin/content/:kind/:id', ...adminRequired, (req, res) => {
    const kind = req.params.kind;
    if (kind === 'movie') {
      const m = db.get('SELECT * FROM movies WHERE id = ?', [req.params.id]);
      if (!m) throw new HttpError(404, 'Film introuvable.');
      res.json({
        kind, id: m.id, slug: m.slug, title: m.title, i18n: parseJson(m.i18n, {}), categoryId: m.category_id, subcategory: m.subcategory, country: m.country, originalLanguage: m.original_language, releaseDate: m.release_date, runtime: m.runtime_minutes, rating: m.vote_average, popularity: m.popularity, status: m.status, contentRating: m.content_rating, trailerUrl: m.trailer_url, poster: m.poster_url, backdrop: m.backdrop_url, provider: m.source_provider, externalId: m.external_id,
        genres: genresOf(db, 'movie', m.id, 'fr').map((g) => g.slug),
        sources: db.all("SELECT * FROM video_sources WHERE media_type='movie' AND movie_id=?", [m.id]).map(sourceOut),
        subtitles: db.all("SELECT * FROM subtitles WHERE media_type='movie' AND movie_id=?", [m.id]),
      });
    }
    const s = db.get('SELECT * FROM series WHERE id = ?', [req.params.id]);
    if (!s) throw new HttpError(404, 'Série introuvable.');
    const seasons = db.all('SELECT * FROM seasons WHERE series_id = ? ORDER BY season_number', [s.id]).map((sea) => ({
      id: sea.id, seasonNumber: sea.season_number, title: parseJson(sea.title_i18n, {}).fr || `Saison ${sea.season_number}`, titleI18n: parseJson(sea.title_i18n, {}), overview: parseJson(sea.overview_i18n, {}).fr || '', airDate: sea.release_date, poster: sea.poster_url,
      episodes: db.all('SELECT * FROM episodes WHERE season_id = ? ORDER BY episode_number', [sea.id]).map((ep) => ({
        id: ep.id, episodeNumber: ep.episode_number, title: parseJson(ep.title_i18n, {}).fr || `Épisode ${ep.episode_number}`, titleI18n: parseJson(ep.title_i18n, {}), overview: parseJson(ep.overview_i18n, {}).fr || '', runtime: ep.runtime_minutes, airDate: ep.air_date, thumbnail: ep.thumbnail_url,
        sources: db.all("SELECT * FROM video_sources WHERE media_type='episode' AND episode_id=?", [ep.id]).map(sourceOut),
        subtitles: db.all("SELECT * FROM subtitles WHERE media_type='episode' AND episode_id=?", [ep.id]),
      })),
    }));
    res.json({
      kind, id: s.id, slug: s.slug, title: s.title, i18n: parseJson(s.i18n, {}), categoryId: s.category_id, subcategory: s.subcategory, country: s.country, originalLanguage: s.original_language, firstAirDate: s.first_air_date, lastAirDate: s.last_air_date, rating: s.vote_average, popularity: s.popularity, status: s.status, contentRating: s.content_rating, airStatus: s.air_status, trailerUrl: s.trailer_url, poster: s.poster_url, backdrop: s.backdrop_url, provider: s.source_provider, externalId: s.external_id,
      genres: genresOf(db, 'series', s.id, 'fr').map((g) => g.slug), seasons,
    });
  });

  function sourceOut(s) {
    return { id: s.id, label: s.label, url: s.url, format: s.format, quality: s.quality, audioLangs: parseJson(s.audio_langs, []), subtitleLangs: parseJson(s.subtitle_langs, []), isDefault: !!s.is_default, isDemo: !!s.is_demo };
  }

  /* Vedettes */
  api.get('/admin/featured', ...adminRequired, (req, res) => {
    const rows = db.all('SELECT * FROM featured_content ORDER BY sort_order ASC').map((f) => {
      const row = f.media_type === 'movie' ? db.get('SELECT * FROM movies WHERE id = ?', [f.movie_id]) : db.get('SELECT * FROM series WHERE id = ?', [f.series_id]);
      return { id: f.id, mediaType: f.media_type, mediaId: f.movie_id || f.series_id, badge: f.badge, tagline: parseJson(f.tagline_i18n, {}).fr || '', sortOrder: f.sort_order, active: !!f.active, title: row?.title || '(supprimé)' };
    });
    res.json({ items: rows });
  });

  api.post('/admin/featured', ...adminRequired, (req, res) => {
    const body = req.body || {};
    const kind = body.mediaType === 'movie' ? 'movie' : 'series';
    const row = db.get(`SELECT id FROM ${kind === 'movie' ? 'movies' : 'series'} WHERE id = ? OR slug = ?`, [body.mediaId || body.id, body.mediaId || body.id]);
    if (!row) throw new HttpError(404, 'Contenu introuvable.');
    if (db.get('SELECT id FROM featured_content WHERE media_type = ? AND COALESCE(movie_id, series_id) = ?', [kind, row.id])) throw new HttpError(409, 'Ce contenu est déjà en vedette.');
    const id = uid('ft');
    db.run('INSERT INTO featured_content (id, media_type, movie_id, series_id, tagline_i18n, badge, sort_order, active, created_at) VALUES (?,?,?,?,?,?,?,?,?)', [
      id, kind, kind === 'movie' ? row.id : null, kind === 'series' ? row.id : null,
      JSON.stringify({ fr: String(body.tagline || ''), en: String(body.taglineEn || body.tagline || ''), ...localizeAll(body, 'tagline') }),
      String(body.badge || 'En vedette').slice(0, 40), Number(body.sortOrder) || 0, 1, nowIso(),
    ]);
    res.status(201).json({ id });
  });

  api.patch('/admin/featured/:id', ...adminRequired, (req, res) => {
    const f = db.get('SELECT * FROM featured_content WHERE id = ?', [req.params.id]);
    if (!f) throw new HttpError(404, 'Vedette introuvable.');
    const body = req.body || {};
    const tagline = parseJson(f.tagline_i18n, {});
    if (body.tagline !== undefined) { tagline.fr = String(body.tagline); tagline.en = tagline.en || tagline.fr; }
    for (const l of LANGS_EXPORT) if (body[`tagline_${l}`] !== undefined) tagline[l] = String(body[`tagline_${l}`]);
    db.run('UPDATE featured_content SET tagline_i18n = ?, badge = ?, sort_order = ?, active = ? WHERE id = ?', [
      JSON.stringify(tagline), body.badge !== undefined ? String(body.badge).slice(0, 40) : f.badge,
      body.sortOrder !== undefined ? Number(body.sortOrder) || 0 : f.sort_order,
      body.active !== undefined ? (body.active ? 1 : 0) : f.active, f.id,
    ]);
    res.json({ ok: true });
  });

  api.delete('/admin/featured/:id', ...adminRequired, (req, res) => {
    db.run('DELETE FROM featured_content WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  });

  /* Genres, catégories, langues */
  api.get('/admin/taxonomy', ...adminRequired, (req, res) => {
    res.json({
      categories: db.all('SELECT * FROM categories ORDER BY sort_order').map((c) => ({ id: c.id, slug: c.slug, nameKey: c.name_key, mediaKind: c.media_kind, icon: c.icon, sortOrder: c.sort_order, nameI18n: parseJson(c.name_i18n, {}), descriptionI18n: parseJson(c.description_i18n, {}) })),
      genres: db.all('SELECT * FROM genres ORDER BY slug').map((g) => ({ id: g.id, slug: g.slug, nameI18n: parseJson(g.name_i18n, {}) })),
      languages: allLanguages(db),
    });
  });

  api.post('/admin/genres', ...adminRequired, (req, res) => {
    const body = req.body || {};
    const slug = slugify(body.slug || body.name || '');
    if (!slug) throw new HttpError(400, 'Nom du genre requis.');
    if (db.get('SELECT id FROM genres WHERE slug = ?', [slug])) throw new HttpError(409, 'Ce genre existe déjà.');
    const id = `gn_${slug}`;
    const map = { fr: String(body.name || body.slug).slice(0, 60), en: String(body.nameEn || body.name || body.slug).slice(0, 60), ...localizeAll(body, 'name') };
    db.run('INSERT INTO genres (id, slug, name_i18n) VALUES (?,?,?)', [id, slug, JSON.stringify(map)]);
    res.status(201).json({ id, slug, nameI18n: map });
  });

  api.patch('/admin/genres/:id', ...adminRequired, (req, res) => {
    const g = db.get('SELECT * FROM genres WHERE id = ? OR slug = ?', [req.params.id, req.params.id]);
    if (!g) throw new HttpError(404, 'Genre introuvable.');
    const body = req.body || {};
    const map = parseJson(g.name_i18n, {});
    if (body.name !== undefined) { map.fr = String(body.name).slice(0, 60); map.en = map.en || map.fr; }
    for (const l of LANGS_EXPORT) if (body[`name_${l}`] !== undefined) map[l] = String(body[`name_${l}`]).slice(0, 60);
    db.run('UPDATE genres SET name_i18n = ? WHERE id = ?', [JSON.stringify(map), g.id]);
    res.json({ ok: true });
  });

  api.delete('/admin/genres/:id', ...adminRequired, (req, res) => {
    const g = db.get('SELECT * FROM genres WHERE id = ? OR slug = ?', [req.params.id, req.params.id]);
    if (!g) throw new HttpError(404, 'Genre introuvable.');
    db.run('DELETE FROM genres WHERE id = ?', [g.id]);
    res.json({ ok: true });
  });

  api.post('/admin/categories', ...adminRequired, (req, res) => {
    const body = req.body || {};
    const slug = slugify(body.slug || body.name || '');
    if (!slug) throw new HttpError(400, 'Nom de catégorie requis.');
    if (db.get('SELECT id FROM categories WHERE slug = ?', [slug])) throw new HttpError(409, 'Cette catégorie existe déjà.');
    const id = `cat_${slug}`;
    const nameMap = { fr: String(body.name || body.slug).slice(0, 60), en: String(body.nameEn || body.name || body.slug).slice(0, 60), ...localizeAll(body, 'name') };
    const descMap = { fr: String(body.description || ''), en: String(body.descriptionEn || body.description || '') };
    db.run('INSERT INTO categories (id, slug, name_key, name_i18n, description_i18n, media_kind, icon, sort_order) VALUES (?,?,?,?,?,?,?,?)', [id, slug, `cat.${slug}`, JSON.stringify(nameMap), JSON.stringify(descMap), body.mediaKind === 'movie' ? 'movie' : body.mediaKind === 'series' ? 'series' : 'mixed', String(body.icon || 'film').slice(0, 30), Number(body.sortOrder) || 99]);
    res.status(201).json({ id, slug, nameI18n: nameMap });
  });

  api.patch('/admin/categories/:id', ...adminRequired, (req, res) => {
    const c = db.get('SELECT * FROM categories WHERE id = ? OR slug = ?', [req.params.id, req.params.id]);
    if (!c) throw new HttpError(404, 'Catégorie introuvable.');
    const body = req.body || {};
    const nameMap = parseJson(c.name_i18n, {});
    const descMap = parseJson(c.description_i18n, {});
    if (body.name !== undefined) { nameMap.fr = String(body.name).slice(0, 60); nameMap.en = nameMap.en || nameMap.fr; }
    if (body.description !== undefined) { descMap.fr = String(body.description); descMap.en = descMap.en || descMap.fr; }
    for (const l of LANGS_EXPORT) {
      if (body[`name_${l}`] !== undefined) nameMap[l] = String(body[`name_${l}`]).slice(0, 60);
      if (body[`description_${l}`] !== undefined) descMap[l] = String(body[`description_${l}`]);
    }
    db.run('UPDATE categories SET name_i18n=?, description_i18n=?, icon=?, sort_order=? WHERE id=?', [JSON.stringify(nameMap), JSON.stringify(descMap), body.icon !== undefined ? String(body.icon).slice(0, 30) : c.icon, body.sortOrder !== undefined ? Number(body.sortOrder) || 0 : c.sort_order, c.id]);
    res.json({ ok: true });
  });

  api.delete('/admin/categories/:id', ...adminRequired, (req, res) => {
    const c = db.get('SELECT * FROM categories WHERE id = ? OR slug = ?', [req.params.id, req.params.id]);
    if (!c) throw new HttpError(404, 'Catégorie introuvable.');
    const used = db.get('SELECT (SELECT COUNT(*) FROM movies WHERE category_id = ?) + (SELECT COUNT(*) FROM series WHERE category_id = ?) AS n', [c.id, c.id]).n;
    if (used > 0) throw new HttpError(409, 'Catégorie non vide : déplacez ou supprimez ses contenus d’abord.');
    db.run('DELETE FROM categories WHERE id = ?', [c.id]);
    res.json({ ok: true });
  });

  api.patch('/admin/languages/:code', ...adminRequired, (req, res) => {
    const l = db.get('SELECT * FROM languages WHERE code = ?', [req.params.code]);
    if (!l) throw new HttpError(404, 'Langue introuvable.');
    const body = req.body || {};
    db.run('UPDATE languages SET name = ?, native_name = ? WHERE code = ?', [body.name !== undefined ? String(body.name).slice(0, 60) : l.name, body.nativeName !== undefined ? String(body.nativeName).slice(0, 60) : l.native_name, l.code]);
    res.json({ ok: true });
  });

  /* Utilisateurs */
  api.get('/admin/users', ...adminRequired, (req, res) => {
    const accounts = db.all('SELECT * FROM profiles WHERE parent_id IS NULL ORDER BY created_at DESC').map((p) => ({
      ...publicProfile(p),
      subProfiles: db.all('SELECT * FROM profiles WHERE parent_id = ?', [p.id]).map(publicProfile),
      historyCount: db.get('SELECT COUNT(*) AS n FROM watch_history WHERE profile_id = ?', [p.id]).n,
      favoritesCount: db.get('SELECT COUNT(*) AS n FROM favorites WHERE profile_id = ?', [p.id]).n,
    }));
    res.json({ items: accounts });
  });

  api.patch('/admin/users/:id', ...adminRequired, (req, res) => {
    const p = db.get('SELECT * FROM profiles WHERE id = ?', [req.params.id]);
    if (!p) throw new HttpError(404, 'Utilisateur introuvable.');
    const body = req.body || {};
    if (body.role !== undefined) {
      if (!['user', 'admin'].includes(body.role)) throw new HttpError(400, 'Rôle invalide.');
      if (p.id === req.account.id && body.role !== 'admin') throw new HttpError(400, 'Vous ne pouvez pas retirer votre propre rôle administrateur.');
      if (p.parent_id) throw new HttpError(400, 'Seul un compte principal peut être administrateur.');
      db.run('UPDATE profiles SET role = ? WHERE id = ?', [body.role, p.id]);
    }
    if (body.status !== undefined) {
      if (!['active', 'suspended'].includes(body.status)) throw new HttpError(400, 'Statut invalide.');
      if (p.id === req.account.id) throw new HttpError(400, 'Vous ne pouvez pas suspendre votre propre compte.');
      db.run('UPDATE profiles SET status = ? WHERE id = ? AND parent_id IS NULL', [body.status, p.id]);
      if (body.status === 'suspended') db.run('UPDATE profiles SET status = ? WHERE parent_id = ?', [body.status, p.id]);
      else db.run('UPDATE profiles SET status = ? WHERE parent_id = ?', ['active', p.id]);
    }
    res.json({ user: publicProfile(db.get('SELECT * FROM profiles WHERE id = ?', [p.id])) });
  });

  api.delete('/admin/users/:id', ...adminRequired, (req, res) => {
    const p = db.get('SELECT * FROM profiles WHERE id = ?', [req.params.id]);
    if (!p) throw new HttpError(404, 'Utilisateur introuvable.');
    if (p.id === req.account.id) throw new HttpError(400, 'Vous ne pouvez pas supprimer votre propre compte.');
    if (p.parent_id) throw new HttpError(400, 'Supprimez le profil depuis le compte parent.');
    db.run('DELETE FROM profiles WHERE id = ?', [p.id]);
    res.json({ ok: true });
  });

  /* Métadonnées : recherche + import + synchronisation */
  api.get('/admin/metadata/providers', ...adminRequired, (req, res) => res.json({ providers: providerStatus(), logs: syncLogs(db, 30) }));

  api.get('/admin/metadata/search', ...adminRequired, async (req, res) => {
    const results = await searchProvider(db, { provider: String(req.query.provider || ''), q: String(req.query.q || ''), kind: req.query.kind, lang: req.query.lang });
    res.json({ provider: req.query.provider, items: results });
  });

  api.post('/admin/metadata/import', ...adminRequired, async (req, res) => {
    const body = req.body || {};
    const result = await importProvider(db, { provider: String(body.provider || ''), externalId: body.externalId, options: body.options || {} });
    res.status(201).json({ result, logs: syncLogs(db, 5) });
  });

  api.post('/admin/metadata/bulk', ...adminRequired, async (req, res) => {
    const body = req.body || {};
    const provider = String(body.provider || '');
    const items = Array.isArray(body.items) ? body.items.slice(0, 25) : [];
    if (!items.length) throw new HttpError(400, 'Aucun élément à importer.');
    const results = [];
    for (const it of items) {
      try {
        const r = await importProvider(db, { provider, externalId: it.externalId ?? it.id, options: { ...(body.options || {}), ...(it.options || {}) } });
        results.push({ ok: true, externalId: it.externalId ?? it.id, ...r });
      } catch (e) {
        results.push({ ok: false, externalId: it.externalId ?? it.id, error: e.message });
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    res.json({ imported: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, results });
  });

  api.post('/admin/metadata/sync', ...adminRequired, async (req, res) => {
    const summary = await runScheduledSync(db);
    res.json({ summary, logs: syncLogs(db, 10) });
  });

  /* Export JSON du catalogue (sauvegarde) */
  api.get('/admin/export', ...adminRequired, (req, res) => {
    res.json({
      exportedAt: nowIso(),
      movies: db.all('SELECT * FROM movies'),
      series: db.all('SELECT * FROM series'),
      seasons: db.all('SELECT * FROM seasons'),
      episodes: db.all('SELECT * FROM episodes'),
      video_sources: db.all('SELECT * FROM video_sources'),
      subtitles: db.all('SELECT * FROM subtitles'),
      featured_content: db.all('SELECT * FROM featured_content'),
    });
  });

  return api;
}

/** Synchronisation planifiée : rafraîchit les titres importés depuis leur fournisseur. */
export async function runScheduledSync(db, limit = 8) {
  const started = Date.now();
  const rows = db.all("SELECT * FROM series WHERE source_provider IN ('tvmaze','anilist','tmdb') AND external_id IS NOT NULL ORDER BY updated_at ASC LIMIT ?", [limit]);
  let updated = 0, failed = 0;
  for (const row of rows) {
    try {
      await importProvider(db, { provider: row.source_provider, externalId: row.external_id, options: { status: row.status, categoryId: row.category_id } });
      updated++;
    } catch {
      failed++;
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  if (!rows.length) {
    db.run("INSERT INTO synchronization_logs (id, provider, action, status, message, items_imported, started_at, finished_at, duration_ms) VALUES (?,?,?,?,?,?,?,?,?)", [
      uid('sy'), 'all', 'scheduled-sync', 'skipped', 'Aucun titre importé à rafraîchir.', 0, new Date(started).toISOString(), nowIso(), Date.now() - started,
    ]);
  }
  return { updated, failed, durationMs: Date.now() - started, checked: rows.length };
}

export function unusedHelper() {
  return { createUpserter, playbackOf, displayCountry };
}
