import './paycheck.js';

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const sb = createClient(
  'https://cnecuskcqmtzewtyjjfp.supabase.co',
  'sb_publishable_KbhCMfoQIOC7fNMShx3rlA_60j6pd4Q'
);
let role = null;
let myNr = null;
records = [];

const warn = msg => { const w = $('storageWarning'); w.textContent = msg; w.style.display = 'block'; };
const canEdit = () => role === 'bearbeiter';
const canStampFor = id => role === 'bearbeiter' || (myNr !== null && id === myNr);

const hide = s => { const n = document.querySelector(s); if (n) n.style.display = 'none'; };
hide('.stats');
hide('section[aria-label=Dienstnummerntabelle]');
hide('.ranges');
const introP = document.querySelector('.intro p');
if (introP) introP.textContent = '12 Dienstgrade · Personalbesetzung und Dienststatus auf einen Blick.';
const note = document.querySelector('.note');
if (note) note.textContent = 'Für ein fiktives FiveM-LSPD. Anmeldung über Discord. Änderungen und Dienstzeiten werden live für alle synchronisiert. Jeder darf sich nur selbst stempeln, Bearbeiter dürfen alles.';

const panel = document.createElement('section');
panel.className = 'panel';
panel.setAttribute('aria-label', 'Personalliste');
const bar = el('div', undefined, 'toolbar');
const sw = el('div', undefined, 'search');
const search = document.createElement('input');
search.type = 'search';
search.placeholder = 'Nummer, Name, Rang suchen …';
sw.append(search);
bar.append(sw);
const body = el('div');
panel.append(bar, body);
document.querySelector('section[aria-label=Dienstnummerntabelle]').before(panel);
search.addEventListener('input', () => buildPeople());

function buildPeople() {
  const q = search.value.toLowerCase().trim();
  body.replaceChildren();
  for (const [a, b, rank, group] of ranges) {
    const list = records
      .filter(r => r.rank === rank && (!q || [fmt(r.id), r.id, r.name, r.memo, rank].join(' ').toLowerCase().includes(q)))
      .sort((x, y) => x.id - y.id);
    if (q && !list.length) continue;
    const head = el('div');
    head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 16px;background:#1a2938;border-top:1px solid #293644';
    const t = el('div');
    const cnt = el('span', ' · ' + group + ' · ' + list.length + ' Personen');
    cnt.style.color = 'var(--muted)';
    t.append(el('b', rank), cnt);
    head.append(t);
    if (canEdit()) {
      const add = el('button', '+ Person hinzufügen', 'small');
      add.type = 'button';
      add.onclick = () => openPerson(null, rank);
      head.append(add);
    }
    body.append(head);
    if (!list.length) {
      const p = el('p', 'Noch niemand eingetragen.');
      p.style.cssText = 'margin:0;padding:10px 16px;color:var(--muted);font-size:12px';
      body.append(p);
      continue;
    }
    const wrap = el('div', undefined, 'tablewrap');
    const table = el('table');
    table.style.minWidth = '600px';
    const hr = el('tr');
    for (const h of ['Dienstnr.', 'IC-Name', 'Notiz', 'Dienststatus', 'Aktion']) hr.append(el('th', h));
    const th = el('thead');
    th.append(hr);
    table.append(th);
    const tb = el('tbody');
    for (const r of list) {
      const tr = el('tr');
      tr.append(el('td', fmt(r.id)), el('td', r.name), el('td', r.memo || '—'));
      const active = activeShift(r.id);
      const dc = el('td', undefined, 'duty-time');
      dc.append(el('span', active ? 'Im Dienst' : 'Außer Dienst', 'pill ' + (active ? 'active' : '')));
      if (active) {
        const tm = el('div', duration(Date.now() - active.start), 'duty-live');
        tm.dataset.started = String(active.start);
        dc.append(tm);
      }
      tr.append(dc);
      const ac = el('td');
      const btns = el('div', undefined, 'row-actions');
      if (canStampFor(r.id)) {
        const c = el('button', active ? 'Ausstempeln' : 'Einstempeln', 'small ' + (active ? 'clock-out' : 'clock-in'));
        c.type = 'button';
        c.onclick = () => stamp(r.id, !active);
        btns.append(c);
      }
      if (canEdit()) {
        const e = el('button', 'Bearbeiten', 'small');
        e.type = 'button';
        e.onclick = () => openPerson(r);
        btns.append(e);
      }
      ac.append(btns);
      tr.append(ac);
      tb.append(tr);
    }
    table.append(tb);
    wrap.append(table);
    body.append(wrap);
  }
}

