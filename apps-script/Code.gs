/**
 * New Contest DJ — API sul Google Sheet.
 * Incolla questo file in Estensioni → Apps Script del foglio e pubblicalo come App web
 * (Esegui come: Me · Chi ha accesso: Chiunque).
 * Schede usate: Config, Sfide, Voti, Giuria, Foto. Specifiche: SPECIFICHE.md
 */
const SS = SpreadsheetApp.getActive();
const CACHE = CacheService.getScriptCache();
// Colonne della scheda Sfide (1 = A)
// Margine dopo lo scadere del timer per i voti partiti in tempo dai telefoni lenti
const GRACE_MS = 2500;
const PROPS = PropertiesService.getScriptProperties();
const COL = { id: 1, nome: 2, dj1: 3, dj2: 4, stato: 5, ordine: 6, chiude: 7, vincitore: 8, esito: 9, foto1: 10, foto2: 11, attiva: 12 };
const MAX_ACTIVE = 4;

function sh(name) { return SS.getSheetByName(name); }

function table(name) {
  const v = sh(name).getDataRange().getValues();
  const head = v.shift().map(String);
  return v.filter(r => r.join('') !== '').map(r => {
    const o = {};
    head.forEach((k, i) => { o[k] = r[i]; });
    return o;
  });
}

function cfg() {
  const o = {};
  sh('Config').getDataRange().getValues().slice(1).forEach(r => { if (r[0]) o[String(r[0])] = r[1]; });
  return o;
}

function setCfg(key, value) {
  const s = sh('Config'), v = s.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) {
    if (String(v[i][0]) === key) { s.getRange(i + 1, 2).setValue(value); return; }
  }
  s.appendRow([key, value, '']);
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// Testo scritto nel foglio: un valore che inizia con = + - @ verrebbe letto come formula
function txt(x, n) { const s = String(x || '').slice(0, n); return /^[=+\-@]/.test(s) ? "'" + s : s; }

function num(x, d) { if (x === '' || x === null || x === undefined) return d; const n = Number(x); return isNaN(n) ? d : n; }

function parseJson(s) { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } }

function battles() {
  const now = Date.now(), props = PROPS.getProperties();
  return table('Sfide').map(b => {
    const closesAt = num(b.chiude_alle, 0) || 0;
    let status = String(b.stato || 'attesa');
    if (status === 'aperta' && closesAt && now > closesAt + GRACE_MS) status = 'chiusa';
    return {
      id: String(b.id), name: String(b.nome), dj1: String(b.dj1), dj2: String(b.dj2),
      status: status, order: num(b.ordine, 0), closesAt: closesAt,
      winner: num(b.vincitore, 0) || 0, result: parseJson(String(b.esito || '')),
      img1: String(b.foto_dj1 || ''), img2: String(b.foto_dj2 || ''),
      round: String(props['r_' + String(b.id)] || '0'),
      active: !(b.attiva === 0 || b.attiva === '0' || b.attiva === false)
    };
  }).sort((a, b) => a.order - b.order);
}

function ensureActiveCol() {
  const s = sh('Sfide');
  if (String(s.getRange(1, COL.attiva).getValue()) !== 'attiva') s.getRange(1, COL.attiva).setValue('attiva');
}

function battleRow(id) {
  const v = sh('Sfide').getDataRange().getValues();
  for (let i = 1; i < v.length; i++) if (String(v[i][0]) === id) return i + 1;
  return -1;
}

function setCell(id, col, value) {
  const r = battleRow(id);
  if (r > 0) sh('Sfide').getRange(r, col).setValue(value);
}

// I voti del pubblico sono voci indipendenti nella memoria dello script: V|sfida|giro|telefono = scelta|ora.
// Scritture in parallelo senza code; il foglio Voti è un registro aggiornato in blocco (syncVotes).
function votesAll(props) {
  props = props || PROPS.getProperties();
  const out = [];
  Object.keys(props).forEach(k => {
    if (k.indexOf('V|') !== 0) return;
    const p = k.split('|'), v = String(props[k]).split('|');
    out.push({ b: p[1], round: p[2], tok: p.slice(3).join('|'), c: Number(v[0]) || 0, t: Number(v[1]) || 0 });
  });
  return out;
}

function currentVotes(list, props) {
  props = props || PROPS.getProperties();
  const rounds = {};
  list.forEach(b => { rounds[b.id] = b.round; });
  return votesAll(props).filter(v => rounds[v.b] === v.round).sort((a, b) => a.t - b.t);
}

