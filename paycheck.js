// Paycheck-Ansicht fuer die LSPD-Personalverwaltung
const RATE = 1000;
const BLOCK = 30 * 60 * 1000;
const money = n => n.toLocaleString('de-DE') + ' $';

const main = document.querySelector('main');
const mainView = document.createElement('div');
while (main.firstChild) mainView.append(main.firstChild);
const payView = document.createElement('div');
payView.style.display = 'none';
main.append(mainView, payView);

const title = el('div');
title.style.margin = '0 0 18px';
const h2 = el('h2', 'Paycheck');
h2.style.cssText = 'font-size:30px;margin:5px 0 7px';
const sub = el('p', 'Auszahlung nach Dienstzeit: 1.000 $ für jede volle halbe Stunde, für alle Ränge gleich.');
sub.style.cssText = 'color:var(--muted);margin:0';
title.append(el('div', 'Duty Management / Paycheck', 'eyebrow'), h2, sub);

const stats = el('section', undefined, 'stats');
function stat(label, cls) {
  const d = el('div', undefined, 'stat');
  const v = el('strong', '0', cls);
  d.append(el('span', label), v);
  stats.append(d);
  return v;
}
const sTotal = stat('Gesamtauszahlung', 'green');
const sPeople = stat('Beamte mit Auszahlung');
const sTime = stat('Gesamte Dienstzeit');
const sRate = stat('Satz', 'amber');
sRate.textContent = '1.000 $ / 30 Min';

const panel = el('section', undefined, 'panel');
const bar = el('div', undefined, 'toolbar');
const sel = document.createElement('select');
sel.style.cssText = 'flex:0 1 230px;width:auto';
for (const [v, t] of [['week', 'Diese Woche (ab Montag)'], ['last', 'Letzte Woche'], ['month', 'Dieser Monat'], ['all', 'Gesamte Zeit']]) sel.append(new Option(t, v));
const onlyLabel = el('label');
onlyLabel.style.cssText = 'display:flex;gap:6px;align-items:center;color:var(--muted)';
const only = document.createElement('input');
only.type = 'checkbox';
only.checked = true;
only.style.cssText = 'width:auto;min-height:0';
onlyLabel.append(only, document.createTextNode('Nur mit Dienstzeit'));
const range = el('span');
range.style.cssText = 'color:var(--muted);font-size:12px;margin-left:auto';
const csv = el('button', '↓ Paycheck exportieren (CSV)', 'primary');
csv.type = 'button';
bar.append(sel, onlyLabel, range, csv);

const wrap = el('div', undefined, 'tablewrap');
const table = el('table');
table.style.minWidth = '640px';
const thead = el('thead');
const hr = el('tr');
for (const h of ['Dienstnr.', 'IC-Name', 'Rang', 'Dienstzeit', 'Halbe Stunden', 'Auszahlung']) hr.append(el('th', h));
thead.append(hr);
const tbody = el('tbody');
table.append(thead, tbody);
wrap.append(table);
panel.append(bar, wrap);
payView.append(title, stats, panel);

function period(kind) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  const mon = new Date(d);
  mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
  if (kind === 'week') return { from: mon.getTime(), to: Infinity, a: mon };
  if (kind === 'last') {
    const prev = new Date(mon);
    prev.setDate(prev.getDate() - 7);
    return { from: prev.getTime(), to: mon.getTime(), a: prev, b: new Date(mon.getTime() - 1) };
  }
  if (kind === 'month') {
    const first = new Date(d.getFullYear(), d.getMonth(), 1);
    return { from: first.getTime(), to: Infinity, a: first };
  }
  return { from: 0, to: Infinity };
}
const day = d => d.toLocaleDateString('de-DE');

function dutyMs(nr, from, to) {
  const now = Date.now();
  let sum = 0;
  for (const x of shifts) {
    if (x.id !== nr) continue;
    const a = Math.max(x.start, from);
    const b = Math.min(x.end ?? now, to);
    if (b > a) sum += b - a;
  }
  return sum;
}

let rows = [];
function buildPay() {
  const p = period(sel.value);
  range.textContent = p.b ? day(p.a) + ' – ' + day(p.b) : p.a ? 'ab ' + day(p.a) : 'alle erfassten Dienste';
  const all = records.map(r => {
    const t = dutyMs(r.id, p.from, p.to);
    const blocks = Math.floor(t / BLOCK);
    return { r, t, blocks, pay: blocks * RATE };
  });
  sTotal.textContent = money(all.reduce((s, x) => s + x.pay, 0));
  sPeople.textContent = String(all.filter(x => x.pay > 0).length);
  sTime.textContent = duration(all.reduce((s, x) => s + x.t, 0));
  rows = all.filter(x => !only.checked || x.t > 0);
  tbody.replaceChildren();
  for (const x of rows) {
    const tr = el('tr');
    tr.append(el('td', fmt(x.r.id)), el('td', x.r.name), el('td', x.r.rank), el('td', duration(x.t)), el('td', String(x.blocks)), el('td', money(x.pay)));
    tbody.append(tr);
  }
  if (!rows.length) {
    const tr = el('tr');
    const td = el('td', 'Keine Dienstzeiten in diesem Zeitraum.', 'empty');
    td.colSpan = 6;
    tr.append(td);
    tbody.append(tr);
  }
}

csv.onclick = () => {
  const lines = [['Dienstnummer', 'IC-Name', 'Rang', 'Dienstzeit', 'Halbe Stunden', 'Auszahlung'],
    ...rows.map(x => [fmt(x.r.id), x.r.name, x.r.rank, duration(x.t), x.blocks, x.pay])]
    .map(row => row.map(csvCell).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\ufeff', lines], { type: 'text/csv;charset=utf-8' }));
  const a = el('a');
  a.href = url;
  a.download = 'LSPD_Paycheck.csv';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const nav = el('div');
nav.style.cssText = 'display:flex;gap:8px;margin-left:16px;flex-wrap:wrap';
const bMain = el('button', 'Personalverwaltung', 'small');
const bPay = el('button', 'Paycheck', 'small');
bMain.type = 'button';
bPay.type = 'button';
nav.append(bMain, bPay);
document.querySelector('.head').children[1].after(nav);
const h1 = document.querySelector('.head h1');

function show(pay) {
  mainView.style.display = pay ? 'none' : '';
  payView.style.display = pay ? '' : 'none';
  h1.textContent = pay ? 'Paycheck' : 'Personalverwaltung';
  bMain.className = 'small' + (pay ? '' : ' primary');
  bPay.className = 'small' + (pay ? ' primary' : '');
  if (pay) buildPay();
}
bMain.onclick = () => { show(false); history.replaceState(null, '', location.pathname + location.search); };
bPay.onclick = () => { show(true); history.replaceState(null, '', location.pathname + location.search + '#paycheck'); };
sel.onchange = buildPay;
only.onchange = buildPay;

const prevRender = render;
render = function () {
  prevRender();
  if (payView.style.display !== 'none') buildPay();
};
setInterval(() => { if (payView.style.display !== 'none') buildPay(); }, 30000);

show(location.hash === '#paycheck');
