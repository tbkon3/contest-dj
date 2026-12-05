/**
 * New Contest DJ — API sul Google Sheet.
 * Incolla questo file in Estensioni → Apps Script del foglio e pubblicalo come App web
 * (Esegui come: Me · Chi ha accesso: Chiunque).
 * Schede usate: Config, Sfide, Voti, Giuria.
 */
const SS = SpreadsheetApp.getActive();
const CACHE = CacheService.getScriptCache();
// Colonne della scheda Sfide (1 = A)
// Margine dopo lo scadere del timer per i voti partiti in tempo dai telefoni lenti
const GRACE_MS = 2500;
const PROPS = PropertiesService.getScriptProperties();
const COL = { id: 1, nome: 2, dj1: 3, dj2: 4, stato: 5, ordine: 6, chiude: 7, vincitore: 8, esito: 9, foto1: 10, foto2: 11 };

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
      round: String(props['r_' + String(b.id)] || '0')
    };
  }).sort((a, b) => a.order - b.order);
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

function countVotes(id) {
  return sh('Voti').getDataRange().getValues().slice(1).filter(r => String(r[1]) === id).length;
}

function weight(c) { return Math.min(100, Math.max(0, num(c.peso_giuria, 70))); }

function screenCfg(c) {
  return {
    w: num(c.schermo_w, 0), h: num(c.schermo_h, 0), count: num(c.mostra_voti, 1) ? 1 : 0, stats: num(c.mostra_esito, 1) ? 1 : 0,
    wait: num(c.attesa, 0) ? 1 : 0, l1: String(c.attesa_riga1 || ''), l2: String(c.attesa_riga2 || ''),
    mode: String(c.proclamazione || 'fine') === 'sfida' ? 'sfida' : 'fine', reveal: num(c.rivela, 0) ? 1 : 0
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
  if (!b) return { ok: false, error: 'sfida' };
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

function publicState() {
  const c = cfg(), all = battles(), b = all.find(x => x.id === String(c.sfida_corrente)) || null;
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
    if (p.a === 'jstate') {
      const c = cfg();
      if (!juryPinOk(p.pin, c)) return out({ ok: false, error: 'pin' });
      const name = String(p.juror || '').toLowerCase();
      const mine = {};
      if (name) juryRows().forEach(j => { if (j.juror.toLowerCase() === name) mine[j.b] = { a: j.a, bb: j.bb }; });
      return out({ ok: true, current: String(c.sfida_corrente || ''), battles: battles(), mine: mine });
    }
    if (p.a === 'admin') {
      const c = cfg();
      if (String(p.pin) !== String(c.pin)) return out({ ok: false, error: 'pin' });
      return out({
        ok: true, now: Date.now(),
        config: {
          juryWeight: weight(c), juryPin: String(c.pin_giuria || ''), current: String(c.sfida_corrente || ''),
          duration: num(c.durata_voto, 60), screen: screenCfg(c)
        },
        battles: battles(),
        votes: table('Voti').map(r => ({ b: String(r.sfida), c: Number(r.scelta) || 0 })),
        jury: juryRows()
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
    CACHE.remove('state');
    return out(r);
  } catch (err) {
    return out({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function vote(d) {
  const b = battles().find(x => x.id === String(d.battleId));
  if (!b || b.status !== 'aperta') return { ok: false, error: 'chiusa' };
  const tok = String(d.token || '').slice(0, 64);
  if (tok.length < 8) return { ok: false, error: 'token' };
  const choice = Number(d.choice);
  if (choice !== 1 && choice !== 2) return { ok: false, error: 'voto' };
  // Un voto per telefono e per sfida: chiave sfida+giro+telefono in cache
  const key = 'v:' + b.id + ':' + b.round + ':' + tok;
  if (CACHE.get(key)) return { ok: false, error: 'gia_votato' };
  // In coda solo la prenotazione della riga (pochi ms); la scrittura avviene in parallelo su righe diverse.
  // Due scritture sulla stessa riga si sovrascriverebbero: per questo ogni voto ha la sua riga riservata.
  const s = sh('Voti');
  const lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch (x) { return { ok: false, error: 'occupato' }; }
  let row;
  try {
    if (CACHE.get(key)) return { ok: false, error: 'gia_votato' };
    CACHE.put(key, '1', 21600);
    row = Number(PROPS.getProperty('voti_next')) || 0;
    const last = s.getLastRow();
    if (row <= last) row = last + 1;
    PROPS.setProperty('voti_next', String(row + 1));
  } finally { lock.releaseLock(); }
  s.getRange(row, 1, 1, 5).setValues([[new Date(), b.id, tok, choice, choice === 1 ? b.dj1 : b.dj2]]);
  return { ok: true };
}

function admin(d, c) {
  const id = String(d.id || '');
  const now = Date.now();
  switch (d.op) {
    case 'select':
      setCfg('sfida_corrente', id); return { ok: true };
    case 'open': {
      const ob = battles().find(x => x.id === id);
      if (!ob) return { ok: false, error: 'sfida' };
      if (ob.status === 'proclamata') return { ok: false, error: 'proclamata' };
      battles().forEach(b => { if (b.status === 'aperta' && b.id !== id) { setCell(b.id, COL.stato, 'chiusa'); setCell(b.id, COL.chiude, ''); } });
      const dur = num(d.duration, num(c.durata_voto, 60));
      setCell(id, COL.stato, 'aperta');
      setCell(id, COL.chiude, dur > 0 ? now + dur * 1000 : '');
      setCfg('sfida_corrente', id);
      setCfg('attesa', 0);
      setCfg('rivela', 0);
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
      setCell(id, COL.stato, 'chiusa'); setCell(id, COL.chiude, ''); return { ok: true };
    case 'reset': {
      const s = sh('Voti'), v = s.getDataRange().getValues();
      const keep = v.filter((row, i) => i === 0 || String(row[1]) !== id);
      if (keep.length !== v.length) {
        s.getRange(1, 1, v.length, v[0].length).clearContent();
        s.getRange(1, 1, keep.length, v[0].length).setValues(keep);
      }
      PROPS.setProperty('voti_next', String(keep.length + 1));
      PROPS.setProperty('r_' + id, String(Date.now()));
      setCfg('rivela', 0);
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
      const t = (x, n) => String(x || '').slice(0, n);
      const vals = [t(d.name, 80), t(d.dj1, 60), t(d.dj2, 60)];
      const imgs = [t(d.img1, 20), t(d.img2, 20)];
      const r = id ? battleRow(id) : -1;
      if (r > 0) {
        sh('Sfide').getRange(r, COL.nome, 1, 3).setValues([vals]);
        sh('Sfide').getRange(r, COL.foto1, 1, 2).setValues([imgs]);
        return { ok: true };
      }
      const nid = 'sfida' + now;
      sh('Sfide').appendRow([nid].concat(vals, ['attesa', battles().length + 1, '', '', ''], imgs));
      return { ok: true, id: nid };
    }
    case 'delBattle': {
      const r = battleRow(id); if (r > 0) sh('Sfide').deleteRow(r);
      if (String(c.sfida_corrente) === id) { const rest = battles(); setCfg('sfida_corrente', rest.length ? rest[0].id : ''); }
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
      if (d.wait != null) setCfg('attesa', d.wait ? 1 : 0);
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
