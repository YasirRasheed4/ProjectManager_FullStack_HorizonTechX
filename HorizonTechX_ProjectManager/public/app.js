const COLS = { todo: 'To do', doing: 'In progress', done: 'Done' };
let project = null, socket = null;
const currentId = () => location.hash.startsWith('#project/') ? +location.hash.split('/')[1] : null;

function connect() {
  if (socket) return;
  socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  socket.onmessage = e => {
    const { projectId, message } = JSON.parse(e.data);
    if (message) toast('🔔 ' + message);
    if (!currentId()) render();
    else if (currentId() === projectId) { refreshBoard(); if ($('#dlg')?.open) loadComments(+$('#dlg').dataset.id); }
  };
  socket.onclose = () => { socket = null; if (me) setTimeout(connect, 2000); };
}

async function home() {
  const list = await api('/projects');
  $('#app').innerHTML = `<form class="card" id="newp"><h3>New project</h3><input name="name" placeholder="Project name" maxlength="60" required>
    <input name="description" placeholder="Short description" maxlength="300"><button>Create project</button></form>
    <div class="grid">${list.map(p => `<a class="card plain" href="#project/${p.id}"><b>${esc(p.name)}</b><p class="muted">${esc(p.description)}</p>
    <progress value="${p.done}" max="${p.total || 1}"></progress><div class="muted">${p.done}/${p.total} tasks done</div></a>`).join('')}</div>`;
  $('#newp').onsubmit = async e => { e.preventDefault(); const p = await api('/projects', 'POST', formData(e.target)); location.hash = 'project/' + p.id; };
}

const memberOptions = sel => '<option value="">Unassigned</option>' + project.members.map(m => `<option value="${m.id}" ${m.id === sel ? 'selected' : ''}>${esc(m.name)}</option>`).join('');

async function board() {
  const owner = () => project.owner_id === me.id;
  project = await api('/projects/' + currentId());
  $('#app').innerHTML = `<a href="#">← All projects</a><h2>${esc(project.name)}</h2><p class="muted">${esc(project.description)}</p>
    <div class="card"><b>Team:</b> <span id="team"></span>
      ${owner() ? `<form class="row nowrap" id="invite"><input name="username" placeholder="Add member by username" required><button>Add</button></form><button class="ghost" id="delp">Delete project</button>` : ''}</div>
    <form class="card" id="newt"><h3>New task</h3><input name="title" placeholder="Task title" maxlength="100" required><input name="description" placeholder="Details" maxlength="1000">
      <div class="row nowrap"><select name="assigneeId" id="assign"></select><input type="date" name="due"></div><button>Add task</button></form>
    <div class="board" id="board"></div><dialog id="dlg"></dialog>`;
  $('#newt').onsubmit = async e => { e.preventDefault(); await api(`/projects/${project.id}/tasks`, 'POST', formData(e.target)); e.target.reset(); refreshBoard(); };
  if (owner()) {
    $('#invite').onsubmit = async e => { e.preventDefault(); await api(`/projects/${project.id}/members`, 'POST', formData(e.target)); e.target.reset(); toast('Member added'); refreshBoard(); };
    $('#delp').onclick = async () => { if (confirm('Delete this project and all its tasks?')) { await api('/projects/' + project.id, 'DELETE'); location.hash = ''; } };
  }
  drawBoard();
}
async function refreshBoard() {
  try { project = await api('/projects/' + currentId()); drawBoard(); } catch { location.hash = ''; }
}
function drawBoard() {
  if (!$('#board')) return;
  $('#team').textContent = project.members.map(m => `${m.name} (@${m.username})`).join(', ');
  const chosen = +$('#assign').value;
  $('#assign').innerHTML = memberOptions(chosen);
  $('#board').innerHTML = Object.entries(COLS).map(([key, label]) => {
    const tasks = project.tasks.filter(t => t.status === key);
    return `<section class="col" data-status="${key}" ondragover="event.preventDefault()" ondrop="drop(event,'${key}')"><h3>${label} (${tasks.length})</h3>
      ${tasks.map(t => `<div class="card task" draggable="true" ondragstart="event.dataTransfer.setData('text',${t.id})"><b>${esc(t.title)}</b>
        <div class="muted">👤 ${esc(t.assignee || 'Unassigned')}${t.due ? ' · 📅 ' + esc(t.due) : ''} · 💬 ${t.comments}</div>
        <select aria-label="Status" onchange="move(${t.id},this.value)">${Object.entries(COLS).map(([k, l]) => `<option value="${k}" ${k === t.status ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <button class="ghost" onclick="openTask(${t.id})">Open</button></div>`).join('')}</section>`;
  }).join('');
}
async function move(id, status) { await api('/tasks/' + id, 'PUT', { status }); refreshBoard(); }
function drop(e, status) { e.preventDefault(); const id = +e.dataTransfer.getData('text'); if (id) move(id, status); }

async function openTask(id) {
  const t = project.tasks.find(t => t.id === id), d = $('#dlg');
  d.dataset.id = id;
  d.innerHTML = `<form id="editt"><h3>Edit task</h3><input name="title" value="${esc(t.title)}" maxlength="100" required>
    <textarea name="description" rows="3" maxlength="1000">${esc(t.description)}</textarea>
    <select name="assigneeId">${memberOptions(t.assignee_id)}</select><input type="date" name="due" value="${esc(t.due)}">
    <button>Save</button><button type="button" class="ghost" id="delt">Delete</button><button type="button" class="ghost" onclick="$('#dlg').close()">Close</button></form>
    <h3>Comments</h3><div id="comments"></div><form class="row nowrap" id="newc"><input name="body" placeholder="Write a comment" maxlength="500" required><button>Send</button></form>`;
  $('#editt').onsubmit = async e => { e.preventDefault(); await api('/tasks/' + id, 'PUT', formData(e.target)); d.close(); refreshBoard(); };
  $('#delt').onclick = async () => { if (confirm('Delete this task?')) { await api('/tasks/' + id, 'DELETE'); d.close(); refreshBoard(); } };
  $('#newc').onsubmit = async e => { e.preventDefault(); await api(`/tasks/${id}/comments`, 'POST', formData(e.target)); e.target.reset(); loadComments(id); refreshBoard(); };
  d.showModal();
  loadComments(id);
}
async function loadComments(id) {
  const list = await api(`/tasks/${id}/comments`);
  if ($('#comments')) $('#comments').innerHTML = list.map(c => `<div class="comment"><b>${esc(c.name)}</b> <span class="muted">${new Date(c.created).toLocaleString()}</span><div>${esc(c.body)}</div></div>`).join('') || '<p class="muted">No comments yet.</p>';
}

async function render() {
  $('#nav').innerHTML = me ? `<b>▦ TaskFlow</b><a href="#">Projects</a><span class="muted">${esc(me.name)} (@${esc(me.username)})</span><button class="ghost" onclick="logout()">Log out</button>` : '<b>▦ TaskFlow</b>';
  if (!me) { socket?.close(); return authView('Sign in to TaskFlow'); }
  connect();
  try { await (currentId() ? board() : home()); } catch { location.hash = ''; }
}
async function boot() { me = (await api('/me')).user; await render(); }
window.onhashchange = render;
boot();
