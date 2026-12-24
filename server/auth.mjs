/**
 * FOX MOVIE — authentification gratuite et contrôle d'accès.
 *  - Mots de passe : scrypt (node:crypto), sel aléatoire 16 octets.
 *  - Sessions : jeton signé HMAC-SHA256 (30 jours), secret stocké côté serveur.
 *  - Aucun paiement, aucune formule premium, aucune passerelle de facturation.
 */
import crypto from 'node:crypto';
import { HttpError, uid, nowIso } from './db.mjs';

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password, hash, salt) {
  if (!hash || !salt) return false;
  const candidate = crypto.scryptSync(String(password), salt, 64);
  const expected = Buffer.from(hash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

export function createAuth(db) {
  const secretRow = db.get("SELECT value FROM meta WHERE key = 'auth_secret'");
  const secret = secretRow ? secretRow.value : 'dev-secret';

  const sign = (payload) => {
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
    return `${body}.${sig}`;
  };

  const verify = (token) => {
    if (!token || typeof token !== 'string' || !token.includes('.')) return null;
    const [body, sig] = token.split('.');
    const expected = crypto.createHmac('sha256', secret).update(body).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    try {
      const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
      if (!payload.exp || payload.exp < Date.now()) return null;
      return payload;
    } catch {
      return null;
    }
  };

  /** Récupère le profil actif à partir de l'entête Authorization. */
  const resolveProfile = (req) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    const payload = verify(token);
    if (!payload) return null;
    const account = db.get('SELECT * FROM profiles WHERE id = ? AND parent_id IS NULL', [payload.sub]);
    if (!account || account.status !== 'active') return null;
    if (payload.pid && payload.pid !== payload.sub) {
      const sub = db.get('SELECT * FROM profiles WHERE id = ? AND parent_id = ?', [payload.pid, account.id]);
      if (!sub) return null;
      return { account, profile: sub, token };
    }
    return { account, profile: account, token };
  };

  const logoutAll = () => {};

  return {
    sign,
    verify,
    resolveProfile,
    logoutAll,
    issueToken(account, profileId) {
      return sign({
        sub: account.id,
        pid: profileId || account.id,
        iat: Date.now(),
        exp: Date.now() + SESSION_TTL_MS,
      });
    },
    refreshToken(account, profileId) {
      return this.issueToken(account, profileId);
    },
  };
}

export function requireAuth(db) {
  return (req, res, next) => {
    const ctx = db.__auth.resolveProfile(req);
    if (!ctx) return res.status(401).json({ error: 'auth_required', message: 'Connexion requise.' });
    req.account = ctx.account;
    req.profile = ctx.profile;
    next();
  };
}

export function requireAdmin(req, res, next) {
  if (!req.account || req.account.role !== 'admin') {
    return res.status(403).json({ error: 'forbidden', message: 'Accès administrateur requis.' });
  }
  next();
}

export function registerAccount(db, { email, password, name, country }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) throw new HttpError(400, 'Adresse e-mail invalide.');
  if (!password || String(password).length < 8) throw new HttpError(400, 'Le mot de passe doit contenir au moins 8 caractères.');
  if (db.get('SELECT id FROM profiles WHERE email = ?', [cleanEmail])) throw new HttpError(409, 'Un compte existe déjà avec cette adresse e-mail.');

  const { hash, salt } = hashPassword(password);
  const id = uid('pf');
  const now = nowIso();
  const displayName = String(name || cleanEmail.split('@')[0]).slice(0, 40);
  db.run(
    "INSERT INTO profiles (id, email, password_hash, password_salt, name, avatar, role, country, created_at, last_login_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
    [id, cleanEmail, hash, salt, displayName, 'gold', 'user', country || 'international', now, now],
  );
  db.run('INSERT INTO user_preferences (profile_id, updated_at) VALUES (?,?)', [id, now]);
  return db.get('SELECT * FROM profiles WHERE id = ?', [id]);
}

export function authenticate(db, { email, password }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const account = db.get('SELECT * FROM profiles WHERE email = ? AND parent_id IS NULL', [cleanEmail]);
  if (!account || !verifyPassword(password, account.password_hash, account.password_salt)) {
    throw new HttpError(401, 'E-mail ou mot de passe incorrect.');
  }
  if (account.status !== 'active') throw new HttpError(403, 'Ce compte est suspendu.');
  db.run('UPDATE profiles SET last_login_at = ? WHERE id = ?', [nowIso(), account.id]);
  return account;
}

export function ensureSeedAccounts(db) {
  const now = nowIso();
  const created = [];
  if (!db.get('SELECT id FROM profiles WHERE email = ?', ['admin@foxmovie.app'])) {
    const { hash, salt } = hashPassword(process.env.ADMIN_PASSWORD || 'FoxMovie-Admin-2026');
    db.run(
      "INSERT INTO profiles (id, email, password_hash, password_salt, name, avatar, role, country, created_at) VALUES (?,?,?,?,?,?,?,?,?)",
      ['pf_admin', 'admin@foxmovie.app', hash, salt, 'Administrateur FOX', 'crown', 'admin', 'international', now],
    );
    db.run('INSERT INTO user_preferences (profile_id, updated_at) VALUES (?,?)', ['pf_admin', now]);
    created.push('admin@foxmovie.app');
  }
  if (!db.get('SELECT id FROM profiles WHERE email = ?', ['demo@foxmovie.app'])) {
    const { hash, salt } = hashPassword(process.env.DEMO_PASSWORD || 'FoxMovie-Demo-2026');
    db.run(
      "INSERT INTO profiles (id, email, password_hash, password_salt, name, avatar, role, country, created_at) VALUES (?,?,?,?,?,?,?,?,?)",
      ['pf_demo', 'demo@foxmovie.app', hash, salt, 'Cinéphile Démo', 'star', 'user', 'HT', now],
    );
    db.run('INSERT INTO user_preferences (profile_id, updated_at) VALUES (?,?)', ['pf_demo', now]);
    db.run("INSERT INTO profiles (id, parent_id, name, avatar, is_kids, created_at) VALUES (?,?,?,?,?,?)", [
      'pf_demo_kids', 'pf_demo', 'Espace Enfants', 'panda', 1, now,
    ]);
    db.run('INSERT INTO user_preferences (profile_id, updated_at) VALUES (?,?)', ['pf_demo_kids', now]);
    created.push('demo@foxmovie.app');
  }
  return created;
}