const dlg = document.createElement('dialog');
dlg.innerHTML = `<form id='pForm'><div class='eyebrow'>Personalregister</div><h2 id='pTitle'>Person</h2><label for='pNr'>Dienstnummer (1–200)</label><input id='pNr' type='number' min='1' max='200'><label for='pName'>IC-Name</label><input id='pName' maxlength='100'><label for='pRank'>Rang</label><select id='pRank'></select><label for='pDisc'>Discord-ID (nur diese Person darf sich stempeln)</label><input id='pDisc' inputmode='numeric' maxlength='20' placeholder='Optional, z. B. 123456789012345678'><label for='pMemo'>Notiz</label><input id='pMemo' maxlength='200' placeholder='Optional'><div id='pErr' style='color:#f7cc80;margin-top:10px'></div><div class='dialogbuttons'><button type='button' class='danger' id='pDel'>Entfernen</button><button type='button' id='pCancel'>Abbrechen</button><button type='submit' class='primary'>Speichern</button></div></form>`;
document.body.append(dlg);
for (const rank of rankGroups.keys()) $('pRank').append(new Option(rank, rank));
let editNr = null;

function openPerson(r, rank) {
  editNr = r ? r.id : null;
  $('pTitle').textContent = r ? 'Person bearbeiten' : 'Person hinzufügen';
  $('pNr').value = r ? r.id : '';
  $('pName').value = r ? r.name : '';
  $('pRank').value = r ? r.rank : rank;
  $('pDisc').value = '';
  $('pDisc').placeholder = r ? 'Leer lassen = bleibt unverändert' : 'Optional, z. B. 123456789012345678';
  $('pMemo').value = r ? r.memo : '';
  $('pErr').textContent = '';
  $('pDel').style.display = r ? '' : 'none';
  dlg.showModal();
}
$('pCancel').onclick = () => dlg.close();

$('pForm').addEventListener('submit', async e => {
  e.preventDefault();
  const err = m => { $('pErr').textContent = m; };
  const nr = Number($('pNr').value), name = $('pName').value.trim(), rank = $('pRank').value, memo = $('pMemo').value.trim(), disc = $('pDisc').value.trim();
  if (!Number.isInteger(nr) || nr < 1 || nr > 200) return err('Die Dienstnummer muss eine ganze Zahl von 1 bis 200 sein.');
  if (!name) return err('Bitte einen IC-Namen eingeben.');
  if (disc && !/^\d{15,20}$/.test(disc)) return err('Die Discord-ID besteht nur aus Ziffern, meist 17 bis 19.');
  if (records.some(r => r.id === nr && r.id !== editNr)) return err('Diese Dienstnummer ist schon vergeben.');
  const old = editNr === null ? null : records.find(r => r.id === editNr);
  if (old && activeShift(old.id) && (nr !== old.id || name !== old.name)) return err('Bitte zuerst ausstempeln.');
  const row = { nr, rank, name, memo };
  if (disc) row.discord_id = disc;
  const { error } = old
    ? await sb.from('personen').update(row).eq('nr', old.id)
    : await sb.from('personen').insert(row);
  if (error) {
    if (error.code === '23505') return err(String(error.message).includes('discord') ? 'Diese Discord-ID gehört schon einer anderen Person.' : 'Diese Dienstnummer ist schon vergeben.');
    return err('Speichern fehlgeschlagen: ' + error.message);
  }
  dlg.close();
  loadPeople();
});

