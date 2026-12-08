const express = require('express');
const http = require('node:http');
const { DatabaseSync } = require('node:sqlite');
const { WebSocketServer } = require('ws');
const setupAuth = require('./auth');

const app = express();
const db = new DatabaseSync(process.env.DB_FILE || 'projects.db');
db.exec('PRAGMA foreign_keys=ON');
app.use(express.json({ limit: '20kb' }), express.static(__dirname + '/public'));
const auth = setupAuth(app, db);

db.exec(`CREATE TABLE IF NOT EXISTS projects(id INTEGER PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, owner_id INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS members(project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE, user_id INTEGER, PRIMARY KEY(project_id,user_id));
  CREATE TABLE IF NOT EXISTS tasks(id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE, title TEXT NOT NULL,
    description TEXT NOT NULL, status TEXT NOT NULL, assignee_id INTEGER, due TEXT);
  CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY, task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE, user_id INTEGER, body TEXT, created INTEGER);`);

const STATUSES = ['todo', 'doing', 'done'];
const server = http.createServer(app);

// ---- Real-time notifications ----
const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 });
server.on('upgrade', (req, socket, head) => {
  const user = auth.userFromReq(req);
  const origin = req.headers.origin;
  const sameOrigin = !origin || URL.parse(origin)?.host === req.headers.host;
  if (!user || !sameOrigin || req.url !== '/ws') return socket.destroy();
  wss.handleUpgrade(req, socket, head, ws => {
    ws.userId = user.id;
    sockets.add(ws);
    ws.on('close', () => sockets.delete(ws));
    ws.on('error', () => {});
  });
});
const sockets = new Set();
function notify(projectId, actor, message, userIds) {
  const ids = userIds || db.prepare('SELECT user_id FROM members WHERE project_id=?').all(projectId).map(m => m.user_id);
  for (const ws of sockets)
    if (ids.includes(ws.userId) && ws.readyState === 1)
      ws.send(JSON.stringify({ projectId, message: ws.userId === actor.id ? '' : message }));
}

// ---- Helpers ----
const text = (v, max) => { const s = String(v || '').trim(); return s && s.length <= max ? s : null; };
const isMember = (pid, uid) => !!db.prepare('SELECT 1 FROM members WHERE project_id=? AND user_id=?').get(pid, uid);
const member = (req, res, next) => {
  req.project = db.prepare('SELECT * FROM projects WHERE id=?').get(req.params.id);
  if (!req.project || !isMember(req.project.id, req.user.id)) return res.status(404).json({ error: 'Project not found' });
  next();
};
const taskAccess = (req, res, next) => {
  req.task = db.prepare('SELECT * FROM tasks WHERE id=?').get(req.params.id);
  if (!req.task || !isMember(req.task.project_id, req.user.id)) return res.status(404).json({ error: 'Task not found' });
  next();
};
function readTask(body, projectId) {
  const title = text(body.title, 100);
  const description = String(body.description || '').trim().slice(0, 1000);
  const status = body.status || 'todo';
  const assignee = body.assigneeId ? Number(body.assigneeId) : null;
  const due = /^\d{4}-\d{2}-\d{2}$/.test(body.due) ? body.due : null;
  if (!title) return { error: 'Task title is required (max 100)' };
  if (!STATUSES.includes(status)) return { error: 'Invalid status' };
  if (assignee && !isMember(projectId, assignee)) return { error: 'Assignee must be a project member' };
  return { title, description, status, assignee, due };
}

// ---- Projects ----
app.get('/api/projects', auth.required, (req, res) => res.json(db.prepare(
  `SELECT p.*, (SELECT COUNT(*) FROM tasks WHERE project_id=p.id) total,
     (SELECT COUNT(*) FROM tasks WHERE project_id=p.id AND status='done') done
   FROM projects p JOIN members m ON m.project_id=p.id WHERE m.user_id=? ORDER BY p.id DESC`).all(req.user.id)));
