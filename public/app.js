const AUTH = { logo: `${icon('grid', 26)} TaskFlow`, headline: 'Plan projects with your team.', sub: 'Create boards, assign tasks and see changes the moment a teammate makes them.',
  points: ['Boards with drag-and-drop task cards', 'Assign tasks and set due dates', 'Live notifications over WebSockets'] };
const COLS = [['todo', 'To do', '#94a3b8'], ['doing', 'In progress', '#3b82f6'], ['done', 'Done', '#22c55e']];
let project = null, projects = [], socket = null, notes = [], unread = 0;
const pid = () => location.hash.startsWith('#project/') ? +location.hash.split('/')[1] : null;
const today = () => new Date().toISOString().slice(0, 10);

function connect() {
  if (socket) return;
  socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  socket.onmessage = e => {
    const { projectId, message } = JSON.parse(e.data);
    if (message) { notes.unshift({ message, t: Date.now() }); notes = notes.slice(0, 30); unread++; drawBell(); toast(message); }
    if (!pid()) render(); else if (pid() === projectId) { refreshBoard(); if ($('#dlg')?.open && $('#dlg').dataset.id) loadComments(+$('#dlg').dataset.id); }
  };
  socket.onclose = () => { socket = null; if (me) setTimeout(connect, 2000); };
}
function shell() {
  leaveAuth(); $('#nav').hidden = true;
  if ($('#shell')) return;
  $('#app').innerHTML = `<div id="shell"><aside class="side"><a class="brand" href="#"><i>${icon('grid', 18)}</i> TaskFlow</a>
    <a class="nl" id="nl-home" href="#">${icon('home')} Dashboard</a><div class="sect">Projects</div><div id="plist"></div>
    <div class="me">${avatar(me.name, 34)}<div><b>${esc(me.name)}</b><span>@${esc(me.username)}</span></div><button class="iconbtn" onclick="logout()" aria-label="Sign out">${icon('logout')}</button></div></aside>
    <section class="mainpane"><header class="top"><h1 id="title"></h1><div class="row" id="actions"></div></header><div class="panel" id="panel" hidden></div><div id="content"></div></section></div>
    <dialog id="dlg"></dialog>`;
  $('#actions').innerHTML = `<button class="iconbtn bell" onclick="togglePanel()" aria-label="Notifications">${icon('bell', 21)}<i id="badge" hidden></i></button>`;
}
function drawBell() { const b = $('#badge'); if (!b) return; b.hidden = !unread; b.textContent = unread; if (!$('#panel').hidden) drawPanel(); }
function drawPanel() { $('#panel').innerHTML = `<h3>Notifications</h3>` + (notes.map(n => `<div class="n">${esc(n.message)}<span>${ago(n.t)}</span></div>`).join('') || '<div class="empty"><p>You are all caught up. Teammate activity shows up here live.</p></div>'); }
function togglePanel() { const p = $('#panel'); p.hidden = !p.hidden; if (!p.hidden) { unread = 0; drawBell(); drawPanel(); } }
function drawSide() {
  $('#plist').innerHTML = projects.map(p => `<a class="nl ${pid() === p.id ? 'on' : ''}" href="#project/${p.id}"><span class="dot" style="--h:${hue(p.name)}"></span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.name)}</span></a>`).join('') || '<p class="sm" style="padding:4px 12px;color:#64748b">No projects yet</p>';
  $('#nl-home').classList.toggle('on', !pid());
}
function openDialog(html) { const d = $('#dlg'); d.dataset.id = ''; d.innerHTML = html; d.showModal(); return d; }
const closeDlg = () => $('#dlg').close();

