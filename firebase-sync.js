// Live-Synchronisation der LSPD-Personalverwaltung mit Firebase Firestore
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getFirestore, collection, doc, setDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDQUl77fHd36A-uZM7saqmCG_6d9NeUHBU",
  authDomain: "lspd-verwaltung.firebaseapp.com",
  projectId: "lspd-verwaltung",
  storageBucket: "lspd-verwaltung.firebasestorage.app",
  messagingSenderId: "260893854140",
  appId: "1:260893854140:web:a965d49957cb166268c3b9"
};

const warn = msg => {
  const w = document.getElementById('storageWarning');
  w.textContent = msg;
  w.style.display = 'block';
};

const db = getFirestore(initializeApp(firebaseConfig));
const pick = r => ({ id: r.id, rank: r.rank, group: r.group, name: r.name, memo: r.memo, status: r.status });
const defaultJson = new Map(defaults.map(r => [r.id, JSON.stringify(pick(r))]));
const remote = new Map();

const note = document.querySelector('.note');
if (note) note.textContent = 'Für ein fiktives FiveM-LSPD. Änderungen und Dienstzeiten werden live über Firebase für alle Beamten synchronisiert. Es gibt keine Anmeldung oder serverseitige Kontrolle.';

onSnapshot(collection(db, 'dienstnummern'), snap => {
  for (const ch of snap.docChanges()) {
    const id = Number(ch.doc.id);
    if (ch.type === 'removed') remote.delete(id);
    else remote.set(id, JSON.stringify(pick(ch.doc.data())));
  }
  records = defaults.map(base => {
    const raw = remote.get(base.id);
    if (!raw) return { ...base };
    const d = JSON.parse(raw);
    const rank = rankGroups.has(d.rank) ? d.rank : base.rank;
    const status = ['Frei', 'Vergeben', 'Reserviert'].includes(d.status) ? d.status : 'Frei';
    return { ...base, rank, group: rankGroups.get(rank), name: String(d.name || ''), memo: String(d.memo || ''), status };
  });
  render();
}, err => warn('Verbindung zur Datenbank fehlgeschlagen: ' + err.message));

onSnapshot(collection(db, 'dienste'), snap => {
  shifts = snap.docs.map(d => d.data()).filter(x =>
    x && Number.isInteger(x.id) && x.id >= 1 && x.id <= 200 &&
    typeof x.name === 'string' && typeof x.rank === 'string' &&
    Number.isFinite(x.start) &&
    (x.end === null || (Number.isFinite(x.end) && x.end >= x.start)));
  render();
}, err => warn('Verbindung zur Datenbank fehlgeschlagen: ' + err.message));

const origSave = save;
save = function () {
  origSave();
  for (const r of records) {
    const j = JSON.stringify(pick(r));
    if (j !== (remote.get(r.id) ?? defaultJson.get(r.id))) {
      remote.set(r.id, j);
      setDoc(doc(db, 'dienstnummern', String(r.id)), pick(r))
        .catch(e => warn('Speichern fehlgeschlagen: ' + e.message));
    }
  }
};

const origStamp = stamp;
stamp = function (id, enter) {
  origStamp(id, enter);
  const s = shifts.filter(x => x.id === id).sort((a, b) => b.start - a.start)[0];
  if (s) {
    setDoc(doc(db, 'dienste', id + '_' + s.start), s)
      .catch(e => warn('Speichern fehlgeschlagen: ' + e.message));
  }
};