app.post('/api/projects', auth.required, (req, res) => {
  const name = text(req.body.name, 60);
  if (!name) return res.status(400).json({ error: 'Project name is required (max 60)' });
  const id = Number(db.prepare('INSERT INTO projects(name,description,owner_id) VALUES (?,?,?)')
    .run(name, String(req.body.description || '').trim().slice(0, 300), req.user.id).lastInsertRowid);
  db.prepare('INSERT INTO members VALUES (?,?)').run(id, req.user.id);
  res.status(201).json({ id });
});
app.get('/api/projects/:id', auth.required, member, (req, res) => {
  res.json({ ...req.project,
    members: db.prepare('SELECT u.id,u.username,u.name FROM members m JOIN users u ON u.id=m.user_id WHERE m.project_id=?').all(req.project.id),
    tasks: db.prepare(`SELECT t.*, u.name assignee, (SELECT COUNT(*) FROM comments WHERE task_id=t.id) comments
      FROM tasks t LEFT JOIN users u ON u.id=t.assignee_id WHERE project_id=? ORDER BY t.id`).all(req.project.id) });
});
app.delete('/api/projects/:id', auth.required, member, (req, res) => {
  if (req.project.owner_id !== req.user.id) return res.status(403).json({ error: 'Only the owner can delete the project' });
  const ids = db.prepare('SELECT user_id FROM members WHERE project_id=?').all(req.project.id).map(m => m.user_id);
  db.prepare('DELETE FROM projects WHERE id=?').run(req.project.id);
  notify(req.project.id, req.user, `${req.project.name} was deleted`, ids);
  res.json({ ok: true });
});
app.post('/api/projects/:id/members', auth.required, member, (req, res) => {
  if (req.project.owner_id !== req.user.id) return res.status(403).json({ error: 'Only the owner can add members' });
  const u = db.prepare('SELECT id,name FROM users WHERE username=?').get(String(req.body.username || '').trim().toLowerCase());
  if (!u) return res.status(404).json({ error: 'No user with that username. They need to sign up first.' });
  db.prepare('INSERT OR IGNORE INTO members VALUES (?,?)').run(req.project.id, u.id);
  notify(req.project.id, req.user, `${u.name} joined ${req.project.name}`);
  res.status(201).json({ ok: true });
});

// ---- Tasks and comments ----
app.post('/api/projects/:id/tasks', auth.required, member, (req, res) => {
  const t = readTask(req.body, req.project.id);
  if (t.error) return res.status(400).json(t);
  const r = db.prepare('INSERT INTO tasks(project_id,title,description,status,assignee_id,due) VALUES (?,?,?,?,?,?)')
    .run(req.project.id, t.title, t.description, t.status, t.assignee, t.due);
  notify(req.project.id, req.user, `${req.user.name} added "${t.title}"`);
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});
app.put('/api/tasks/:id', auth.required, taskAccess, (req, res) => {
  const old = req.task;
  const t = readTask({ title: old.title, description: old.description, status: old.status, assigneeId: old.assignee_id, due: old.due, ...req.body }, old.project_id);
  if (t.error) return res.status(400).json(t);
  db.prepare('UPDATE tasks SET title=?,description=?,status=?,assignee_id=?,due=? WHERE id=?')
    .run(t.title, t.description, t.status, t.assignee, t.due, old.id);
  notify(old.project_id, req.user, `${req.user.name} updated "${t.title}"`);
  res.json({ ok: true });
});
app.delete('/api/tasks/:id', auth.required, taskAccess, (req, res) => {
  db.prepare('DELETE FROM tasks WHERE id=?').run(req.task.id);
  notify(req.task.project_id, req.user, `${req.user.name} deleted "${req.task.title}"`);
  res.json({ ok: true });
});
app.get('/api/tasks/:id/comments', auth.required, taskAccess, (req, res) => res.json(db.prepare(
  'SELECT c.body,c.created,u.name FROM comments c JOIN users u ON u.id=c.user_id WHERE task_id=? ORDER BY c.id').all(req.task.id)));
app.post('/api/tasks/:id/comments', auth.required, taskAccess, (req, res) => {
  const body = text(req.body.body, 500);
  if (!body) return res.status(400).json({ error: 'Write 1-500 characters' });
  db.prepare('INSERT INTO comments(task_id,user_id,body,created) VALUES (?,?,?,?)').run(req.task.id, req.user.id, body, Date.now());
  notify(req.task.project_id, req.user, `${req.user.name} commented on "${req.task.title}"`);
  res.status(201).json({ ok: true });
});

if (require.main === module) server.listen(process.env.PORT || 3000, () => console.log(`TaskFlow running at http://localhost:${process.env.PORT || 3000}`));
module.exports = server;
