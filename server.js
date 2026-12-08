const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const setupAuth = require('./auth');

const app = express();
const db = new DatabaseSync(process.env.DB_FILE || 'social.db');
db.exec('PRAGMA foreign_keys=ON');
app.use(express.json({ limit: '20kb' }), express.static(__dirname + '/public'));
const auth = setupAuth(app, db);

db.exec(`CREATE TABLE IF NOT EXISTS posts(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY, post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, user_id INTEGER NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS likes(post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, user_id INTEGER NOT NULL, PRIMARY KEY(post_id,user_id));
  CREATE TABLE IF NOT EXISTS followers(follower_id INTEGER, followed_id INTEGER, PRIMARY KEY(follower_id,followed_id));`);

const text = (v, max) => { const s = String(v || '').trim(); return s && s.length <= max ? s : null; };
const findPost = id => db.prepare('SELECT * FROM posts WHERE id=?').get(id);

function listPosts(viewer, where, ...args) {
  const comments = db.prepare('SELECT c.id,c.body,c.created,u.username,u.name FROM comments c JOIN users u ON u.id=c.user_id WHERE post_id=? ORDER BY c.id');
  return db.prepare(`SELECT p.id,p.body,p.created,u.username,u.name,
      (SELECT COUNT(*) FROM likes WHERE post_id=p.id) likes,
      EXISTS(SELECT 1 FROM likes WHERE post_id=p.id AND user_id=?) liked
    FROM posts p JOIN users u ON u.id=p.user_id ${where} ORDER BY p.id DESC LIMIT 100`)
    .all(viewer, ...args).map(p => ({ ...p, comments: comments.all(p.id) }));
}

app.get('/api/posts', auth.required, (req, res) => {
  const me = req.user.id;
  res.json(req.query.feed === 'following'
    ? listPosts(me, 'WHERE p.user_id=? OR p.user_id IN (SELECT followed_id FROM followers WHERE follower_id=?)', me, me)
    : listPosts(me, ''));
});
app.post('/api/posts', auth.required, (req, res) => {
  const body = text(req.body.body, 500);
  if (!body) return res.status(400).json({ error: 'Write 1-500 characters' });
  const r = db.prepare('INSERT INTO posts(user_id,body,created) VALUES (?,?,?)').run(req.user.id, body, Date.now());
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});
app.delete('/api/posts/:id', auth.required, (req, res) => {
  const r = db.prepare('DELETE FROM posts WHERE id=? AND user_id=?').run(req.params.id, req.user.id);
  r.changes ? res.json({ ok: true }) : res.status(403).json({ error: 'You can only delete your own posts' });
});
app.post('/api/posts/:id/like', auth.required, (req, res) => {
  const p = findPost(req.params.id);
  if (!p) return res.status(404).json({ error: 'Post not found' });
  const removed = db.prepare('DELETE FROM likes WHERE post_id=? AND user_id=?').run(p.id, req.user.id).changes;
  if (!removed) db.prepare('INSERT INTO likes VALUES (?,?)').run(p.id, req.user.id);
  res.json({ liked: !removed });
});
app.post('/api/posts/:id/comments', auth.required, (req, res) => {
  const p = findPost(req.params.id), body = text(req.body.body, 300);
  if (!p) return res.status(404).json({ error: 'Post not found' });
  if (!body) return res.status(400).json({ error: 'Write 1-300 characters' });
  db.prepare('INSERT INTO comments(post_id,user_id,body,created) VALUES (?,?,?,?)').run(p.id, req.user.id, body, Date.now());
  res.status(201).json({ ok: true });
});

app.get('/api/users', auth.required, (req, res) => {
  res.json(db.prepare(`SELECT u.username,u.name,u.bio, EXISTS(SELECT 1 FROM followers WHERE follower_id=? AND followed_id=u.id) following
    FROM users u WHERE u.id<>? ORDER BY u.name LIMIT 200`).all(req.user.id, req.user.id));
});
app.get('/api/users/:username', auth.required, (req, res) => {
  const u = db.prepare('SELECT id,username,name,bio FROM users WHERE username=?').get(req.params.username);
  if (!u) return res.status(404).json({ error: 'User not found' });
  const count = sql => db.prepare(sql).get(u.id).n;
  res.json({ ...u,
    followers: count('SELECT COUNT(*) n FROM followers WHERE followed_id=?'),
    following: count('SELECT COUNT(*) n FROM followers WHERE follower_id=?'),
    isFollowing: !!db.prepare('SELECT 1 FROM followers WHERE follower_id=? AND followed_id=?').get(req.user.id, u.id),
    posts: listPosts(req.user.id, 'WHERE p.user_id=?', u.id) });
});
app.post('/api/users/:username/follow', auth.required, (req, res) => {
  const u = db.prepare('SELECT id FROM users WHERE username=?').get(req.params.username);
  if (!u) return res.status(404).json({ error: 'User not found' });
  if (u.id === req.user.id) return res.status(400).json({ error: 'You cannot follow yourself' });
  const removed = db.prepare('DELETE FROM followers WHERE follower_id=? AND followed_id=?').run(req.user.id, u.id).changes;
  if (!removed) db.prepare('INSERT INTO followers VALUES (?,?)').run(req.user.id, u.id);
  res.json({ following: !removed });
});
app.put('/api/profile', auth.required, (req, res) => {
  const name = text(req.body.name, 50), bio = String(req.body.bio || '').trim().slice(0, 160);
  if (!name) return res.status(400).json({ error: 'Name is required' });
  db.prepare('UPDATE users SET name=?, bio=? WHERE id=?').run(name, bio, req.user.id);
  res.json({ ok: true });
});

if (require.main === module) app.listen(process.env.PORT || 3000, () => console.log(`Circle running at http://localhost:${process.env.PORT || 3000}`));
module.exports = app;
