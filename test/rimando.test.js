// Prove del rimando dal vecchio indirizzo della dashboard a quello sotto la piattaforma (app/rimando.js): node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const VECCHIO = 'fulvioferrara1984-hub.github.io', NUOVO = 'https://tgi-availability.web.app/availability/';

// archivi del browser finti: quel poco di IndexedDB che serve alla pulizia
function archivi({ auth, blocca } = {}) {
  const cancellati = [], dopo = (f) => setImmediate(f);
  return {
    cancellati, auth,
    deleteDatabase(nome) {
      const r = {}; cancellati.push(nome);
      dopo(() => (blocca ? r.onblocked && r.onblocked() : r.onsuccess()));
      return r;
    },
    open(nome) {
      const r = { nome };
      dopo(() => {
        if (!auth) {                                   // non esiste: il browser lo creerebbe vuoto, la pulizia lo annulla
          r.transaction = { abort() { r.annullato = true; } };
          r.onupgradeneeded(); assert.ok(r.annullato, 'un archivio che non c\'è non si crea'); r.onerror(); return;
        }
        r.result = {
          close() { r.chiuso = true; },
          transaction() {
            const t = { objectStore: () => ({
              getAllKeys() { const k = {}; dopo(() => { k.result = [...auth]; k.onsuccess(); dopo(() => t.oncomplete()); }); return k; },
              delete(chiave) { auth.splice(auth.indexOf(chiave), 1); },
            }) };
            return t;
          },
        };
        r.onsuccess();
      });
      return r;
    },
  };
}
const memoria = (dati) => ({
  dati, get length() { return Object.keys(dati).length; }, key: (i) => Object.keys(dati)[i] ?? null, removeItem: (k) => { delete dati[k]; },
});

// apre la pagina: hostname e # come nella barra degli indirizzi
function apri({ hostname, hash = '', idb = archivi(), locale = {}, sessione = {} }) {
  const passi = [];
  global.window = { indexedDB: idb, localStorage: memoria(locale), sessionStorage: memoria(sessione), stop: () => passi.push('stop') };
  global.location = window.location = { hostname, hash, replace: (u) => { passi.push(u); window.arrivata(); } };
  const arrivo = new Promise((f) => { window.arrivata = f; });
  delete require.cache[require.resolve('../app/rimando.js')];
  require('../app/rimando.js');
  return { passi, arrivo, nuovoIndirizzo: window.DO.nuovoIndirizzo };
}

test('nuovoIndirizzo: da github.io alla piattaforma, con lo stesso #', () => {
  const { nuovoIndirizzo } = apri({ hostname: 'localhost' });
  assert.equal(nuovoIndirizzo({ hostname: VECCHIO, hash: '' }), NUOVO);
  assert.equal(nuovoIndirizzo({ hostname: VECCHIO, hash: '#aggiornamenti' }), NUOVO + '#aggiornamenti');
  for (const hostname of ['tgi-availability.web.app', 'tgi-availability.firebaseapp.com', 'localhost', '127.0.0.1', ''])
    assert.equal(nuovoIndirizzo({ hostname, hash: '#aggiornamenti' }), null);
});

test('sotto la piattaforma e in locale non succede niente', async () => {
  for (const hostname of ['tgi-availability.web.app', 'localhost']) {
    const idb = archivi({ auth: ['firebase:authUser:K:supervisori'] });
    const p = apri({ hostname, idb });
    await new Promise((f) => setTimeout(f, 20));
    assert.deepEqual([p.passi, idb.cancellati, idb.auth.length], [[], [], 1]);
  }
});

test('da github.io: la pagina si ferma, i dati e l\'accesso dei supervisori spariscono, quelli degli operatori restano', async () => {
  const idb = archivi({ auth: ['firebase:authUser:K:supervisori', 'firebase:authUser:K:operatori'] });
  const locale = {
    'firebase:authUser:K:supervisori': '{}', 'firebase:authUser:K:operatori': '{}', 'do-tema': 'scuro',
    'firestore_targets_firestore/supervisori/tgi-availability/_4': '{}', 'firestore_targets_firestore/operatori/tgi-availability/_4': '{}',
  };
  const sessione = { 'firebase:authUser:K:supervisori': '{}', 'firebase:persistence:K:operatori': '"SESSION"' };
  const p = apri({ hostname: VECCHIO, hash: '#riepilogo', idb, locale, sessione });
  assert.deepEqual(p.passi, ['stop']);                 // niente altro della pagina parte
  await p.arrivo;
  assert.deepEqual(p.passi, ['stop', NUOVO + '#riepilogo']);
  assert.deepEqual(idb.cancellati, ['firestore/supervisori/tgi-availability/main']);
  assert.deepEqual(idb.auth, ['firebase:authUser:K:operatori']);
  assert.deepEqual(Object.keys(locale), ['firebase:authUser:K:operatori', 'do-tema', 'firestore_targets_firestore/operatori/tgi-availability/_4']);
  assert.deepEqual(Object.keys(sessione), ['firebase:persistence:K:operatori']);
});

test('mai entrato da questo computer, dashboard aperta altrove, dati del sito bloccati: il rimando parte lo stesso', async (t) => {
  await apri({ hostname: VECCHIO }).arrivo;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const bloccata = apri({ hostname: VECCHIO, idb: archivi({ auth: [], blocca: true }) });
  await new Promise((f) => setImmediate(() => setImmediate(f)));
  assert.deepEqual(bloccata.passi, ['stop']);
  t.mock.timers.tick(2000);
  await bloccata.arrivo;
  t.mock.timers.reset();
  const vietati = apri({ hostname: 'localhost' });
  Object.defineProperty(window, 'indexedDB', { get() { throw new Error('SecurityError'); } });
  Object.defineProperty(window, 'localStorage', { get() { throw new Error('SecurityError'); } });
  location.hostname = VECCHIO;
  delete require.cache[require.resolve('../app/rimando.js')];
  require('../app/rimando.js');
  await vietati.arrivo;
  assert.deepEqual(vietati.passi, ['stop', NUOVO]);
});

test('admin.html: il rimando è il primo script; la pagina degli operatori non lo ha', () => {
  const leggi = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.match(leggi('admin.html').match(/<script[^>]*>/)[0], /src="app\/rimando\.js\?v=57"/);
  assert.doesNotMatch(leggi('index.html'), /rimando/);
});