function newProjectDialog() {
  const d = openDialog(`<form class="dlg" id="np"><h3>New project</h3><label>Project name<input name="name" maxlength="60" required placeholder="e.g. Final year project"></label>
    <label>Description<input name="description" maxlength="300" placeholder="What is this project about?"></label>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" onclick="closeDlg()">Cancel</button><button class="btn">Create project</button></div></form>`);
  d.querySelector('input').focus();
  $('#np').onsubmit = async e => { e.preventDefault(); const p = await api('/projects', 'POST', formData(e.target)); closeDlg(); toast('Project created'); location.hash = 'project/' + p.id; };
}
async function home() {
  $('#title').textContent = 'Dashboard';
  const total = projects.reduce((s, p) => s + p.total, 0), done = projects.reduce((s, p) => s + p.done, 0);
  $('#content').innerHTML = `<div class="stats"><div class="stat"><b>${projects.length}</b><span>Projects</span></div><div class="stat"><b>${total - done}</b><span>Open tasks</span></div><div class="stat"><b>${done}</b><span>Completed tasks</span></div></div>
    <div class="sub"><h2>Your projects</h2><button class="btn" onclick="newProjectDialog()">${icon('plus', 16)} New project</button></div>
    <div class="pgrid">${projects.map(p => { const pct = p.total ? Math.round(p.done / p.total * 100) : 0; return `<a class="proj" href="#project/${p.id}" style="--h:${hue(p.name)}">
      <span class="ic">${icon('folder', 20)}</span><div><b>${esc(p.name)}</b><p class="muted sm">${esc(p.description) || 'No description'}</p></div>
      <div class="bar"><i style="width:${pct}%"></i></div><div class="row between muted sm"><span>${p.done} of ${p.total} tasks done</span><span>${pct}%</span></div></a>`; }).join('')}</div>
    ${projects.length ? '' : `<div class="empty"><h3>Create your first project</h3><p>Projects hold your board, tasks and team.</p><button class="btn" onclick="newProjectDialog()">New project</button></div>`}`;
}

const memberOptions = sel => '<option value="">Unassigned</option>' + project.members.map(m => `<option value="${m.id}" ${m.id === sel ? 'selected' : ''}>${esc(m.name)}</option>`).join('');
async function board() {
  project = await api('/projects/' + pid());
  const owner = project.owner_id === me.id;
  $('#title').textContent = project.name;
  $('#content').innerHTML = `<a class="back" href="#">&larr; All projects</a><div class="phead"><p>${esc(project.description) || 'No description yet.'}</p>
    <div class="row"><div class="team" id="team"></div>${owner ? `<button class="btn ghost sm" onclick="inviteDialog()">${icon('plus', 14)} Add member</button><button class="btn danger sm" onclick="deleteProject()">Delete project</button>` : ''}</div></div>
    <div class="board" id="board"></div>`;
  drawBoard();
}
async function refreshBoard() { try { project = await api('/projects/' + pid()); drawBoard(); } catch { location.hash = ''; } }
function drawBoard() {
  if (!$('#board')) return;
  $('#team').innerHTML = project.members.map(m => avatar(m.name, 32)).join('');
  $('#board').innerHTML = COLS.map(([k, label, color]) => {
    const list = project.tasks.filter(t => t.status === k);
    return `<section class="col" data-s="${k}"><div class="ch"><i style="background:${color}"></i>${label}<em>${list.length}</em></div>
      ${list.map(t => `<article class="task" draggable="true" data-id="${t.id}" tabindex="0" onclick="openTask(${t.id})" onkeydown="if(event.key==='Enter')openTask(${t.id})"><b>${esc(t.title)}</b>${t.description ? `<p>${esc(t.description.slice(0, 90))}</p>` : ''}
      <div class="tf">${t.due ? `<span class="chipd ${t.status === 'done' ? 'ok' : t.due < today() ? 'late' : ''}">${icon('calendar', 13)} ${esc(t.due)}</span>` : ''}<span>${icon('comment', 13)} ${t.comments}</span>${t.assignee ? avatar(t.assignee, 24) : ''}</div></article>`).join('')}
      <button class="add" onclick="taskDialog('${k}')">${icon('plus', 14)} Add task</button></section>`;
  }).join('');
  document.querySelectorAll('.task').forEach(el => el.ondragstart = e => e.dataTransfer.setData('text', el.dataset.id));
  document.querySelectorAll('.col').forEach(c => {
    c.ondragover = e => { e.preventDefault(); c.classList.add('over'); };
    c.ondragleave = () => c.classList.remove('over');
    c.ondrop = e => { e.preventDefault(); c.classList.remove('over'); const id = +e.dataTransfer.getData('text'); const t = project.tasks.find(t => t.id === id); if (t && t.status !== c.dataset.s) move(id, c.dataset.s); };
  });
}
async function move(id, status) { await api('/tasks/' + id, 'PUT', { status }); refreshBoard(); }

