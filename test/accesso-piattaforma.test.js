// Prove dell'ingresso unico: la dashboard servita dalla piattaforma (/availability/) ne usa l'accesso. Firebase JS SDK finto.
const test = require('node:test');
const assert = require('node:assert/strict');
const { register } = require('node:module');
const { pathToFileURL } = require('node:url');

register('./firebase-finto.mjs', pathToFileURL(__filename));
const memoria = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear() }; };
global.localStorage = memoria();
global.sessionStorage = memoria();
global.window = { addEventListener() {}, DO_CONFIG: { FIREBASE: { apiKey: 'prova', projectId: 'prova' }, ADMIN_INIZIALE: 'capo@x.it' } };
['comune', 'onsite', 'regole', 'richieste-evento', 'messaggi', 'building', 'partite-piattaforma', 'passi-piattaforma'].forEach((f) => require('../app/' + f + '.js'));
const DO = window.DO;

const NO_ACCESSO = 'Questa email non ha accesso alla dashboard: chiedi a un supervisore.';
const persona = (nome, campi) => Object.assign({ uid: 'u-' + nome, email: nome + '@x.it', emailVerified: true, getIdToken: async () => 'gettone-' + nome }, campi);
const STAFF = { 'staff/anna@x.it': { ruolo: 'ops', attivo: true }, 'staff/bea@x.it': { ruolo: 'admin', attivo: true }, 'staff/mario@x.it': { ruolo: 'marketing', attivo: true } };
const pausa = (ms = 30) => new Promise((fatto) => setTimeout(fatto, ms));

// Pagina appena aperta: `dentro` è chi è entrato nella piattaforma su questo computer (null se nessuno).
// Le memorie del browser restano da una pagina all'altra, se non si azzerano.
function pagina(dentro, { percorso = '/availability/', documenti = STAFF, extra } = {}) {
  delete require.cache[require.resolve('../app/dati-firebase.js')];
  require('../app/dati-firebase.js');
  const p = { chiamate: [], ascolti: [], accessi: {}, ricariche: 0, messaggi: [], FB: DO.firebase, documenti: Object.assign({}, documenti) };
  global.location = { pathname: percorso, reload: () => { p.ricariche++; } };
  const osservatori = [];
  p.cambiaPiattaforma = (u) => { p.accessi['[DEFAULT]'].currentUser = u; osservatori.forEach((cb) => cb(u)); };
  globalThis.__firebaseFinto = Object.assign({
    initializeApp: (cfg, nome = '[DEFAULT]') => ({ nome }),
    initializeAuth: (app, opzioni) => {
      const a = { nome: app.nome, persistenza: opzioni.persistence, currentUser: app.nome === (percorso.startsWith('/availability/') ? '[DEFAULT]' : 'supervisori') ? dentro : null, authStateReady: async () => {} };
      p.accessi[app.nome] = a;
      return a;
    },
    onAuthStateChanged: (a, cb) => { assert.equal(a.nome, '[DEFAULT]'); osservatori.push(cb); setTimeout(() => cb(a.currentUser), 0); return () => {}; },
    updateCurrentUser: async (a, u) => { p.chiamate.push('copia ' + (u ? u.uid : 'nessuno')); a.currentUser = u ? Object.assign({}, u) : null; },
    setPersistence: async (a, x) => { p.chiamate.push('persistenza ' + a.nome + ' ' + x); },
    signInWithEmailAndPassword: async (a, email) => { p.chiamate.push('entra ' + a.nome); const u = persona(email.split('@')[0]); if (a.nome === '[DEFAULT]') p.cambiaPiattaforma(u); else a.currentUser = u; },
    signOut: async (a) => { p.chiamate.push('esce ' + a.nome); if (a.nome === '[DEFAULT]') p.cambiaPiattaforma(null); else a.currentUser = null; },
    reauthenticateWithCredential: async (u) => { p.chiamate.push('riautentica ' + u.uid); },
    updatePassword: async (u) => { p.chiamate.push('password ' + u.uid); },
    getFirestore: () => { p.chiamate.push('senza copia'); return {}; },
    initializeFirestore: () => { p.chiamate.push('con copia'); return {}; },
    persistentLocalCache: () => ({}), persistentMultipleTabManager: () => ({}),
    terminate: async () => { p.chiamate.push('chiude'); }, clearIndexedDbPersistence: async () => { p.chiamate.push('cancella copia'); },
    doc: (db, ...x) => ({ path: x.join('/') }), collection: (db, nome) => ({ path: nome }), query: (c) => c, where: () => ({}), orderBy: () => ({}), limit: () => ({}),
    getDoc: async (rif) => { p.chiamate.push('legge ' + rif.path); const d = p.documenti[rif.path]; return { exists: () => d !== undefined, data: () => d }; },
    onSnapshot: (rif, ...resto) => { p.ascolti.push({ rif, errore: resto.filter((x) => typeof x === 'function')[1] }); return () => {}; },
  }, extra || {});
  DO.avviaPagina('admin', (messaggio) => p.messaggi.push(messaggio));
  return p;
}
const nuovoComputer = () => { localStorage.clear(); sessionStorage.clear(); };
const negaTutto = async (p) => { p.ascolti.forEach((a) => setTimeout(() => a.errore({ code: 'permission-denied' }), 0)); await pausa(60); };