$('pDel').onclick = async () => {
  const old = records.find(r => r.id === editNr);
  if (!old) return;
  if (activeShift(old.id)) { $('pErr').textContent = 'Bitte zuerst ausstempeln.'; return; }
  if (!confirm(fmt(old.id) + ' ' + old.name + ' entfernen?')) return;
  const { error } = await sb.from('personen').delete().eq('nr', old.id);
  if (error) { $('pErr').textContent = 'Entfernen fehlgeschlagen: ' + error.message; return; }
  dlg.close();
  loadPeople();
};

async function loadPeople() {
  const { data, error } = await sb.from('personen').select('nr,rank,name,memo').order('nr');
  if (error) return warn('Datenbankfehler: ' + error.message);
  records = data.map(d => {
    const rank = rankGroups.has(d.rank) ? d.rank : 'Rekrut';
    return { id: d.nr, rank, group: rankGroups.get(rank), name: d.name, memo: d.memo || '', status: 'Vergeben' };
  });
  render();
}

async function loadShifts() {
  const { data, error } = await sb.from('dienste').select('*').order('start_ms');
  if (error) return warn('Datenbankfehler: ' + error.message);
  shifts = data.map(d => ({
    id: d.nr, name: d.name, rank: d.rank,
    start: Number(d.start_ms), end: d.end_ms === null ? null : Number(d.end_ms)
  }));
  render();
}

const origStamp = stamp;
stamp = async function (id, enter) {
  if (!canStampFor(id)) return;
  origStamp(id, enter);
  let res;
  if (enter) {
    const s = activeShift(id);
    if (!s) return;
    res = await sb.from('dienste').insert({ nr: id, name: s.name, rank: s.rank, start_ms: s.start, end_ms: null });
  } else {
    const done = shifts.filter(x => x.id === id && x.end !== null).sort((a, b) => b.end - a.end)[0];
    if (!done) return;
    res = await sb.from('dienste').update({ end_ms: done.end }).eq('nr', id).is('end_ms', null);
  }
  if (res.error) warn('Stempeln fehlgeschlagen: ' + res.error.message);
  loadShifts();
};

function applyPerms() {
  const id = Number($('dutyOfficer').value);
  if (!canStampFor(id)) { $('clockIn').disabled = true; $('clockOut').disabled = true; }
}
const origRender = render;
render = function () { origRender(); buildPeople(); applyPerms(); };
const origSel = updateDutySelection;
updateDutySelection = function () { origSel(); applyPerms(); };

const box = document.createElement('div');
box.style.cssText = 'display:flex;gap:8px;align-items:center;font-size:12px;color:#a3b0be';
document.querySelector('.head').append(box);

function renderAuth(user) {
  box.replaceChildren();
  if (!user) {
    const b = el('button', 'Mit Discord anmelden', 'primary small');
    b.type = 'button';
    b.onclick = () => sb.auth.signInWithOAuth({ provider: 'discord', options: { redirectTo: location.origin + location.pathname } });
    box.append(b);
    return;
  }
  const m = user.user_metadata || {};
  const rolle = role === 'bearbeiter' ? 'Bearbeiter' : myNr !== null ? 'Stempeln' : 'nur Ansicht';
  const out = el('button', 'Abmelden', 'small');
  out.type = 'button';
  out.onclick = () => sb.auth.signOut();
  box.append(el('span', (m.full_name || m.name || 'Angemeldet') + ' · ' + rolle), out);
}

async function refreshRole(session) {
  role = null;
  myNr = null;
  if (session) {
    const r1 = await sb.from('berechtigte').select('rolle').limit(1);
    role = r1.data && r1.data[0] ? r1.data[0].rolle : null;
    const r2 = await sb.rpc('meine_nr');
    myNr = typeof r2.data === 'number' ? r2.data : null;
  }
  renderAuth(session ? session.user : null);
  render();
}
sb.auth.onAuthStateChange((_e, session) => { setTimeout(() => refreshRole(session), 0); });

sb.channel('lspd')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'personen' }, loadPeople)
  .on('postgres_changes', { event: '*', schema: 'public', table: 'dienste' }, loadShifts)
  .subscribe();

renderAuth(null);
loadPeople();
loadShifts();