function taskDialog(status) {
  const d = openDialog(`<form class="dlg" id="nt"><h3>New task</h3><label>Title<input name="title" maxlength="100" required></label><label>Details<textarea name="description" rows="3" maxlength="1000"></textarea></label>
    <div class="two"><label>Assign to<select name="assigneeId">${memberOptions()}</select></label><label>Due date<input type="date" name="due"></label></div><input type="hidden" name="status" value="${status}">
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" onclick="closeDlg()">Cancel</button><button class="btn">Add task</button></div></form>`);
  d.querySelector('input').focus();
  $('#nt').onsubmit = async e => { e.preventDefault(); await api(`/projects/${project.id}/tasks`, 'POST', formData(e.target)); closeDlg(); refreshBoard(); };
}
function inviteDialog() {
  const d = openDialog(`<form class="dlg" id="inv"><h3>Add a team member</h3><p class="muted sm">They need an account first. Enter their username.</p><label>Username<input name="username" required></label>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" onclick="closeDlg()">Cancel</button><button class="btn">Add member</button></div></form>`);
  d.querySelector('input').focus();
  $('#inv').onsubmit = async e => { e.preventDefault(); await api(`/projects/${project.id}/members`, 'POST', formData(e.target)); closeDlg(); toast('Member added'); refreshBoard(); };
}
async function deleteProject() { if (confirm('Delete this project and all of its tasks?')) { await api('/projects/' + project.id, 'DELETE'); toast('Project deleted'); location.hash = ''; } }

function openTask(id) {
  const t = project.tasks.find(t => t.id === id);
  const d = openDialog(`<div class="dlg"><form id="et" style="display:grid;gap:14px"><h3>Task details</h3><label>Title<input name="title" value="${esc(t.title)}" maxlength="100" required></label>
    <label>Details<textarea name="description" rows="3" maxlength="1000">${esc(t.description)}</textarea></label>
    <div class="two"><label>Status<select name="status">${COLS.map(([k, l]) => `<option value="${k}" ${k === t.status ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label>Assign to<select name="assigneeId">${memberOptions(t.assignee_id)}</select></label></div>
    <label>Due date<input type="date" name="due" value="${esc(t.due)}"></label>
    <div class="row between"><button type="button" class="btn danger sm" id="dt">${icon('trash', 14)} Delete task</button><div class="row"><button type="button" class="btn ghost" onclick="closeDlg()">Close</button><button class="btn">Save changes</button></div></div></form>
    <h3 style="font-size:1rem">Comments</h3><div id="comments"></div><form class="row" id="nc"><input name="body" placeholder="Write a comment" maxlength="500" required aria-label="Write a comment"><button class="btn">Send</button></form></div>`);
  d.dataset.id = id;
  $('#et').onsubmit = async e => { e.preventDefault(); await api('/tasks/' + id, 'PUT', formData(e.target)); closeDlg(); refreshBoard(); };
  $('#dt').onclick = async () => { if (confirm('Delete this task?')) { await api('/tasks/' + id, 'DELETE'); closeDlg(); refreshBoard(); } };
  $('#nc').onsubmit = async e => { e.preventDefault(); await api(`/tasks/${id}/comments`, 'POST', formData(e.target)); e.target.reset(); loadComments(id); refreshBoard(); };
  loadComments(id);
}
async function loadComments(id) {
  const list = await api(`/tasks/${id}/comments`);
  if ($('#comments')) $('#comments').innerHTML = list.map(c => `<div class="cmt"><b>${esc(c.name)}</b> <span>${ago(c.created)}</span><br>${esc(c.body)}</div>`).join('') || '<p class="muted sm">No comments yet. Start the discussion.</p>';
}

async function render() {
  if (!me) { socket?.close(); return authView(AUTH); }
  shell(); connect();
  try { projects = await api('/projects'); drawSide(); await (pid() ? board() : home()); } catch { if (location.hash) location.hash = ''; }
}
async function boot() { me = (await api('/me')).user; $('#app').innerHTML = ''; await render(); }
window.onhashchange = render;
boot();
