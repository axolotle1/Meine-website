import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const sb = createClient(
  "https://cnecuskcqmtzewtyjjfp.supabase.co",
  "sb_publishable_KbhCMfoQIOC7fNMShx3rlA_60j6pd4Q"
);
let role = null;

const warn = msg => {
  const w = document.getElementById('storageWarning');
  w.textContent = msg;
  w.style.display = 'block';
};
const dbRow = r => ({ id: r.id, rank: r.rank, grp: r.group, name: r.name, memo: r.memo, status: r.status });
const str = o => [o.id, o.rank, o.grp, o.name, o.memo, o.status].join('\u0001');
const defaultStr = new Map(defaults.map(r => [r.id, str(dbRow(r))]));
const remote = new Map();
const canEdit = () => role === 'bearbeiter';
const canStamp = () => role === 'bearbeiter' || role === 'stempeln';

const note = document.querySelector('.note');
if (note) note.textContent = 'Für ein fiktives FiveM-LSPD. Anmeldung über Discord. Änderungen und Dienstzeiten werden live für alle synchronisiert. Bearbeiten und Stempeln dürfen nur freigeschaltete Beamte.';

async function loadNumbers() {
  const { data, error } = await sb.from('dienstnummern').select('*');
  if (error) return warn('Datenbankfehler: ' + error.message);
  remote.clear();
  const byId = new Map(data.map(d => [d.id, d]));
  for (const d of data) remote.set(d.id, str(d));
  records = defaults.map(base => {
    const d = byId.get(base.id);
    if (!d) return { ...base };
    const rank = rankGroups.has(d.rank) ? d.rank : base.rank;
    const status = ['Frei', 'Vergeben', 'Reserviert'].includes(d.status) ? d.status : 'Frei';
    return { ...base, rank, group: rankGroups.get(rank), name: d.name || '', memo: d.memo || '', status };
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

const origSave = save;
save = function () {
  origSave();
  if (!canEdit()) return;
  const rows = [];
  for (const r of records) {
    const row = dbRow(r), k = str(row);
    if (k !== (remote.get(r.id) ?? defaultStr.get(r.id))) { remote.set(r.id, k); rows.push(row); }
  }
  if (rows.length) {
    sb.from('dienstnummern').upsert(rows).then(({ error }) => {
      if (error) { warn('Speichern fehlgeschlagen: ' + error.message); loadNumbers(); }
    });
  }
};

const origStamp = stamp;
stamp = async function (id, enter) {
  if (!canStamp()) return;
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

const origOpen = openEditor;
openEditor = function (id) { if (canEdit()) origOpen(id); };

function applyPerms() {
  document.querySelectorAll('.row-actions button').forEach(b => {
    const clock = b.classList.contains('clock-in') || b.classList.contains('clock-out');
    b.style.display = (clock ? canStamp() : canEdit()) ? '' : 'none';
  });
  if (!canStamp()) { $('clockIn').disabled = true; $('clockOut').disabled = true; }
}
const origRender = render;
render = function () { origRender(); applyPerms(); };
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
  const rolle = role === 'bearbeiter' ? 'Bearbeiter' : role === 'stempeln' ? 'Stempeln' : 'nur Ansicht';
  const out = el('button', 'Abmelden', 'small');
  out.type = 'button';
  out.onclick = () => sb.auth.signOut();
  box.append(el('span', (m.full_name || m.name || 'Angemeldet') + ' · ' + rolle), out);
}

async function refreshRole(session) {
  role = null;
  if (session) {
    const { data } = await sb.from('berechtigte').select('rolle').limit(1);
    role = data && data[0] ? data[0].rolle : null;
  }
  renderAuth(session ? session.user : null);
  render();
}
sb.auth.onAuthStateChange((_e, session) => { setTimeout(() => refreshRole(session), 0); });

sb.channel('lspd')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'dienstnummern' }, loadNumbers)
  .on('postgres_changes', { event: '*', schema: 'public', table: 'dienste' }, loadShifts)
  .subscribe();

renderAuth(null);
loadNumbers();
loadShifts();