test('chi è già nella piattaforma entra senza modulo, con la copia dei dati sul computer', async () => {
  nuovoComputer();
  const p = pagina(persona('anna'));
  assert.deepEqual(await p.FB.utente(), { admin: true, email: 'anna@x.it' });
  assert.equal(p.accessi.supervisori.currentUser.uid, 'u-anna');
  assert.ok(p.chiamate.includes('con copia'));
  assert.equal(DO.leggi('do-copia-di'), 'u-anna');
  await pausa();
  assert.equal(p.ricariche, 0);
});

test('l\'accesso della dashboard non resta sul computer: conta solo quello della piattaforma', async () => {
  nuovoComputer();
  const p = pagina(persona('anna'));
  await p.FB.utente();
  assert.equal(p.accessi.supervisori.persistenza, 'inMemoryPersistence');
  assert.deepEqual(p.accessi['[DEFAULT]'].persistenza, ['indexedDBLocalPersistence', 'browserLocalPersistence', 'browserSessionPersistence']);
});

test('nessuno nella piattaforma: si passa dal modulo, e una copia rimasta si cancella', async () => {
  nuovoComputer();
  let p = pagina(null);
  assert.equal(await p.FB.utente(), null);
  assert.ok(!p.chiamate.includes('con copia'));
  DO.scrivi('do-copia-di', 'u-anna', true);
  p = pagina(null);
  assert.equal(await p.FB.utente(), null);
  assert.ok(p.chiamate.includes('cancella copia'), p.chiamate.join());
  assert.equal(DO.leggi('do-copia-di'), null);
});

test('un\'altra persona sullo stesso computer: la copia di prima si cancella prima di ogni lettura', async () => {
  nuovoComputer();
  await pagina(persona('anna')).FB.utente();
  const p = pagina(persona('bea'));
  assert.deepEqual(await p.FB.utente(), { admin: true, email: 'bea@x.it' });
  const cancella = p.chiamate.indexOf('cancella copia'), legge = p.chiamate.findIndex((c) => c.startsWith('legge '));
  assert.ok(cancella >= 0 && cancella < legge, p.chiamate.join());
  assert.equal(DO.leggi('do-copia-di'), 'u-bea');
  // la stessa persona che riapre la pagina ritrova la sua copia
  const q = pagina(persona('bea'));
  await q.FB.utente();
  assert.ok(!q.chiamate.includes('cancella copia'));
});

test('copia di un\'altra persona che non si riesce a cancellare: si lavora senza copia e si riprova alla prossima apertura', async () => {
  nuovoComputer();
  await pagina(persona('anna')).FB.utente();
  const p = pagina(persona('bea'), { extra: { clearIndexedDbPersistence: async () => { throw Object.assign(new Error('in uso'), { code: 'failed-precondition' }); } } });
  assert.deepEqual(await p.FB.utente(), { admin: true, email: 'bea@x.it' });
  assert.ok(p.chiamate.indexOf('senza copia') >= 0 && p.chiamate.indexOf('senza copia') < p.chiamate.findIndex((c) => c.startsWith('legge ')), p.chiamate.join());
  assert.equal(DO.leggi('do-copia-di'), 'u-anna');
});

test('uscita dalla piattaforma, o un\'altra persona, con la dashboard aperta: la pagina si ricarica una volta sola', async () => {
  for (const chi of [null, persona('bea')]) {
    nuovoComputer();
    const p = pagina(persona('anna'));
    await p.FB.utente();
    await pausa();
    p.cambiaPiattaforma(persona('anna'));   // gettone rinnovato: stessa persona
    assert.equal(p.ricariche, 0);
    p.cambiaPiattaforma(chi);
    p.cambiaPiattaforma(chi);
    assert.equal(p.ricariche, 1);
  }
});

test('dal modulo si entra nella piattaforma, senza ricaricare la pagina', async () => {
  nuovoComputer();
  const p = pagina(null);
  await p.FB.utente();
  assert.deepEqual(await p.FB.accediSupervisore('Anna@x.it', 'password', true), { admin: true, email: 'anna@x.it' });
  assert.ok(p.chiamate.includes('entra [DEFAULT]') && !p.chiamate.includes('entra supervisori'), p.chiamate.join());
  // l'accesso resta dove lo tiene la piattaforma: spostarlo in un'altra memoria del browser separerebbe le due uscite
  assert.ok(!p.chiamate.some((c) => c.startsWith('persistenza')), p.chiamate.join());
  assert.equal(p.accessi.supervisori.currentUser.uid, 'u-anna');
  await pausa();
  assert.equal(p.ricariche, 0);
});

