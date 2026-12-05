// Configurazione e funzioni condivise
window.CDJ = (() => {
  const API = window.CDJ_API || '';
  const norm = s => String(s ?? '').toLowerCase().replace(/^dj\s+/, '').replace(/\s+/g, ' ').trim();
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const fmt = n => n == null || isNaN(n) ? '–' : n.toFixed(2).replace('.', ',');

  async function get(params) {
    if (!API) throw new Error('config');
    const q = new URLSearchParams({ ...params, _: Date.now() });
    const r = await fetch(API + '?' + q, { cache: 'no-store' });
    return r.json();
  }
  async function post(body) {
    if (!API) throw new Error('config');
    const r = await fetch(API, { method: 'POST', body: JSON.stringify(body) });
    return r.json();
  }
  function token() {
    try {
      let t = localStorage.getItem('cdj_token');
      if (!t) { t = crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now(); localStorage.setItem('cdj_token', t); }
      return t;
    } catch (e) { return 'tmp-' + Math.random().toString(36).slice(2) + Date.now(); }
  }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }

  // Voto del pubblico: media per gruppo ("per chi sei venuto"), poi media tra i gruppi
  function publicScore(votes, battleId, side) {
    const groups = {}, all = [];
    for (const v of votes) {
      if (v.b !== battleId) continue;
      const x = side === 'a' ? v.v1 : v.v2;
      if (!(x > 0)) continue;
      const g = norm(v.g) || 'nessuno';
      (groups[g] = groups[g] || []).push(x); all.push(x);
    }
    return { grouped: avg(Object.values(groups).map(avg)), plain: avg(all), n: all.length };
  }
  function juryScore(jury, battleId, side) {
    const vals = [];
    for (const j of jury) if (j.b === battleId) for (const x of (side === 'a' ? j.a : j.bb)) if (x > 0) vals.push(x);
    return avg(vals);
  }
  function finalScore(data, b, side) {
    const w = Math.min(100, Math.max(0, data.config.juryWeight)) / 100, max = data.config.scaleMax || 5;
    const J = juryScore(data.jury, b.id, side), P = publicScore(data.votes, b.id, side);
    const p10 = P.grouped == null ? null : P.grouped / max * 10;
    let F = null;
    if (J != null && p10 != null) F = J * w + p10 * (1 - w); else if (J != null) F = J; else if (p10 != null) F = p10;
    return { J, P, p10, plain10: P.plain == null ? null : P.plain / max * 10, F };
  }
  function qrSvg(text) {
    const q = qrcode(0, 'M'); q.addData(text); q.make();
    const n = q.getModuleCount(), m = 2; let p = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) p += 'M' + (c + m) + ' ' + (r + m) + 'h1v1h-1z';
    return '<svg viewBox="0 0 ' + (n + 2 * m) + ' ' + (n + 2 * m) + '" shape-rendering="crispEdges" role="img" aria-label="QR per votare"><rect width="100%" height="100%" fill="#fff"/><path d="' + p + '" fill="#07090a"/></svg>';
  }
  return { API, get, post, token, store, norm, avg, fmt, publicScore, juryScore, finalScore, qrSvg };
})();
