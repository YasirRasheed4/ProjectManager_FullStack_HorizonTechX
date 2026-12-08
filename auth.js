// Authentication: scrypt password hashes + random session tokens in an HttpOnly cookie.
const crypto = require('node:crypto');
const WEEK = 7 * 24 * 3600 * 1000;

const hash = (pw, salt) => crypto.scryptSync(pw, salt, 64).toString('hex');
const readToken = req => /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1];

module.exports = function setupAuth(app, db) {
  db.exec(`CREATE TABLE IF NOT EXISTS users(
      id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
      bio TEXT NOT NULL DEFAULT '', salt TEXT NOT NULL, hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires INTEGER NOT NULL);`);

  const userFromReq = req => db.prepare(
    `SELECT u.id, u.username, u.name, u.bio FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND s.expires > ?`).get(readToken(req) || '', Date.now());

  function login(res, userId) {
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(token, userId, Date.now() + WEEK);
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    res.setHeader('Set-Cookie', `sid=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${WEEK / 1000}${secure}`);
  }

  app.post('/api/register', (req, res) => {
    const username = String(req.body.username || '').trim().toLowerCase();
    const name = String(req.body.name || '').trim();
    const password = String(req.body.password || '');
    if (!/^[a-z0-9_]{3,20}$/.test(username)) return res.status(400).json({ error: 'Username: 3-20 letters, numbers or _' });
    if (!name || name.length > 50) return res.status(400).json({ error: 'Enter your name (max 50 characters)' });
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    if (db.prepare('SELECT 1 FROM users WHERE username=?').get(username)) return res.status(409).json({ error: 'Username already taken' });
    const salt = crypto.randomBytes(16).toString('hex');
    const r = db.prepare('INSERT INTO users(username,name,salt,hash) VALUES (?,?,?,?)').run(username, name, salt, hash(password, salt));
    login(res, Number(r.lastInsertRowid));
    res.status(201).json({ ok: true });
  });

  app.post('/api/login', (req, res) => {
    const u = db.prepare('SELECT * FROM users WHERE username=?').get(String(req.body.username || '').trim().toLowerCase());
    const ok = u && crypto.timingSafeEqual(Buffer.from(u.hash), Buffer.from(hash(String(req.body.password || ''), u.salt)));
    if (!ok) return res.status(401).json({ error: 'Wrong username or password' });
    login(res, u.id);
    res.json({ ok: true });
  });

  app.post('/api/logout', (req, res) => {
    db.prepare('DELETE FROM sessions WHERE token=?').run(readToken(req) || '');
    res.setHeader('Set-Cookie', 'sid=; Path=/; Max-Age=0');
    res.json({ ok: true });
  });

  app.get('/api/me', (req, res) => res.json({ user: userFromReq(req) || null }));

  const required = (req, res, next) => {
    req.user = userFromReq(req);
    if (!req.user) return res.status(401).json({ error: 'Please log in first' });
    next();
  };
  return { required, userFromReq };
};