function countVotes(id) {
  const props = PROPS.getProperties(), r = String(props['r_' + id] || '0'), pre = 'V|' + id + '|' + r + '|';
  return Object.keys(props).filter(k => k.indexOf(pre) === 0).length;
}

function syncVotes() {
  const all = battles(), names = {};
  all.forEach(b => { names[b.id] = b; });
  const rows = currentVotes(all).map(v => [new Date(v.t), v.b, v.tok, v.c, names[v.b] ? (v.c === 1 ? names[v.b].dj1 : names[v.b].dj2) : '']);
  const s = sh('Voti'), last = s.getLastRow();
  if (last > 1) s.getRange(2, 1, last - 1, 5).clearContent();
  if (rows.length) s.getRange(2, 1, rows.length, 5).setValues(rows);
}

function weight(c) { return Math.min(100, Math.max(0, num(c.peso_giuria, 70))); }

// DJ che sta suonando (evidenziato sullo schermo): salvato come "idSfida|lato", vale solo per la sfida in corso
function playingSide(c) {
  const p = String(c.suona || '').split('|');
  return p[0] && p[0] === String(c.sfida_corrente) && (p[1] === '1' || p[1] === '2') ? Number(p[1]) : 0;
}
function clearPlaying() { setCfg('suona', ''); }

// cancella i voti del pubblico di una sfida e apre un nuovo giro: i telefoni possono rivotare
function dropVotes(id) {
  const props = PROPS.getProperties();
  Object.keys(props).forEach(k => { if (k.indexOf('V|' + id + '|') === 0) PROPS.deleteProperty(k); });
  PROPS.setProperty('r_' + id, String(Date.now()));
}

// la sfida in corso non c'è più (tolta da stasera o eliminata): passa alla prima attiva e lo schermo torna all'attesa
function moveCurrentAway() {
  const rest = battles().filter(x => x.active);
  setCfg('sfida_corrente', rest.length ? rest[0].id : '');
  setCfg('attesa', 1);
}

function screenCfg(c) {
  return {
    w: num(c.schermo_w, 0), h: num(c.schermo_h, 0), count: num(c.mostra_voti, 1) ? 1 : 0, stats: num(c.mostra_esito, 1) ? 1 : 0,
    wait: num(c.attesa, 1) ? 1 : 0, l1: String(c.attesa_riga1 || ''), l2: String(c.attesa_riga2 || ''),
    mode: String(c.proclamazione || 'fine') === 'sfida' ? 'sfida' : 'fine', reveal: num(c.rivela, 0) ? 1 : 0,
    playing: playingSide(c)
  };
}

function juryPinOk(pin, c) {
  return String(pin) === String(c.pin_giuria) || String(pin) === String(c.pin);
}

function juryRows() {
  return table('Giuria').map(r => ({
    b: String(r.sfida), juror: String(r.giurato),
    a: [r.dj1_presenza, r.dj1_tecnica, r.dj1_metrica, r.dj1_scelta].map(Number),
    bb: [r.dj2_presenza, r.dj2_tecnica, r.dj2_metrica, r.dj2_scelta].map(Number)
  }));
}

function saveJury(id, juror, a, bb) {
  a = (a || []).map(Number); bb = (bb || []).map(Number); juror = String(juror || '').trim().slice(0, 60);
  const okv = x => x.length === 4 && x.every(v => v >= 1 && v <= 10);
  if (!juror || !okv(a) || !okv(bb)) return { ok: false, error: 'dati' };
  const b = battles().find(x => x.id === id);
  if (!b || !b.active) return { ok: false, error: 'sfida' };
  if (b.status === 'proclamata') return { ok: false, error: 'proclamata' };
  const row = [new Date(), id, juror].concat(a, bb);
  const s = sh('Giuria'), v = s.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) {
    if (String(v[i][1]) === id && String(v[i][2]).toLowerCase() === juror.toLowerCase()) {
      s.getRange(i + 1, 1, 1, row.length).setValues([row]); return { ok: true };
    }
  }
  s.appendRow(row); return { ok: true };
}

// Foto caricate dalla regia: scheda Foto, immagine in base64 divisa in 5 celle (limite di 50.000 caratteri per cella)
const BUILTIN_FACES = ['a', 'b', 'c', 'd', 'diana', 'seba', 'morell', 'alexis'];
const PHOTO_CHUNK = 45000, PHOTO_PARTS = 5;

