const API = {
  async request(method, url, body){
    const opts = { method, headers: {'Content-Type':'application/json'}, credentials:'same-origin' };
    if(body) opts.body = JSON.stringify(body);
    const res = await fetch(url, opts);
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if(!res.ok) throw new Error((data && data.error) || `Ошибка ${res.status}`);
    return data;
  },
  get(u){ return this.request('GET', u); },
  post(u, b){ return this.request('POST', u, b); },
  patch(u, b){ return this.request('PATCH', u, b); },
  del(u){ return this.request('DELETE', u); }
};