/**
 * FOX MOVIE — serveur unique (API REST + application React compilée).
 * Écoute sur 0.0.0.0 et process.env.PORT. Aucune intégration de paiement.
 */
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase, HttpError } from './db.mjs';
import { seedCatalog } from './seed.mjs';
import { createAuth, ensureSeedAccounts } from './auth.mjs';
import { createApi, runScheduledSync } from './api.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const db = await openDatabase();
db.__auth = createAuth(db);

// Amorçage idempotent : catalogue international + comptes de démonstration gratuits.
if (db.get('SELECT COUNT(*) AS n FROM movies').n === 0 && db.get('SELECT COUNT(*) AS n FROM series').n === 0) {
  seedCatalog(db);
}
ensureSeedAccounts(db);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: https:; media-src 'self' https: blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; script-src 'self'; connect-src 'self' https:; frame-ancestors 'none'; base-uri 'self'");
  next();
});

app.use(express.json({ limit: '6mb' }));

const api = createApi(db);
app.use('/api', api);

// API : 404 JSON pour toute route inconnue.
app.use('/api', (req, res) => res.status(404).json({ error: 'not_found', message: 'Route API introuvable.' }));

// Gestion centralisée des erreurs (HttpError → statut + message propre).
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.code || 'error', message: err.message });
  if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'payload_too_large', message: 'Requête trop volumineuse.' });
  if (err instanceof SyntaxError && 'body' in err) return res.status(400).json({ error: 'bad_json', message: 'Corps JSON invalide.' });
  console.error('[FOX MOVIE] erreur serveur:', err);
  res.status(500).json({ error: 'server_error', message: 'Erreur interne du serveur.' });
});

// Application compilée (Vite) + repli SPA.
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST, { maxAge: '1h', index: false, etag: true }));
  app.get(/^(?!\/api\/).*/, (req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(DIST, 'index.html'));
  });
} else {
  app.use(express.static(PUBLIC, { index: false }));
  app.get('/', (req, res) => {
    res.status(200).type('html').send('<!doctype html><html lang="fr"><meta charset="utf-8"><body style="background:#07070a;color:#f4d68a;font-family:Georgia,serif;padding:48px"><h1>FOX MOVIE</h1><p>THE WORLD OF ENTERTAINMENT.</p><p>L’interface n’est pas encore compilée : exécutez <code>npm run build</code>. L’API est disponible sur <code>/api/health</code>.</p></body></html>');
  });
}

// Mise à jour automatique programmée des métadonnées importées.
const SYNC_HOURS = Number(process.env.SYNC_INTERVAL_HOURS ?? 12);
let syncTimer = null;
if (SYNC_HOURS > 0) {
  const intervalMs = Math.max(1, SYNC_HOURS) * 60 * 60 * 1000;
  syncTimer = setInterval(() => {
    runScheduledSync(db).catch((e) => console.error('[FOX MOVIE] synchronisation planifiée en échec:', e.message));
  }, intervalMs);
  syncTimer.unref?.();
}

const server = app.listen(PORT, HOST, () => {
  console.log(`✦ FOX MOVIE — THE WORLD OF ENTERTAINMENT.`);
  console.log(`  Serveur prêt sur http://${HOST}:${PORT} (base: ${db.driver}, ${db.get('SELECT COUNT(*) AS n FROM movies').n} films / ${db.get('SELECT COUNT(*) AS n FROM series').n} séries / ${db.get('SELECT COUNT(*) AS n FROM episodes').n} épisodes)`);
  console.log(`  Plateforme 100% gratuite — aucun paiement, aucun abonnement.`);
  if (SYNC_HOURS > 0) console.log(`  Synchronisation métadonnées planifiée toutes les ${Math.max(1, SYNC_HOURS)} h.`);
});

function shutdown() {
  if (syncTimer) clearInterval(syncTimer);
  server.close(() => {
    try { db.close?.(); } catch { /* ignore */ }
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