function photoSheet() {
  let s = sh('Foto');
  if (!s) {
    s = SS.insertSheet('Foto');
    s.getRange(1, 1, 1, 3 + PHOTO_PARTS).setValues([['chiave', 'nome', 'aggiornata', 'parte1', 'parte2', 'parte3', 'parte4', 'parte5']]);
  }
  return s;
}

function photoList() {
  return photoSheet().getDataRange().getValues().slice(1).filter(r => r[0]).map(r => ({ key: String(r[0]), name: String(r[1] || r[0]), at: r[2] ? new Date(r[2]).getTime() : 0 }));
}

// Le foto sono lette da tutti i telefoni: tenute in cache (6 ore) per non leggere il foglio a ogni richiesta
function photoCacheKeys(key) { const k = ['phn|' + key]; for (let i = 0; i < PHOTO_PARTS; i++) k.push('ph|' + key + '|' + i); return k; }
function photoGet(key) {
  if (!/^[a-z0-9-]{1,30}$/.test(key)) return null;
  const ks = photoCacheKeys(key), got = CACHE.getAll(ks);
  if (got[ks[0]] === '0') return null;
  if (got[ks[0]] === '1') { const parts = ks.slice(1).map(k => got[k]); if (parts.every(p => p !== null && p !== undefined)) return parts.join(''); }
  const v = photoSheet().getDataRange().getValues();
  for (let i = 1; i < v.length; i++) if (String(v[i][0]) === key) {
    const parts = v[i].slice(3, 3 + PHOTO_PARTS).map(String), o = {};
    o[ks[0]] = '1'; parts.forEach((p, j) => { o[ks[j + 1]] = p; });
    CACHE.putAll(o, 21600);
    return parts.join('');
  }
  CACHE.put(ks[0], '0', 30);
  return null;
}
function photoForget(key) { CACHE.removeAll(photoCacheKeys(key)); }

function photoSave(d) {
  const key = String(d.key || '').toLowerCase();
  if (!/^[a-z0-9-]{1,30}$/.test(key) || BUILTIN_FACES.indexOf(key) >= 0) return { ok: false, error: 'chiave' };
  const data = String(d.data || '');
  if (!/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+\/=]+$/.test(data)) return { ok: false, error: 'formato' };
  if (data.length > PHOTO_CHUNK * PHOTO_PARTS) return { ok: false, error: 'troppo_grande' };
  const parts = [];
  for (let i = 0; i < PHOTO_PARTS; i++) parts.push(data.slice(i * PHOTO_CHUNK, (i + 1) * PHOTO_CHUNK));
  const row = [key, txt(d.name || key, 60), new Date()].concat(parts);
  const s = photoSheet(), v = s.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) {
    if (String(v[i][0]) === key) { s.getRange(i + 1, 1, 1, row.length).setValues([row]); photoForget(key); return { ok: true, key: key }; }
  }
  s.getRange(s.getLastRow() + 1, 1, 1, row.length).setValues([row]);
  photoForget(key);
  return { ok: true, key: key };
}

function publicState() {
  const c = cfg(), all = battles().filter(x => x.active), b = all.find(x => x.id === String(c.sfida_corrente)) || null;
  const list = all.map(x => ({ id: x.id, name: x.name, dj1: x.dj1, dj2: x.dj2, img1: x.img1, img2: x.img2, status: x.status, winner: x.winner, result: x.result }));
  return { ok: true, battle: b, count: b ? countVotes(b.id) : 0, screen: screenCfg(c), list: list };
}

