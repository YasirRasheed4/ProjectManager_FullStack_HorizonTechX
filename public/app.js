const link = u => `<a href="#user/${esc(u.username)}"><b>${esc(u.name)}</b></a> <span class="muted">@${esc(u.username)}</span>`;
const when = t => new Date(t).toLocaleString();

const postCard = p => `<article class="card">${link(p)}<div class="muted">${when(p.created)}</div><p class="body">${esc(p.body)}</p>
  <button class="${p.liked ? '' : 'ghost'}" onclick="like(${p.id})">♥ ${p.likes}</button>
  ${p.username === me.username ? `<button class="ghost" onclick="removePost(${p.id})">Delete</button>` : ''}
  ${p.comments.map(c => `<div class="comment">${link(c)}<div>${esc(c.body)}</div></div>`).join('')}
  <form class="row nowrap" onsubmit="comment(event,${p.id})"><input name="body" placeholder="Write a comment" maxlength="300" required><button>Send</button></form></article>`;

async function like(id) { await api(`/posts/${id}/like`, 'POST'); render(); }
async function removePost(id) { if (confirm('Delete this post?')) { await api('/posts/' + id, 'DELETE'); render(); } }
async function comment(e, id) { e.preventDefault(); await api(`/posts/${id}/comments`, 'POST', formData(e.target)); render(); }
async function follow(username) { await api(`/users/${username}/follow`, 'POST'); render(); }

async function feed(type) {
  const posts = await api('/posts?feed=' + type);
  $('#app').innerHTML = `<form class="card" id="new"><textarea name="body" rows="3" maxlength="500" placeholder="What's on your mind?" required></textarea><button>Post</button></form>
    ${posts.map(postCard).join('') || '<p class="muted">Nothing here yet.</p>'}`;
  $('#new').onsubmit = async e => { e.preventDefault(); await api('/posts', 'POST', formData(e.target)); render(); };
}
const views = {
  '': () => feed('all'),
  following: () => feed('following'),
  people: async () => {
    const users = await api('/users');
    $('#app').innerHTML = '<h2>People</h2>' + (users.map(u => `<div class="card row between"><div>${link(u)}<div class="muted">${esc(u.bio)}</div></div>
      <button class="${u.following ? 'ghost' : ''}" onclick="follow('${esc(u.username)}')">${u.following ? 'Unfollow' : 'Follow'}</button></div>`).join('') || '<p class="muted">No other users yet.</p>');
  },
  user: async name => {
    const u = await api('/users/' + encodeURIComponent(name)), own = u.username === me.username;
    $('#app').innerHTML = `<div class="card"><h2>${esc(u.name)}</h2><div class="muted">@${esc(u.username)}</div><p>${esc(u.bio)}</p>
      <p><b>${u.posts.length}</b> posts · <b>${u.followers}</b> followers · <b>${u.following}</b> following</p>
      ${own ? `<form id="edit"><input name="name" value="${esc(u.name)}" maxlength="50" required><input name="bio" value="${esc(u.bio)}" maxlength="160" placeholder="Bio"><button>Save profile</button></form>`
        : `<button onclick="follow('${esc(u.username)}')">${u.isFollowing ? 'Unfollow' : 'Follow'}</button>`}</div>${u.posts.map(postCard).join('')}`;
    if (own) $('#edit').onsubmit = async e => { e.preventDefault(); await api('/profile', 'PUT', formData(e.target)); toast('Profile saved'); await boot(); };
  }
};
async function render() {
  $('#nav').innerHTML = me ? `<b>◯ Circle</b><a href="#">Explore</a><a href="#following">Following</a><a href="#people">People</a><a href="#user/${esc(me.username)}">My profile</a><button class="ghost" onclick="logout()">Log out</button>` : '<b>◯ Circle</b>';
  if (!me) return authView('Join Circle');
  const [v, arg] = location.hash.slice(1).split('/');
  const y = scrollY;
  await (views[v] || views[''])(arg);
  scrollTo(0, y);
}
async function boot() { me = (await api('/me')).user; await render(); }
window.onhashchange = () => { scrollTo(0, 0); render(); };
boot();
