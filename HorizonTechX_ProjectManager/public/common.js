// Small browser helpers shared by all pages.
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let me = null;

async function api(url, method = 'GET', body) {
  const res = await fetch('/api' + url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { toast(data.error || 'Something went wrong'); throw new Error(data.error); }
  return data;
}
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2500);
}
const formData = f => Object.fromEntries(new FormData(f));
function authView(title) {
  $('#app').innerHTML = `<form class="card auth" id="auth"><h2>${title}</h2>
    <input name="username" placeholder="Username" required autocomplete="username">
    <input name="name" placeholder="Full name (sign up only)">
    <input name="password" type="password" placeholder="Password (min 6)" required autocomplete="current-password">
    <button value="login">Log in</button><button value="register" class="ghost">Create account</button></form>`;
  $('#auth').onsubmit = async e => {
    e.preventDefault();
    await api('/' + e.submitter.value, 'POST', formData(e.target));
    await boot();
  };
}
async function logout() { await api('/logout', 'POST'); me = null; location.hash = ''; await boot(); }
