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

  // Voto del pubblico: quota di preferenze ricevute, riportata in decimi (60% dei voti = 6,0)
  function publicScore(votes, battleId, side) {
    let tot = 0, mine = 0;
    for (const v of votes) {
      if (v.b !== battleId || (v.c !== 1 && v.c !== 2)) continue;
      tot++; if (v.c === (side === 'a' ? 1 : 2)) mine++;
    }
    return { n: mine, tot, pct: tot ? mine / tot * 100 : null, p10: tot ? mine / tot * 10 : null };
  }
  function juryScore(jury, battleId, side) {
    const vals = [];
    for (const j of jury) if (j.b === battleId) for (const x of (side === 'a' ? j.a : j.bb)) if (x > 0) vals.push(x);
    return avg(vals);
  }
  function finalScore(data, b, side) {
    const w = Math.min(100, Math.max(0, data.config.juryWeight)) / 100;
    const J = juryScore(data.jury, b.id, side), P = publicScore(data.votes, b.id, side), p10 = P.p10;
    let F = null;
    if (w === 1) F = J; else if (w === 0) F = p10;
    else if (J != null && p10 != null) F = J * w + p10 * (1 - w); else if (J != null) F = J; else if (p10 != null) F = p10;
    return { J, P, p10, F };
  }
  function qrSvg(text, label) {
    const q = qrcode(0, 'M'); q.addData(text); q.make();
    const n = q.getModuleCount(), m = 2; let p = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) p += 'M' + (c + m) + ' ' + (r + m) + 'h1v1h-1z';
    return '<svg viewBox="0 0 ' + (n + 2 * m) + ' ' + (n + 2 * m) + '" shape-rendering="crispEdges" role="img" aria-label="' + (label || 'QR per votare') + '"><rect width="100%" height="100%" fill="#fff"/><path d="' + p + '" fill="#07090a"/></svg>';
  }
  // Volti stilizzati presi dalla locandina
  // a-d: silhouette della locandina; gli altri: foto scontornate dei DJ
  const FACES = { a: '/img/dj-a.jpg', b: '/img/dj-b.jpg', c: '/img/dj-c.jpg', d: '/img/dj-d.jpg',
    diana: '/img/dj-diana.png', seba: '/img/dj-seba.png', morell: '/img/dj-morell.png', alexis: '/img/dj-alexis.png' };
  const face = (k, side) => FACES[String(k || '').toLowerCase()] || (side === 2 ? FACES.b : FACES.a);
  // Orologio del server: offset = ora server - ora locale
  let offset = 0;
  const syncClock = serverNow => { if (serverNow) offset = serverNow - Date.now(); };
  const now = () => Date.now() + offset;
  const left = b => b && b.status === 'aperta' && b.closesAt ? Math.max(0, b.closesAt - now()) : null;
  // Foto caricate dalla regia: scaricate una volta per pagina; finché non arrivano si vede la sagoma
  const photoCache = {};
  function loadPhoto(k) {
    if (!photoCache[k]) photoCache[k] = get({ a: 'photo', key: k }).then(r => r.ok ? r.data : r.error === 'non_trovata' ? null : Promise.reject(r)).catch(e => { delete photoCache[k]; return e && e.ok === false && e.error === 'non_trovata' ? null : 'retry'; });
    return photoCache[k];
  }
  // nome del DJ di un lato della sfida (1 o 2)
  const djName = (b, side) => (Number(side) === 2 ? b.dj2 : b.dj1);
  function setFace(img, k, side) {
    k = String(k || '').toLowerCase();
    if (!k || FACES[k]) { img.dataset.pk = ''; img.src = face(k, side); return; }
    if (img.dataset.pk === k && img.src.startsWith('data:')) return;
    img.dataset.pk = k; img.src = face('', side);
    // errore di rete: riprova tra 5 secondi finché l'immagine mostra ancora questo DJ
    loadPhoto(k).then(d => { if (img.dataset.pk !== k) return; if (d === 'retry') setTimeout(() => { if (img.dataset.pk === k) { img.dataset.pk = ''; setFace(img, k, side); } }, 5000); else if (d) img.src = d; });
  }
  return { API, get, post, token, store, norm, avg, fmt, publicScore, juryScore, finalScore, qrSvg, FACES, face, setFace, djName, syncClock, now, left };
})();