test('sotto la piattaforma «Ricorda» non conta: l\'accesso è uno solo, e la copia dei dati lo segue', async () => {
  nuovoComputer();
  const p = pagina(null);
  await p.FB.utente();
  await p.FB.accediSupervisore('anna@x.it', 'password', false);
  assert.ok(!p.chiamate.some((c) => c.startsWith('persistenza')), p.chiamate.join());
  const q = pagina(persona('anna'));
  await q.FB.utente();
  assert.ok(q.chiamate.includes('con copia'), q.chiamate.join());
});

test('password sbagliata nel modulo: chi è dentro la piattaforma ci resta', async () => {
  nuovoComputer();
  const p = pagina(persona('mario'), { extra: { signInWithEmailAndPassword: async () => { throw Object.assign(new Error('no'), { code: 'auth/invalid-credential' }); } } });
  await p.FB.utente();
  p.chiamate.length = 0;
  await assert.rejects(p.FB.accediSupervisore('mario@x.it', 'sbagliata', true), { message: 'Email o password errata.' });
  assert.deepEqual(p.chiamate, []);
  assert.equal(p.accessi['[DEFAULT]'].currentUser.uid, 'u-mario');
});

test('chi non è admin o ops: non entra, ma resta dentro la piattaforma e senza copia dei dati', async () => {
  nuovoComputer();
  const p = pagina(persona('mario'));
  assert.deepEqual(await p.FB.utente(), { negato: true, email: 'mario@x.it' });
  assert.ok(!p.chiamate.includes('esce [DEFAULT]'));
  assert.equal(p.accessi.supervisori.currentUser, null);
  assert.ok(p.chiamate.includes('cancella copia'));
  assert.equal(DO.leggi('do-copia-di'), null);
  // dal modulo entra un supervisore: nessuna ricarica
  assert.deepEqual(await p.FB.accediSupervisore('anna@x.it', 'password', true), { admin: true, email: 'anna@x.it' });
  assert.equal(p.ricariche, 0);
  // dal modulo entra chi non ha accesso: lo stesso messaggio di sempre, e resta dentro la piattaforma
  const q = pagina(null);
  await q.FB.utente();
  await assert.rejects(q.FB.accediSupervisore('mario@x.it', 'password', true), { message: NO_ACCESSO });
  assert.equal(q.accessi['[DEFAULT]'].currentUser.uid, 'u-mario');
  assert.equal(q.accessi.supervisori.currentUser, null);
});

test('indirizzo non confermato: si passa dal modulo, che manda il link', async () => {
  nuovoComputer();
  const p = pagina(persona('anna', { emailVerified: false }));
  assert.equal(await p.FB.utente(), null);
  assert.ok(!p.chiamate.some((c) => c.startsWith('legge ')), p.chiamate.join());
});

test('ruolo tolto con la dashboard aperta: esce una volta sola, la copia sparisce, la piattaforma resta dentro', async () => {
  nuovoComputer();
  const p = pagina(persona('anna'));
  await p.FB.utente();
  p.FB.ascolta(() => {});
  p.documenti['staff/anna@x.it'] = { ruolo: 'ops', attivo: false };
  await negaTutto(p);
  assert.deepEqual(p.messaggi, [NO_ACCESSO]);
  assert.ok(p.chiamate.includes('cancella copia'));
  assert.equal(DO.leggi('do-copia-di'), null);
  assert.ok(!p.chiamate.includes('esce [DEFAULT]'));
  assert.deepEqual(await p.FB.utente(), { negato: true, email: 'anna@x.it' });
  assert.equal(p.ricariche, 0);
});

test('regole che negano a chi per lo staff è supervisore: non si rientra da soli all\'infinito', async () => {
  nuovoComputer();
  const p = pagina(persona('bea'));
  await p.FB.utente();
  p.FB.ascolta(() => {});
  await negaTutto(p);
  assert.deepEqual(await p.FB.utente(), { negato: true, email: 'bea@x.it' });
  // ma chi rientra dal modulo ci riprova
  assert.deepEqual(await p.FB.accediSupervisore('bea@x.it', 'password', true), { admin: true, email: 'bea@x.it' });
  assert.deepEqual(await p.FB.utente(), { admin: true, email: 'bea@x.it' });
});