function doGet(e) {
  const p = e.parameter || {};
  try {
    if (!p.a || p.a === 'state') {
      let s = CACHE.get('state');
      if (!s) { s = JSON.stringify(publicState()); CACHE.put('state', s, 2); }
      const o = JSON.parse(s); o.now = Date.now();
      return out(o);
    }
    if (p.a === 'photo') {
      const data = photoGet(String(p.key || '').toLowerCase());
      return out(data ? { ok: true, data: data } : { ok: false, error: 'non_trovata' });
    }
    if (p.a === 'jstate') {
      const c = cfg();
      if (!juryPinOk(p.pin, c)) return out({ ok: false, error: 'pin' });
      const name = String(p.juror || '').toLowerCase();
      const mine = {};
      if (name) juryRows().forEach(j => { if (j.juror.toLowerCase() === name) mine[j.b] = { a: j.a, bb: j.bb }; });
      return out({ ok: true, current: String(c.sfida_corrente || ''), battles: battles().filter(x => x.active), mine: mine });
    }
    if (p.a === 'admin') {
      const c = cfg();
      if (String(p.pin) !== String(c.pin)) return out({ ok: false, error: 'pin' });
      const bl = battles();
      return out({
        ok: true, now: Date.now(),
        config: {
          juryWeight: weight(c), juryPin: String(c.pin_giuria || ''), current: String(c.sfida_corrente || ''),
          duration: num(c.durata_voto, 60), screen: screenCfg(c)
        },
        battles: bl,
        votes: currentVotes(bl).map(v => ({ b: v.b, c: v.c })),
        jury: juryRows(),
        photos: photoList()
      });
    }
    return out({ ok: false, error: 'azione' });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (x) { return out({ ok: false, error: 'json' }); }
  if (!d || typeof d !== 'object') return out({ ok: false, error: 'json' });
  if (d.a === 'vote') { try { return out(vote(d)); } catch (err) { return out({ ok: false, error: String(err) }); } }
  const lock = LockService.getScriptLock();
  try { lock.waitLock(25000); } catch (x) { return out({ ok: false, error: 'occupato' }); }
  try {
    const c = cfg();
    if (d.a === 'jury') {
      if (!juryPinOk(d.pin, c)) return out({ ok: false, error: 'pin' });
      return out(saveJury(String(d.id || c.sfida_corrente), d.juror, d.a1, d.b1));
    }
    if (String(d.pin) !== String(c.pin)) return out({ ok: false, error: 'pin' });
    const r = admin(d, c);
    CACHE.remove('state'); CACHE.put('bl', JSON.stringify(battles()), 60);
    return out(r);
  } catch (err) {
    return out({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// Stato delle sfide tenuto in memoria (60 s): i voti non leggono il foglio (limite di letture simultanee).
// Ogni azione della regia lo ricarica subito, quindi apertura, chiusura e azzeramento valgono all'istante;
// la scadenza del timer è ricontrollata a ogni voto.
function battlesCached() {
  const s = CACHE.get('bl');
  if (s) return JSON.parse(s);
  const list = battles();
  CACHE.put('bl', JSON.stringify(list), 60);
  return list;
}

function vote(d) {
  const b = battlesCached().find(x => x.id === String(d.battleId));
  if (!b || b.status !== 'aperta') return { ok: false, error: 'chiusa' };
  if (b.closesAt && Date.now() > b.closesAt + GRACE_MS) return { ok: false, error: 'chiusa' };
  const tok = String(d.token || '').slice(0, 64);
  if (tok.length < 8) return { ok: false, error: 'token' };
  const choice = Number(d.choice);
  if (choice !== 1 && choice !== 2) return { ok: false, error: 'voto' };
  // Un voto per telefono e per sfida: la chiave sfida+giro+telefono esiste una volta sola
  const key = 'V|' + b.id + '|' + b.round + '|' + tok;
  if (CACHE.get(key) || PROPS.getProperty(key) !== null) return { ok: false, error: 'gia_votato' };
  PROPS.setProperty(key, choice + '|' + Date.now());
  CACHE.put(key, '1', 21600);
  return { ok: true };
}

function admin(d, c) {
  const id = String(d.id || '');
  const now = Date.now();
  switch (d.op) {
    case 'select': {
      const all = battles(), sb = all.find(x => x.id === id);
      if (!sb || !sb.active) return { ok: false, error: 'non_attiva' };
      // non si cambia sfida mentre il pubblico sta votando: il QR sparirebbe dallo schermo
      const cb = all.find(x => x.id === String(c.sfida_corrente));
      if (cb && cb.id !== id && cb.status === 'aperta') return { ok: false, error: 'aperta' };
      if (String(c.sfida_corrente) !== id) clearPlaying();
      setCfg('sfida_corrente', id); return { ok: true };
    }
    case 'playing': {
      // evidenzia sul ledwall il DJ che sta suonando (0 = nessuno); solo durante la presentazione della sfida
      const side = num(d.side, -1), pb = battles().find(x => x.id === id);
      if (side !== 0 && side !== 1 && side !== 2) return { ok: false, error: 'dati' };
      if (!pb || !pb.active || String(c.sfida_corrente) !== id) return { ok: false, error: 'sfida' };
      if (side && pb.status !== 'attesa') return { ok: false, error: pb.status === 'aperta' ? 'aperta' : 'stato' };
      setCfg('suona', side ? id + '|' + side : '');
      if (side) setCfg('attesa', 0);
      return { ok: true };
    }
    case 'live': {
      // tasto "Sfida sullo schermo": acceso = la sfida in corso è sul ledwall, spento = schermata d'attesa
      const on = !!num(d.on, 0), all = battles(), cb = all.find(x => x.id === String(c.sfida_corrente));
      if (on && (!cb || !cb.active)) return { ok: false, error: 'non_attiva' };
      if (!on && cb && cb.status === 'aperta') return { ok: false, error: 'aperta' };
      setCfg('attesa', on ? 0 : 1);
      return { ok: true };
    }
    case 'cancel': {
      // annulla la votazione: via i voti del pubblico di questo giro, la sfida torna in presentazione sullo schermo
      const xb = battles().find(x => x.id === id);
      if (!xb || !xb.active) return { ok: false, error: 'sfida' };
      if (xb.status === 'proclamata') return { ok: false, error: 'proclamata' };
      dropVotes(id);
      setCell(id, COL.stato, 'attesa'); setCell(id, COL.chiude, '');
      syncVotes();
      clearPlaying();
      setCfg('sfida_corrente', id); setCfg('attesa', 0);
      return { ok: true };
    }
    case 'active': {
      const all = battles(), ab = all.find(x => x.id === id);
      if (!ab) return { ok: false, error: 'sfida' };
      const on = !!num(d.on, 0);
      if (on === ab.active) return { ok: true };
      if (on && all.filter(x => x.active).length >= MAX_ACTIVE) return { ok: false, error: 'max_attive' };
      if (!on && ab.status === 'aperta') return { ok: false, error: 'aperta' };
      ensureActiveCol(); setCell(id, COL.attiva, on ? 1 : 0);
      if (!on && String(c.sfida_corrente) === id) moveCurrentAway();
      if (on && !battles().some(x => x.active && x.id === String(c.sfida_corrente))) setCfg('sfida_corrente', id);
      return { ok: true };
    }
    case 'open': {
      const ob = battles().find(x => x.id === id);
      if (!ob || !ob.active) return { ok: false, error: 'sfida' };
      if (ob.status === 'proclamata') return { ok: false, error: 'proclamata' };
      battles().forEach(b => { if (b.status === 'aperta' && b.id !== id) { setCell(b.id, COL.stato, 'chiusa'); setCell(b.id, COL.chiude, ''); } });
      const dur = num(d.duration, num(c.durata_voto, 60));
      setCell(id, COL.stato, 'aperta');
      setCell(id, COL.chiude, dur > 0 ? now + dur * 1000 : '');
      setCfg('sfida_corrente', id);
      setCfg('attesa', 0);
      setCfg('rivela', 0);
      clearPlaying();
      return { ok: true };
    }
    case 'extend': {
      const b = battles().find(x => x.id === id); if (!b) return { ok: false, error: 'sfida' };
      if (b.status !== 'aperta' && b.status !== 'chiusa') return { ok: false, error: b.status };
      if (b.status === 'aperta' && !b.closesAt) return { ok: true };
      const base = b.status === 'aperta' && b.closesAt > now ? b.closesAt : now;
      setCell(id, COL.stato, 'aperta'); setCell(id, COL.chiude, base + Math.min(600, Math.max(5, num(d.seconds, 30))) * 1000);
      setCfg('sfida_corrente', id); setCfg('attesa', 0);
      return { ok: true };
    }
    case 'close':
      setCell(id, COL.stato, 'chiusa'); setCell(id, COL.chiude, ''); syncVotes(); return { ok: true };
    case 'sync':
      syncVotes(); return { ok: true };
    case 'reset': {
      if (String(c.suona || '').indexOf(id + '|') === 0) clearPlaying();
      dropVotes(id);
      setCfg('rivela', 0);
      syncVotes();
      const r = battleRow(id);
      if (r > 0) { sh('Sfide').getRange(r, COL.stato).setValue('attesa'); sh('Sfide').getRange(r, COL.chiude, 1, 3).setValues([['', '', '']]); }
      return { ok: true };
    }
    case 'winner': {
      const side = Number(d.side);
      if (side !== 1 && side !== 2) return { ok: false, error: 'dati' };
      const r = battleRow(id); if (r < 0) return { ok: false, error: 'sfida' };
      sh('Sfide').getRange(r, COL.stato).setValue('proclamata');
      sh('Sfide').getRange(r, COL.chiude, 1, 3).setValues([['', side, JSON.stringify(d.result || {}).slice(0, 2000)]]);
      setCfg('sfida_corrente', id);
      clearPlaying();
      // proclamazione dopo ogni sfida: il vincitore deve vedersi, quindi la sfida va sullo schermo
      if (String(c.proclamazione || 'fine') === 'sfida') setCfg('attesa', 0);
      syncVotes();
      return { ok: true };
    }
    case 'unwinner': {
      const r = battleRow(id); if (r < 0) return { ok: false, error: 'sfida' };
      sh('Sfide').getRange(r, COL.stato).setValue('chiusa');
      sh('Sfide').getRange(r, COL.vincitore, 1, 2).setValues([['', '']]);
      return { ok: true };
    }
    case 'jury':
      return saveJury(id, d.juror, d.a1, d.b1);
    case 'delJury': {
      const s = sh('Giuria'), v = s.getDataRange().getValues();
      for (let i = v.length - 1; i >= 1; i--) if (String(v[i][1]) === id && String(v[i][2]) === String(d.juror)) s.deleteRow(i + 1);
      return { ok: true };
    }
    case 'battle': {
      const t = txt;
      const vals = [t(d.name, 80), t(d.dj1, 60), t(d.dj2, 60)];
      const imgs = [t(d.img1, 30), t(d.img2, 30)];
      const r = id ? battleRow(id) : -1;
      if (r > 0) {
        sh('Sfide').getRange(r, COL.nome, 1, 3).setValues([vals]);
        sh('Sfide').getRange(r, COL.foto1, 1, 2).setValues([imgs]);
        return { ok: true };
      }
      const bl = battles();
      let nid = 'sfida' + now, k = 1;
      while (bl.some(x => x.id === nid)) nid = 'sfida' + now + '-' + (k++);
      ensureActiveCol();
      sh('Sfide').appendRow([nid].concat(vals, ['attesa', bl.length + 1, '', '', ''], imgs, [bl.filter(x => x.active).length < MAX_ACTIVE ? 1 : 0]));
      return { ok: true, id: nid };
    }
    case 'photo':
      return photoSave(d);
    case 'delPhoto': {
      const s = photoSheet(), v = s.getDataRange().getValues();
      for (let i = v.length - 1; i >= 1; i--) if (String(v[i][0]) === String(d.key)) s.deleteRow(i + 1);
      photoForget(String(d.key || ''));
      return { ok: true };
    }
    case 'delBattle': {
      const db = battles().find(x => x.id === id);
      if (db && db.status === 'aperta') return { ok: false, error: 'aperta' };
      const r = battleRow(id); if (r > 0) sh('Sfide').deleteRow(r);
      if (String(c.sfida_corrente) === id) moveCurrentAway();
      return { ok: true };
    }
    case 'config': {
      const bad = ['juryWeight', 'duration', 'screenW', 'screenH'].some(k => d[k] != null && isNaN(Number(d[k])));
      if (bad) return { ok: false, error: 'dati' };
      if (d.juryWeight != null) setCfg('peso_giuria', Math.min(100, Math.max(0, Math.round(num(d.juryWeight, 70)))));
      if (d.duration != null) setCfg('durata_voto', Math.min(600, Math.max(0, Math.round(num(d.duration, 60)))));
      if (d.screenW != null) setCfg('schermo_w', Math.min(16000, Math.max(0, Math.round(num(d.screenW, 0)))));
      if (d.showCount != null) setCfg('mostra_voti', d.showCount ? 1 : 0);
      if (d.showStats != null) setCfg('mostra_esito', d.showStats ? 1 : 0);
      if (d.wait != null) {
        const cb = d.wait ? battles().find(x => x.id === String(c.sfida_corrente)) : null;
        if (cb && cb.status === 'aperta') return { ok: false, error: 'aperta' };
        setCfg('attesa', d.wait ? 1 : 0);
      }
      if (d.waitL1 != null) setCfg('attesa_riga1', String(d.waitL1).slice(0, 120));
      if (d.mode === 'fine' || d.mode === 'sfida') setCfg('proclamazione', d.mode);
      if (d.reveal != null) { setCfg('rivela', d.reveal ? 1 : 0); if (d.reveal) setCfg('attesa', 0); }
      if (d.waitL2 != null) setCfg('attesa_riga2', String(d.waitL2).slice(0, 120));
      if (d.screenH != null) setCfg('schermo_h', Math.min(8000, Math.max(0, Math.round(num(d.screenH, 0)))));
      return { ok: true };
    }
  }
  return { ok: false, error: 'op' };
}
