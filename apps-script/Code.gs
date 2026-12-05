/**
 * New Contest DJ — API sul Google Sheet.
 * Incolla questo file in Estensioni → Apps Script del foglio e pubblicalo come App web
 * (Esegui come: Me · Chi ha accesso: Chiunque).
 * Schede usate: Config, Sfide, Voti, Giuria.
 */
const SS = SpreadsheetApp.getActive();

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

function battles() {
  return table('Sfide').map(b => ({
    id: String(b.id), name: String(b.nome), dj1: String(b.dj1), dj2: String(b.dj2),
    status: String(b.stato || 'attesa'), order: Number(b.ordine) || 0
  })).sort((a, b) => a.order - b.order);
}

function battleRow(id) {
  const v = sh('Sfide').getDataRange().getValues();
  for (let i = 1; i < v.length; i++) if (String(v[i][0]) === id) return i + 1;
  return -1;
}

function setStatus(id, status) {
  const r = battleRow(id);
  if (r > 0) sh('Sfide').getRange(r, 5).setValue(status);
}

function countVotes(id) {
  return sh('Voti').getDataRange().getValues().slice(1).filter(r => String(r[1]) === id).length;
}

function weight(c) {
  const w = Number(c.peso_giuria);
  return isNaN(w) ? 70 : Math.min(100, Math.max(0, w));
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
  if (!battles().some(b => b.id === id)) return { ok: false, error: 'sfida' };
  const row = [new Date(), id, juror].concat(a, bb);
  const s = sh('Giuria'), v = s.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) {
    if (String(v[i][1]) === id && String(v[i][2]).toLowerCase() === juror.toLowerCase()) {
      s.getRange(i + 1, 1, 1, row.length).setValues([row]); return { ok: true };
    }
  }
  s.appendRow(row); return { ok: true };
}

function doGet(e) {
  const p = e.parameter || {};
  try {
    if (!p.a || p.a === 'state') {
      const c = cfg(), b = battles().find(x => x.id === String(c.sfida_corrente)) || null;
      return out({ ok: true, battle: b, count: b ? countVotes(b.id) : 0 });
    }
    if (p.a === 'jstate') {
      const c = cfg();
      if (!juryPinOk(p.pin, c)) return out({ ok: false, error: 'pin' });
      const b = battles().find(x => x.id === String(c.sfida_corrente)) || null;
      const name = String(p.juror || '').toLowerCase();
      const mine = b && name ? juryRows().find(j => j.b === b.id && j.juror.toLowerCase() === name) || null : null;
      return out({ ok: true, battle: b, mine: mine });
    }
    if (p.a === 'admin') {
      const c = cfg();
      if (String(p.pin) !== String(c.pin)) return out({ ok: false, error: 'pin' });
      return out({
        ok: true,
        config: { juryWeight: weight(c), juryPin: String(c.pin_giuria || ''), current: String(c.sfida_corrente || '') },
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
  const lock = LockService.getScriptLock();
  try { lock.waitLock(25000); } catch (x) { return out({ ok: false, error: 'occupato' }); }
  try {
    if (d.a === 'vote') return out(vote(d));
    const c = cfg();
    if (d.a === 'jury') {
      if (!juryPinOk(d.pin, c)) return out({ ok: false, error: 'pin' });
      return out(saveJury(String(c.sfida_corrente), d.juror, d.a1, d.b1));
    }
    if (String(d.pin) !== String(c.pin)) return out({ ok: false, error: 'pin' });
    return out(admin(d));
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
  const dup = sh('Voti').getDataRange().getValues().some(r => String(r[1]) === b.id && String(r[2]) === tok);
  if (dup) return { ok: false, error: 'gia_votato' };
  sh('Voti').appendRow([new Date(), b.id, tok, choice, choice === 1 ? b.dj1 : b.dj2]);
  return { ok: true };
}

function admin(d) {
  const id = String(d.id || '');
  switch (d.op) {
    case 'select':
      setCfg('sfida_corrente', id); return { ok: true };
    case 'open':
      battles().forEach(b => { if (b.status === 'aperta' && b.id !== id) setStatus(b.id, 'chiusa'); });
      setStatus(id, 'aperta'); setCfg('sfida_corrente', id); return { ok: true };
    case 'close':
      setStatus(id, 'chiusa'); return { ok: true };
    case 'reset': {
      const s = sh('Voti'), v = s.getDataRange().getValues();
      for (let i = v.length - 1; i >= 1; i--) if (String(v[i][1]) === id) s.deleteRow(i + 1);
      setStatus(id, 'attesa'); return { ok: true };
    }
    case 'jury':
      return saveJury(id, d.juror, d.a1, d.b1);
    case 'delJury': {
      const s = sh('Giuria'), v = s.getDataRange().getValues();
      for (let i = v.length - 1; i >= 1; i--) if (String(v[i][1]) === id && String(v[i][2]) === String(d.juror)) s.deleteRow(i + 1);
      return { ok: true };
    }
    case 'battle': {
      const name = String(d.name || '').slice(0, 80), dj1 = String(d.dj1 || '').slice(0, 60), dj2 = String(d.dj2 || '').slice(0, 60);
      const r = id ? battleRow(id) : -1;
      if (r > 0) { sh('Sfide').getRange(r, 2, 1, 3).setValues([[name, dj1, dj2]]); return { ok: true }; }
      const nid = 'sfida' + Date.now();
      sh('Sfide').appendRow([nid, name, dj1, dj2, 'attesa', battles().length + 1]);
      return { ok: true, id: nid };
    }
    case 'delBattle': {
      const r = battleRow(id); if (r > 0) sh('Sfide').deleteRow(r); return { ok: true };
    }
    case 'config': {
      const w = Number(d.juryWeight);
      if (isNaN(w)) return { ok: false, error: 'dati' };
      setCfg('peso_giuria', Math.min(100, Math.max(0, Math.round(w))));
      return { ok: true };
    }
  }
  return { ok: false, error: 'op' };
}
