process.env.DB_FILE = ':memory:';
exports.start = server => new Promise(r => { const s = server.listen(0, () => r(s)); });
exports.client = base => {
  let cookie = '';
  const call = async (method, url, body) => {
    const res = await fetch(base + '/api' + url, { method, headers: { 'Content-Type': 'application/json', cookie }, body: body && JSON.stringify(body) });
    const set = res.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return { status: res.status, data: await res.json() };
  };
  call.cookie = () => cookie;
  call.signup = u => call('POST', '/register', { username: u, name: u.toUpperCase(), password: 'secret123' });
  return call;
};
