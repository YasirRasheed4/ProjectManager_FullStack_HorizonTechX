// Shared browser helpers.
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let me = null;

const ICONS = {
  cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 7H6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>',
  comment: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  home: '<path d="m3 11 9-8 9 8"/><path d="M5 10v10h14V10"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  compass: '<circle cx="12" cy="12" r="10"/><path d="m16 8-2 6-6 2 2-6z"/>',
  package: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  check: '<path d="m5 12 5 5L20 7"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
  truck: '<path d="M1 3h15v13H1zM16 8h4l3 3v5h-7z"/><circle cx="5.5" cy="18.5" r="2"/><circle cx="18.5" cy="18.5" r="2"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  refresh: '<path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.5 9a9 9 0 0 1 15-3.4L23 10M1 14l4.5 4.4A9 9 0 0 0 20.5 15"/>',
  circle: '<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'
};
const icon = (n, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const hue = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
const initials = n => String(n).trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
const avatar = (name, size = 40) => `<span class="av" style="--h:${hue(name)};width:${size}px;height:${size}px;font-size:${Math.round(size * .38)}px" title="${esc(name)}">${esc(initials(name))}</span>`;
const ago = t => {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + 'm';
  if (s < 86400) return Math.floor(s / 3600) + 'h';
  if (s < 604800) return Math.floor(s / 86400) + 'd';
  return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

async function api(url, method = 'GET', body) {
  const res = await fetch('/api' + url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { toast(data.error || 'Something went wrong. Try again.'); throw new Error(data.error); }
  return data;
}
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2800);
}
const formData = f => Object.fromEntries(new FormData(f));
const leaveAuth = () => { document.body.classList.remove('auth'); $('#nav').hidden = false; };

// Sign-in / sign-up screen. `o` = { logo, headline, sub, points[], back }
function authView(o, mode = 'login') {
  document.body.classList.add('auth');
  $('#nav').hidden = true;
  const login = mode === 'login';
  $('#app').innerHTML = `<div class="authwrap"><aside class="authside"><div class="logo">${o.logo}</div><h1>${o.headline}</h1><p>${o.sub}</p>
    <ul>${o.points.map(p => `<li>${icon('check', 18)} ${p}</li>`).join('')}</ul></aside>
    <section class="authmain"><form class="authform" id="auth"><h2>${login ? 'Welcome back' : 'Create your account'}</h2>
      <div class="tabs" role="tablist"><button type="button" data-m="login" class="${login ? 'on' : ''}">Sign in</button><button type="button" data-m="register" class="${login ? '' : 'on'}">Sign up</button></div>
      ${login ? '' : '<label>Full name<input name="name" required maxlength="50" autocomplete="name"></label>'}
      <label>Username<input name="username" required minlength="3" maxlength="20" autocomplete="username" placeholder="letters, numbers, _"></label>
      <label>Password<input name="password" type="password" required minlength="6" autocomplete="${login ? 'current-password' : 'new-password'}" placeholder="At least 6 characters"></label>
      <button class="btn lg block">${login ? 'Sign in' : 'Create account'}</button>
      ${o.back ? '<a class="muted sm" href="#">Back to the store</a>' : ''}</form></section></div>`;
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => authView(o, b.dataset.m));
  $('#auth').onsubmit = async e => {
    e.preventDefault();
    await api('/' + mode, 'POST', formData(e.target));
    await boot();
  };
  $('#auth input').focus();
}
async function logout() { await api('/logout', 'POST'); me = null; location.hash = ''; await boot(); }