// Firebase chiude da sé la copia dell'accesso quando il gettone non si rinnova più (password cambiata altrove, account disattivato)
test('accesso revocato: si torna al modulo una volta sola, anche per l\'admin iniziale, che entra senza letture', async () => {
  for (const nome of ['capo', 'anna']) {
    nuovoComputer();
    const p = pagina(persona(nome));
    const revoca = () => { p.accessi['[DEFAULT]'].currentUser.getIdToken = async () => { p.cambiaPiattaforma(null); throw Object.assign(new Error('scaduto'), { code: 'auth/user-token-expired' }); }; };
    assert.equal((await p.FB.utente()).email, nome + '@x.it');
    p.FB.ascolta(() => {});
    revoca();
    p.accessi.supervisori.currentUser = null;
    await negaTutto(p);
    assert.deepEqual(p.messaggi, ['Sessione scaduta: accedi di nuovo.']);
    assert.ok(p.chiamate.includes('cancella copia'), p.chiamate.join());
    assert.equal(await p.FB.utente(), null);
    assert.equal(p.ricariche, 0);
  }
});

test('scaduta solo la copia, la piattaforma è ancora dentro: si rientra senza messaggi e senza perdere la copia dei dati', async () => {
  nuovoComputer();
  const p = pagina(persona('anna'));
  await p.FB.utente();
  p.FB.ascolta(() => {});
  p.chiamate.length = 0;   // la prima apertura cancella già di suo
  p.accessi.supervisori.currentUser = null;
  await negaTutto(p);
  assert.deepEqual(p.messaggi, ['']);
  assert.ok(!p.chiamate.includes('cancella copia'));
  assert.deepEqual(await p.FB.utente(), { admin: true, email: 'anna@x.it' });
});

test('dashboard aperta con un accesso già revocato: il modulo, non «non hai accesso»', async () => {
  nuovoComputer();
  const revocato = async () => { p.cambiaPiattaforma(null); throw Object.assign(new Error('scaduto'), { code: 'auth/user-token-expired' }); };
  const p = pagina(persona('anna', { getIdToken: revocato }), { extra: { getDoc: async () => { p.accessi.supervisori.currentUser = null; throw Object.assign(new Error('no'), { code: 'permission-denied' }); } } });
  assert.equal(await p.FB.utente(), null);
});

test('password cambiata dalla dashboard: si cambia nella piattaforma e l\'accesso si copia di nuovo', async () => {
  nuovoComputer();
  const p = pagina(persona('anna'));
  await p.FB.utente();
  p.chiamate.length = 0;
  let di = null;
  globalThis.__firebaseFinto.updatePassword = async (u) => { di = u; p.chiamate.push('password'); };
  await p.FB.cambiaPassword('vecchia-password', 'nuova-password');
  assert.equal(di, p.accessi['[DEFAULT]'].currentUser);
  assert.deepEqual(p.chiamate, ['riautentica u-anna', 'password', 'copia u-anna']);
});

test('Esci: chiude subito anche l\'accesso della piattaforma e passa dalla sua pagina di uscita, che riporta qui', async () => {
  nuovoComputer();
  const p = pagina(persona('anna'));
  await p.FB.utente();
  assert.equal(await p.FB.esci(), '/sign-out?from=availability');
  assert.ok(p.chiamate.includes('esce [DEFAULT]'), p.chiamate.join());   // anche se la rete cade prima della pagina di uscita
  assert.ok(p.chiamate.includes('cancella copia'));
  assert.equal(DO.leggi('do-copia-di'), null);
  assert.equal(p.ricariche, 0);
});

test('fuori dalla piattaforma tutto come prima: una sola app, accesso suo, copia solo con «Ricorda»', async () => {
  nuovoComputer();
  DO.scrivi('do-copia-di', 'u-altro', true);
  const p = pagina(persona('anna'), { percorso: '/TGISport_Disponibilita/admin.html' });
  assert.deepEqual(await p.FB.utente(), { admin: true, email: 'anna@x.it' });
  assert.deepEqual(Object.keys(p.accessi), ['supervisori']);
  assert.deepEqual(p.accessi.supervisori.persistenza, ['indexedDBLocalPersistence', 'browserLocalPersistence', 'browserSessionPersistence']);
  assert.deepEqual(p.chiamate, ['senza copia', 'legge staff/anna@x.it']);
  assert.equal(await p.FB.esci(), '');
  assert.ok(p.chiamate.includes('esce supervisori'));
  await p.FB.accediSupervisore('mario@x.it', 'password', true).catch(() => {});
  assert.ok(p.chiamate.includes('entra supervisori'));
  p.documenti['staff/mario@x.it'] = { ruolo: 'ops', attivo: true };
  await p.FB.accediSupervisore('mario@x.it', 'password', true);
  p.FB.ascolta(() => {});
  await negaTutto(p);
  assert.deepEqual(p.messaggi, ['Sessione scaduta: accedi di nuovo.']);
});
