// Prove dell'archivio su Firebase (app/dati-firebase.js) con un Firebase JS SDK finto: node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { register } = require('node:module');
const { pathToFileURL } = require('node:url');

register('./firebase-finto.mjs', pathToFileURL(__filename));
const memoria = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
global.localStorage = memoria();
global.sessionStorage = memoria();
global.window = { addEventListener() {}, DO_CONFIG: { FIREBASE: { apiKey: 'prova' }, ADMIN_INIZIALE: 'sup@x.it' } };
require('../app/comune.js');
require('../app/onsite.js');
require('../app/regole.js');
require('../app/richieste-evento.js');
require('../app/messaggi.js');
require('../app/building.js');
require('../app/partite-piattaforma.js');
require('../app/passi-piattaforma.js');
require('../app/dati-firebase.js');
const DO = window.DO, FB = DO.firebase;

// Firebase finto: un collega in sola visualizzazione collegato; ogni onSnapshot ricorda il suo gestore d'errore
function firebaseFinto() {
  const ascolti = [];
  globalThis.__firebaseFinto = {
    initializeApp: () => ({}),
    initializeAuth: () => ({ currentUser: { email: 'collega@x.it', emailVerified: true, getIdToken: async () => 'gettone' }, authStateReady: async () => {} }),
    getFirestore: () => ({}), initializeFirestore: () => ({}), persistentLocalCache: () => ({}), persistentMultipleTabManager: () => ({}),
    doc: (db, ...p) => ({ path: p.join('/') }), collection: (db, nome) => ({ path: nome }), query: (c) => c, where: () => ({}), orderBy: () => ({}), limit: () => ({}),
    getDoc: async (rif) => ({ exists: () => rif.path === 'visualizzatori/collega@x.it', data: () => ({}) }),
    onSnapshot: (rif, ...resto) => {
      const gestori = resto.filter((x) => typeof x === 'function');
      ascolti.push({ rif, errore: gestori[1] });
      return () => {};
    },
    // l'uscita scrive nella memoria del browser: non è immediata
    signOut: () => new Promise((fatto) => setTimeout(fatto, 20)),
  };
  return ascolti;
}

test('collega tolto con la dashboard aperta: una sola uscita anche se tutte le letture vengono negate insieme', async () => {
  const ascolti = firebaseFinto();
  const uscite = [];
  FB.configura('admin', (messaggio) => uscite.push(messaggio));
  assert.deepEqual(await FB.utente(), { admin: true, sola: true, email: 'collega@x.it' });
  FB.ascolta(() => {});
  assert.ok(!ascolti.some((a) => ['invii', 'richieste', 'visualizzatori'].includes(a.rif.path)));   // un collega non le ascolta
  // Firestore consegna ogni errore in un giro a parte (setTimeout 0)
  ascolti.forEach((a) => setTimeout(() => a.errore({ code: 'permission-denied' }), 0));
  await new Promise((fatto) => setTimeout(fatto, 120));
  assert.deepEqual(uscite, ['Questa email non ha accesso alla dashboard: chiedi a un supervisore.']);
});

// ---------------------------------------------------------------- piccoli miglioramenti
// archivio ricaricato da capo, con un Firebase finto in cui si sceglie l'utente collegato
function archivioNuovo(utente, extra) {
  delete require.cache[require.resolve('../app/dati-firebase.js')];
  require('../app/dati-firebase.js');
  const chiamate = [], ascolti = [];
  globalThis.__firebaseFinto = Object.assign({
    initializeApp: () => ({}),
    initializeAuth: () => ({ currentUser: utente, authStateReady: async () => {} }),
    getFirestore: () => { chiamate.push('getFirestore'); return {}; },
    initializeFirestore: () => { chiamate.push('initializeFirestore'); return {}; },
    persistentLocalCache: () => ({}), persistentMultipleTabManager: () => ({}),
    terminate: async () => { chiamate.push('terminate'); }, clearIndexedDbPersistence: async () => { chiamate.push('clearIndexedDbPersistence'); },
    doc: (db, ...p) => ({ path: p.join('/') }), collection: (db, nome) => ({ path: nome }), query: (c) => c, where: () => ({}), orderBy: () => ({}), limit: () => ({}),
    getDoc: async (rif) => ({ exists: () => rif.path === 'visualizzatori/collega@x.it', data: () => ({}) }),
    onSnapshot: (rif, ...resto) => { ascolti.push({ rif, errore: resto.filter((x) => typeof x === 'function')[1] }); return () => {}; },
    signOut: async () => {},
  }, extra || {});
  return { FB: window.DO.firebase, chiamate, ascolti };
}

test('collega tolto: si cancella anche la copia dei dati sul dispositivo', async () => {
  const { FB, chiamate, ascolti } = archivioNuovo({ email: 'collega@x.it', emailVerified: true, getIdToken: async () => 'g' });
  DO.avviaPagina('admin', () => {});
  DO.ricorda(true);   // «Ricorda su questo dispositivo»: la dashboard tiene la copia dei dati
  assert.equal((await FB.utente()).sola, true);
  assert.ok(chiamate.includes('initializeFirestore'));
  FB.ascolta(() => {});
  ascolti[0].errore({ code: 'permission-denied' });
  await new Promise((fatto) => setTimeout(fatto, 30));
  assert.ok(chiamate.includes('terminate') && chiamate.includes('clearIndexedDbPersistence'), chiamate.join());
  assert.equal(DO.ricordato(), false);
  DO.ricorda(false);
});

// ---------------------------------------------------------------- ingresso unico: chi entra lo dice lo staff della piattaforma
// documenti = { percorso: dati }; una funzione al posto dei dati lancia il suo errore
const lettureDa = (documenti, letti) => async (rif) => {
  letti.push(rif.path);
  const d = documenti[rif.path];
  if (typeof d === 'function') d();
  return { exists: () => d !== undefined, data: () => d };
};
const errore = (code) => () => { throw Object.assign(new Error(code), { code }); };
const entrato = (email) => ({ email, emailVerified: true, getIdToken: async () => 'g' });

test('ops e admin attivi della piattaforma: supervisori, con una sola lettura', async () => {
  for (const ruolo of ['ops', 'admin']) {
    const letti = [];
    const { FB } = archivioNuovo(entrato('Anna@x.it'), { getDoc: lettureDa({ 'staff/anna@x.it': { ruolo, attivo: true } }, letti) });
    DO.avviaPagina('admin', () => {});
    assert.deepEqual(await FB.utente(), { admin: true, email: 'anna@x.it' });
    assert.deepEqual(letti, ['staff/anna@x.it']);
  }
});

test('admin iniziale: supervisore senza letture, quindi anche senza rete', async () => {
  const letti = [];
  const { FB } = archivioNuovo(entrato('sup@x.it'), { getDoc: lettureDa({ 'staff/sup@x.it': errore('unavailable') }, letti) });
  DO.avviaPagina('admin', () => {});
  assert.deepEqual(await FB.utente(), { admin: true, email: 'sup@x.it' });
  assert.deepEqual(letti, []);
});

test('marketing: entra solo se è nell\'elenco in sola visualizzazione', async () => {
  const staff = { 'staff/anna@x.it': { ruolo: 'marketing', attivo: true } };
  let letti = [];
  let a = archivioNuovo(entrato('anna@x.it'), { getDoc: lettureDa(staff, letti) });
  DO.avviaPagina('admin', () => {});
  assert.equal(await a.FB.utente(), null);
  assert.deepEqual(letti, ['staff/anna@x.it', 'visualizzatori/anna@x.it']);
  a = archivioNuovo(entrato('anna@x.it'), { getDoc: lettureDa(Object.assign({ 'visualizzatori/anna@x.it': {} }, staff), []) });
  DO.avviaPagina('admin', () => {});
  assert.deepEqual(await a.FB.utente(), { admin: true, sola: true, email: 'anna@x.it' });
});

test('ruolo non leggibile per la rete: errore di connessione, non «non hai accesso», e nessuna uscita', async () => {
  let uscite = 0;
  const { FB } = archivioNuovo(entrato('anna@x.it'), { getDoc: lettureDa({ 'staff/anna@x.it': errore('unavailable') }, []), signOut: async () => { uscite++; } });
  DO.avviaPagina('admin', () => {});
  await assert.rejects(FB.utente(), /Connessione non riuscita/);
  assert.equal(uscite, 0);
});

test('lettura dello staff negata: come se il documento non ci fosse', async () => {
  const { FB } = archivioNuovo(entrato('anna@x.it'), { getDoc: lettureDa({ 'staff/anna@x.it': errore('permission-denied'), 'visualizzatori/anna@x.it': {} }, []) });
  DO.avviaPagina('admin', () => {});
  assert.deepEqual(await FB.utente(), { admin: true, sola: true, email: 'anna@x.it' });
});

test('modifica di un deployment: posti controllati sui dati letti nella transazione', async () => {
  const dep = { da: '2026-11-12', a: '2026-11-13', posti: { TL: 1, OP: 2 }, destinatari: ['x', 'y'], accettatiTL: [], accettatiOP: [], stato: 'aperta' };
  const scritte = [];
  const { FB } = archivioNuovo({ email: 'sup@x.it', emailVerified: true, getIdToken: async () => 'g' }, {
    getDoc: async () => ({ exists: () => true, data: () => dep }),   // lettura fuori dalla transazione: nessuno ha accettato
    runTransaction: async (db, lavoro) => lavoro({
      // nel frattempo due operatori hanno accettato
      get: async () => ({ exists: () => true, data: () => Object.assign({}, dep, { accettatiOP: ['x', 'y'] }) }),
      update: (rif, campi) => scritte.push(campi), set: (rif, campi) => scritte.push(campi),
    }),
  });
  DO.avviaPagina('admin', () => {});
  assert.deepEqual(await FB.utente(), { admin: true, email: 'sup@x.it' });
  await assert.rejects(FB.modificaOnsite('d1', { posti: { TL: 1, OP: 1 } }, {}), /I posti non possono essere meno di chi ha già accettato\./);
  assert.equal(scritte.length, 0);
});

test('importazione: gli operatori nuovi arrivano con i loro dati', async () => {
  const scritte = [];
  const { FB } = archivioNuovo({ email: 'sup@x.it', emailVerified: true, getIdToken: async () => 'g' }, {
    writeBatch: () => ({ set: (rif, dati) => scritte.push(dati), commit: async () => {} }),
  });
  DO.avviaPagina('admin', () => {});
  await FB.utente();
  await FB.importa({ operatori: [{ id: 'xls-z', nome: 'Zeno', ruolo: 'SUP', contratto: 'Coop', email: 'z@x.it', telefono: '+39 1', onsite: 'TL', attivo: false }], eventi: [], disponibilita: [], regole: null });
  const z = scritte[0];
  assert.deepEqual([z.email, z.telefono, z.onsite, z.attivo, z.ruolo], ['z@x.it', '+39 1', 'TL', false, 'SUP']);
});


test('contratto con data: la storia «da sempre» (dal vuoto) arriva a Firestore da salvaOperatore e dal ripristino', async () => {
  const scritte = [];
  const { FB } = archivioNuovo({ email: 'sup@x.it', emailVerified: true, getIdToken: async () => 'g' }, {
    updateDoc: async (rif, campi) => scritte.push(campi),
    writeBatch: () => ({ set: (rif, dati) => scritte.push(dati), commit: async () => {} }),
  });
  DO.avviaPagina('admin', () => {});
  await FB.utente();
  const storia = [{ dal: '', contratto: 'P.IVA' }, { dal: 'boh', contratto: 'Coop' }];
  await FB.salvaOperatore({ id: 'o1', nome: 'Mario', contratto: 'Coop', contrattoDal: '2026-11-14', contrattiPrecedenti: storia });
  await FB.importa({ operatori: [{ id: 'o1', nome: 'Mario', ruolo: 'OP', contratto: 'Coop', contrattoDal: '2026-11-14', contrattiPrecedenti: storia }], eventi: [], disponibilita: [], regole: null });
  assert.deepEqual(scritte.map((c) => [c.contrattoDal, c.contrattiPrecedenti]), [['2026-11-14', [{ dal: '', contratto: 'P.IVA' }]], ['2026-11-14', [{ dal: '', contratto: 'P.IVA' }]]]);
});

test('regole per gli operatori: lettura non riuscita → errore (la pagina tiene il valore già noto), documento assente → predefinite', async () => {
  const { FB } = archivioNuovo({ email: 'sup@x.it', emailVerified: true, getIdToken: async () => 'g' }, {
    getDoc: async (rif) => { if (rif.path === 'impostazioni/operativo') throw Object.assign(new Error('offline'), { code: 'unavailable' }); return { exists: () => false, data: () => ({}) }; },
  });
  DO.avviaPagina('admin', () => {});
  await assert.rejects(FB.leggiOperativo());
  const { FB: FB2 } = archivioNuovo({ email: 'sup@x.it', emailVerified: true, getIdToken: async () => 'g' }, {
    getDoc: async () => ({ exists: () => false, data: () => ({}) }),
  });
  assert.deepEqual(await FB2.leggiOperativo(), { telefono: '', giorniBlocco: 3 });
});

test('collega tolto con gli emulatori: il Firestore riaperto resta sull\'emulatore', async () => {
  DO.CONFIG.EMULATORI = true;
  try {
    const { FB, chiamate, ascolti } = archivioNuovo({ email: 'collega@x.it', emailVerified: true, getIdToken: async () => 'g' }, {
      connectAuthEmulator: () => chiamate.push('connectAuthEmulator'),
      connectFirestoreEmulator: () => chiamate.push('connectFirestoreEmulator'),
    });
    DO.avviaPagina('admin', () => {});
    DO.ricorda(true);
    await FB.utente();
    FB.ascolta(() => {});
    ascolti[0].errore({ code: 'permission-denied' });
    await new Promise((fatto) => setTimeout(fatto, 30));
    assert.equal(chiamate.filter((c) => c === 'connectFirestoreEmulator').length, 2, chiamate.join());
  } finally { DO.CONFIG.EMULATORI = false; DO.ricorda(false); }
});

test('importazione: disponibilità unite ai giorni presenti, on-site per intero con il compenso a parte', async () => {
  const scritte = [];
  const { FB } = archivioNuovo({ email: 'sup@x.it', emailVerified: true, getIdToken: async () => 'g' }, {
    writeBatch: () => ({ set: (rif, dati, opzioni) => scritte.push([rif.path, dati, opzioni]), commit: async () => {} }),
  });
  DO.avviaPagina('admin', () => {});
  await FB.utente();
  await FB.importa({ operatori: [], eventi: [], disponibilita: [], regole: null,
    disponibilitaBackup: [{ id: 'luca', giorni: { '2026-10-18': { s: 'D', n: '' } } }],
    onsite: [{ id: 'd7', luogo: 'Torino', giorni: [], destinatari: ['luca'], stato: 'aperta', compenso: 250 }] });
  assert.deepEqual(scritte, [
    ['disponibilita/luca', { giorni: { '2026-10-18': { s: 'D', n: '' } } }, { merge: true }],
    ['onsite/d7', { luogo: 'Torino', giorni: [], destinatari: ['luca'], stato: 'aperta' }, undefined],
    ['onsiteRiservato/d7', { compenso: 250 }, undefined],
  ]);
});

// ---------------------------------------------------------------- messaggi
test('risposta del supervisore: messaggio e voci lette nella stessa scrittura', async () => {
  const scritte = [];
  let commit = 0;
  const { FB } = archivioNuovo({ email: 'sup@x.it', emailVerified: true, getIdToken: async () => 'g' }, {
    doc: (a, ...p) => (p.length ? { path: p.join('/'), id: p[p.length - 1] } : { path: a.path + '/nuovo1', id: 'nuovo1' }),
    writeBatch: () => ({ set: (r, d) => scritte.push(['set', r.path, d]), update: (r, d) => scritte.push(['update', r.path, d]), commit: async () => { commit++; } }),
  });
  DO.avviaPagina('admin', () => {});
  assert.deepEqual(await FB.utente(), { admin: true, email: 'sup@x.it' });
  await assert.rejects(FB.messaggioSupervisore({ tipo: 'evento', rif: 'e1', operatoreId: 'op1', testo: '  ', autore: 'Giulia' }, { nome: 'Luca', email: '' }, '', []),
    /Scrivi un messaggio \(al massimo 500 caratteri\)\./);
  const r = await FB.messaggioSupervisore({ tipo: 'evento', rif: 'e1', operatoreId: 'op1', testo: ' Sì, portalo ', autore: 'Giulia' }, { nome: 'Luca', email: '' }, 'https://x/', ['v1', 'v2']);
  assert.equal(commit, 1);
  assert.deepEqual([r.id, r.senzaEmail], ['nuovo1', true]);
  const [tipo, percorso, doc] = scritte[0];
  assert.deepEqual([tipo, percorso], ['set', 'messaggi/nuovo1']);
  assert.deepEqual(Object.keys(doc).sort(), ['autore', 'da', 'letto', 'operatoreId', 'quando', 'rif', 'testo', 'tipo']);
  assert.deepEqual([doc.da, doc.testo, doc.autore, doc.letto], ['supervisore', 'Sì, portalo', 'Giulia', false]);
  assert.deepEqual(scritte.slice(1), [['update', 'invii/v1', { letto: true }], ['update', 'invii/v2', { letto: true }]]);
});

test('dashboard: ascolta anche i messaggi della stagione', async () => {
  const sup = archivioNuovo({ email: 'sup@x.it', emailVerified: true, getIdToken: async () => 'g' });
  DO.avviaPagina('admin', () => {});
  await sup.FB.utente();
  sup.FB.ascolta(() => {});
  assert.ok(sup.ascolti.some((a) => a.rif.path === 'messaggi'));
  // anche un collega in sola visualizzazione: le conversazioni si leggono
  const collega = archivioNuovo({ email: 'collega@x.it', emailVerified: true, getIdToken: async () => 'g' });
  DO.avviaPagina('admin', () => {});
  assert.equal((await collega.FB.utente()).sola, true);
  collega.FB.ascolta(() => {});
  assert.ok(collega.ascolti.some((a) => a.rif.path === 'messaggi'));
  assert.ok(!collega.ascolti.some((a) => a.rif.path === 'invii'));
});

// operatore collegato (account del codice) con un Firebase finto in cui si sceglie come va la scrittura
function archivioOperatore(commit, operatoreValido = () => true) {
  const scritte = [], uscite = [];
  let uscito = false;
  const { FB } = archivioNuovo({ uid: 'u1', email: 'demo0001@' + DO_DOMINIO, emailVerified: true, getIdToken: async () => 'g' }, {
    doc: (a, ...p) => (p.length ? { path: p.join('/'), id: p[p.length - 1] } : { path: a.path + '/nuovo-' + a.path, id: 'nuovo-' + a.path }),
    getDoc: async (rif) => {
      if (!operatoreValido()) { const e = new Error('negato'); e.code = 'permission-denied'; throw e; }
      if (rif.path === 'utenti/u1') return { exists: () => true, data: () => ({ operatoreId: 'op1' }) };
      return { exists: () => true, data: () => ({ nome: 'Marco Rossi', attivo: true }) };
    },
    writeBatch: () => ({ set: (r, d) => scritte.push(['set', r.path, d]), update: (r, d) => scritte.push(['update', r.path, d]), commit }),
    signOut: async () => { uscito = true; },
  });
  DO.avviaPagina('operatore', (m) => uscite.push(m));
  return { FB, scritte, uscite, uscito: () => uscito };
}
const DO_DOMINIO = 'operatori.tgi-disponibilita.example.com';
const evento = { id: 'e1', tipo: 'partita', titolo: 'Milan-Inter', data: '2026-10-24' };

test('messaggio dell\'operatore: messaggio e voce di Aggiornamenti nella stessa scrittura', async () => {
  let commit = 0;
  const a = archivioOperatore(async () => { commit++; });
  assert.equal((await a.FB.utente()).operatore.id, 'op1');
  const m = await a.FB.scriviMessaggio({ tipo: 'evento', rif: 'e1', testo: ' Porto il PC? ' }, evento);
  assert.equal(commit, 1);
  assert.deepEqual(a.scritte.map(([t, p]) => t + ' ' + p), ['set messaggi/nuovo-messaggi', 'set invii/nuovo-invii']);
  const [, , doc] = a.scritte[0], [, , voce] = a.scritte[1];
  assert.deepEqual(Object.keys(doc).sort(), ['autore', 'da', 'letto', 'operatoreId', 'quando', 'rif', 'testo', 'tipo']);
  assert.deepEqual([doc.da, doc.operatoreId, doc.autore, doc.testo], ['operatore', 'op1', 'Marco Rossi', 'Porto il PC?']);
  assert.deepEqual(Object.keys(voce).sort(), ['evento', 'letto', 'modifiche', 'nome', 'operatoreId', 'quando', 'tipo']);
  assert.deepEqual([voce.tipo, voce.evento.titolo, voce.evento.testo, voce.modifiche], ['messaggio', 'Milan-Inter', 'Porto il PC?', []]);
  assert.equal(m.id, 'nuovo-messaggi');
});

test('messaggio dell\'operatore rifiutato dalle regole: convocazione cambiata (si resta dentro) o accesso tolto (si esce)', async () => {
  const negato = async () => { const e = new Error('negato'); e.code = 'permission-denied'; throw e; };
  const cambiata = archivioOperatore(negato);
  await cambiata.FB.utente();
  await assert.rejects(cambiata.FB.scriviMessaggio({ tipo: 'evento', rif: 'e1', testo: 'ciao' }, evento), /La convocazione è cambiata: ricarica la pagina\./);
  assert.equal(cambiata.uscito(), false);
  let valido = true;
  const tolto = archivioOperatore(negato, () => valido);
  await tolto.FB.utente();
  valido = false;
  await assert.rejects(tolto.FB.scriviMessaggio({ tipo: 'evento', rif: 'e1', testo: 'ciao' }, evento), /Il tuo accesso non è più valido: contatta i supervisori\./);
  assert.equal(tolto.uscito(), true);
});

test('messaggi letti dall\'operatore: solo il campo letto', async () => {
  const a = archivioOperatore(async () => {});
  await a.FB.utente();
  await a.FB.segnaMessaggiLetti(['m1', 'm2']);
  assert.deepEqual(a.scritte, [['update', 'messaggi/m1', { letto: true }], ['update', 'messaggi/m2', { letto: true }]]);
  await a.FB.segnaMessaggiLetti([]);
  assert.equal(a.scritte.length, 2);
});

// ---------------------------------------------------------------- on-site dalla piattaforma
test('eventi legati: letti → evento, eliminati → null, non riusciti assenti (la dashboard li ritenta)', async () => {
  const { FB } = archivioNuovo({ email: 'sup@x.it', emailVerified: true, getIdToken: async () => 'g' }, {
    getDoc: async (rif) => {
      if (rif.path === 'progetti/rete') throw new Error('rete');
      return { exists: () => rif.path === 'progetti/p1', data: () => ({ data: '2026-11-04' }) };
    },
  });
  DO.avviaPagina('admin', () => {});
  await FB.utente();
  assert.deepEqual(await FB.leggiProgetti(['p1', 'via', 'rete']), { p1: { id: 'p1', data: '2026-11-04' }, via: null });
});

test('eventi on-site: permesso negato → nessun riquadro, in silenzio; un altro errore → errore, non un elenco vuoto', async () => {
  const avvisi = [];
  const avvisoOriginale = console.warn;
  console.warn = (...a) => avvisi.push(a.join(' '));
  try {
    const { FB, ascolti } = archivioNuovo({ email: 'sup@x.it', emailVerified: true, getIdToken: async () => 'g' });
    DO.avviaPagina('admin', () => {});
    await FB.utente();
    const viste = [], errori = [];
    const ascolta = () => { FB.ascoltaProgettiOnsite((l) => viste.push(l), (e) => errori.push(e.message)); return ascolti[ascolti.length - 1]; };
    // regole non ancora pubblicate: come prima, elenco vuoto e niente in console
    ascolta().errore(Object.assign(new Error('negato'), { code: 'permission-denied' }));
    assert.deepEqual([viste, errori, avvisi], [[[]], [], []]);
    // ogni altro errore (rete, indice): chi ascolta lo sa, il riquadro non sparisce come se non ci fosse niente da richiedere
    ascolta().errore(Object.assign(new Error('indice mancante'), { code: 'failed-precondition' }));
    assert.deepEqual([viste, errori], [[[]], ['indice mancante']]);
    assert.equal(avvisi.length, 1);
  } finally { console.warn = avvisoOriginale; }
});

// ---------------------------------------------------------------- building dalla piattaforma
const SUP = { email: 'sup@x.it', emailVerified: true, getIdToken: async () => 'g' };

test('building: eventi della piattaforma a gruppi di 30 giorni', async () => {
  const letture = [];
  const date = Array.from({ length: 31 }, (_, i) => '2026-11-' + String(i + 1).padStart(2, '0'));
  const { FB } = archivioNuovo(SUP, {
    where: (...a) => a, query: (c, ...w) => ({ c, w }),
    getDocs: async (q) => {
      letture.push(q);
      const gruppo = q.w[0][2];
      return { docs: gruppo.slice(0, 1).map((d) => ({ id: 'p' + d.slice(-2), data: () => ({ data: d, squadraA: 'Milan' }) })) };
    },
  });
  DO.avviaPagina('admin', () => {});
  await FB.utente();
  const eventi = await FB.leggiProgettiDelleDate(date);
  assert.deepEqual(letture.map((q) => [q.c.path, q.w[0][0], q.w[0][1], q.w[0][2].length]), [['progetti', 'data', 'in', 30], ['progetti', 'data', 'in', 1]]);
  assert.deepEqual(letture[0].w[0][2], date.slice(0, 30));
  assert.deepEqual(letture[1].w[0][2], ['2026-11-31']);
  assert.deepEqual(eventi, [{ id: 'p01', data: '2026-11-01', squadraA: 'Milan' }, { id: 'p31', data: '2026-11-31', squadraA: 'Milan' }]);
});

test('building: lettura negata o non riuscita → null (non «nessun evento»), nessuna data → []', async () => {
  let letture = 0;
  const avvisi = [];
  const avvisoOriginale = console.warn;
  console.warn = (...a) => avvisi.push(a.join(' '));
  try {
    for (const errore of [Object.assign(new Error('negato'), { code: 'permission-denied' }), new Error('rete')]) {
      const { FB } = archivioNuovo(SUP, { where: (...a) => a, query: (c, ...w) => ({ c, w }), getDocs: async () => { letture++; throw errore; } });
      DO.avviaPagina('admin', () => {});
      await FB.utente();
      assert.equal(await FB.leggiProgettiDelleDate(['2026-11-01']), null);
    }
    assert.equal(letture, 2);
    // permesso negato in silenzio (regole non ancora pubblicate), ogni altro errore in console
    assert.equal(avvisi.length, 1);
    assert.match(avvisi[0], /rete/);
    const { FB } = archivioNuovo(SUP, { where: (...a) => a, query: (c, ...w) => ({ c, w }), getDocs: async () => { letture++; return { docs: [] }; } });
    DO.avviaPagina('admin', () => {});
    await FB.utente();
    assert.deepEqual(await FB.leggiProgettiDelleDate([]), []);
    assert.equal(letture, 2);
    // lettura riuscita ma senza eventi: [] (diverso da una lettura fallita)
    assert.deepEqual(await FB.leggiProgettiDelleDate(['2026-11-01']), []);
    assert.equal(letture, 3);
  } finally { console.warn = avvisoOriginale; }
});

// transazione finta su un solo documento: restituisce le scritture fatte
function transazioneSu(dati) {
  const scritte = [];
  return {
    scritte,
    extra: {
      arrayUnion: (...v) => ({ unione: v }),
      runTransaction: async (db, lavoro) => lavoro({
        get: async () => ({ exists: () => !!dati, data: () => dati }),
        update: (rif, campi) => scritte.push([rif.path, campi]),
      }),
    },
  };
}

// convocazione che il supervisore ha davanti: la transazione scrive solo se il documento è ancora quella partita
const ATTESO = { data: '2026-11-10', titolo: 'Milan-Inter' };
const partita = (campi) => Object.assign({ data: ATTESO.data, titolo: ATTESO.titolo }, campi);

test('building cambiato: da rimandare una volta sola', async () => {
  const letta = transazioneSu(partita({ inviata: true, stato: 'confermato', building: 'T1' }));
  const { FB } = archivioNuovo(SUP, letta.extra);
  DO.avviaPagina('admin', () => {});
  await FB.utente();
  assert.equal(await FB.scriviBuilding('c1', 'T1', 'T3', true, ATTESO), true);
  assert.equal(letta.scritte.length, 1);
  const [percorso, campi] = letta.scritte[0];
  assert.equal(percorso, 'eventi/c1');
  assert.deepEqual(Object.keys(campi).sort(), ['building', 'inviata', 'risposta', 'stato', 'storico']);
  assert.deepEqual([campi.building, campi.inviata, campi.stato, campi.risposta], ['T3', false, 'assegnato', '']);
  assert.equal(campi.storico.unione.length, 1);
  assert.equal(campi.storico.unione[0].testo, 'Building cambiato nella piattaforma: T1 → T3: convocazione da rimandare');
  // già rimessa da inviare da un altro supervisore: niente di nuovo
  const rimessa = transazioneSu(partita({ inviata: false, stato: 'assegnato', building: 'T3' }));
  const { FB: FB2 } = archivioNuovo(SUP, rimessa.extra);
  DO.avviaPagina('admin', () => {});
  await FB2.utente();
  assert.equal(await FB2.scriviBuilding('c1', 'T1', 'T3', true, ATTESO), false);
  assert.equal(rimessa.scritte.length, 0);
});

test('inviata prima del building: solo il campo', async () => {
  const vecchia = transazioneSu(partita({ inviata: true, stato: 'convocato' }));
  const { FB } = archivioNuovo(SUP, vecchia.extra);
  DO.avviaPagina('admin', () => {});
  await FB.utente();
  assert.equal(await FB.scriviBuilding('c1', undefined, 'T1', false, ATTESO), true);
  const [percorso, campi] = vecchia.scritte[0];
  assert.equal(percorso, 'eventi/c1');
  assert.deepEqual(Object.keys(campi).sort(), ['building', 'storico']);
  assert.equal(campi.building, 'T1');
  assert.equal(campi.storico.unione[0].testo, 'Building dalla piattaforma: T1');
  // inviata senza building (campo vuoto, non assente): non si tocca
  const senza = transazioneSu(partita({ inviata: true, stato: 'convocato', building: '' }));
  const { FB: FB2 } = archivioNuovo(SUP, senza.extra);
  DO.avviaPagina('admin', () => {});
  await FB2.utente();
  assert.equal(await FB2.scriviBuilding('c1', undefined, 'T1', false, ATTESO), false);
  assert.equal(senza.scritte.length, 0);
});

test('building: convocazione cambiata nel frattempo (non più inviata, rifiutata, building diverso) → nessuna scrittura', async () => {
  for (const dati of [
    partita({ inviata: false, stato: 'assegnato', building: 'T1' }),
    partita({ inviata: true, stato: 'rifiutato', building: 'T1' }),
    partita({ inviata: true, stato: 'confermato', building: 'T2' }),
    null,
  ]) {
    const t = transazioneSu(dati);
    const { FB } = archivioNuovo(SUP, t.extra);
    DO.avviaPagina('admin', () => {});
    await FB.utente();
    assert.equal(await FB.scriviBuilding('c1', 'T1', 'T3', true, ATTESO), false, JSON.stringify(dati));
    assert.equal(t.scritte.length, 0);
  }
});

test('building: documento di un\'altra partita (titolo o data diversi) o atteso mancante → nessuna scrittura', async () => {
  for (const [dati, atteso] of [
    [partita({ inviata: true, stato: 'confermato', building: 'T1', titolo: 'Juventus-Roma' }), ATTESO],
    [partita({ inviata: true, stato: 'confermato', building: 'T1', data: '2026-11-11' }), ATTESO],
    [partita({ inviata: true, stato: 'confermato', building: 'T1' }), { data: ATTESO.data, titolo: 'Inter-Milan' }],
    [partita({ inviata: true, stato: 'confermato', building: 'T1' }), { data: '2026-11-17', titolo: ATTESO.titolo }],
    [partita({ inviata: true, stato: 'confermato', building: 'T1' }), undefined],
  ]) {
    for (const rimanda of [true, false]) {
      const t = transazioneSu(dati);
      const { FB } = archivioNuovo(SUP, t.extra);
      DO.avviaPagina('admin', () => {});
      await FB.utente();
      assert.equal(await FB.scriviBuilding('c1', rimanda ? 'T1' : undefined, 'T3', rimanda, atteso), false, JSON.stringify([dati, atteso]));
      assert.equal(t.scritte.length, 0);
    }
  }
  // stessa partita: scrive
  const t = transazioneSu(partita({ inviata: true, stato: 'confermato', building: 'T1' }));
  const { FB } = archivioNuovo(SUP, t.extra);
  DO.avviaPagina('admin', () => {});
  await FB.utente();
  assert.equal(await FB.scriviBuilding('c1', 'T1', 'T3', true, ATTESO), true);
});

test('invio: building sulle partite, non sui turni', async () => {
  const aggiornate = {};
  const { FB } = archivioNuovo(SUP, {
    arrayUnion: (...v) => ({ unione: v }),
    writeBatch: () => ({ update: (rif, campi) => { aggiornate[rif.path] = campi; }, commit: async () => {} }),
  });
  DO.avviaPagina('admin', () => {});
  await FB.utente();
  await FB.inviaConvocazioni([{ id: 'c1', tipo: 'partita', building: 'T1' }, { id: 'c2', tipo: 'partita', building: '' }, { id: 'c3', tipo: 'partita' }, { id: 't1', tipo: 'supervisione', building: 'T1' }], [], '');
  assert.equal(aggiornate['eventi/c1'].building, 'T1');
  // '' = inviata senza building
  assert.equal(aggiornate['eventi/c2'].building, '');
  // chiave assente (building non letti dalla piattaforma): il campo non si scrive, lo riceverà alla prossima apertura
  assert.ok(!('building' in aggiornate['eventi/c3']));
  assert.equal(aggiornate['eventi/c3'].stato, 'convocato');
  assert.ok(!('building' in aggiornate['eventi/t1']));
  assert.equal(aggiornate['eventi/t1'].stato, 'convocato');
});

test('importazione: building conservato solo se c\'è', async () => {
  const scritte = {};
  const { FB } = archivioNuovo(SUP, { writeBatch: () => ({ set: (rif, dati) => { scritte[rif.path] = dati; }, commit: async () => {} }) });
  DO.avviaPagina('admin', () => {});
  await FB.utente();
  const base = { tipo: 'partita', data: '2026-11-10', titolo: 'Milan-Inter', operatoreId: 'op1', stato: 'convocato', inviata: true, storico: [] };
  await FB.importa({ operatori: [], eventi: [Object.assign({ id: 'a', building: 'T3' }, base), Object.assign({ id: 'b' }, base)], disponibilita: [], regole: null });
  assert.equal(scritte['eventi/a'].building, 'T3');
  assert.ok(!('building' in scritte['eventi/b']));
});

// transazione finta su un archivio in memoria: { docs, scritte }
function archivioTransazioni(docs) {
  const scritte = [];
  const rif = (r) => r.path;
  return {
    scritte, docs,
    extra: {
      arrayUnion: (...v) => ({ unione: v }),
      runTransaction: async (db, lavoro) => lavoro({
        get: async (r) => ({ exists: () => rif(r) in docs, data: () => docs[rif(r)] }),
        set: (r, dati) => { scritte.push({ tipo: 'set', path: rif(r), dati }); docs[rif(r)] = dati; },
        update: (r, dati) => { scritte.push({ tipo: 'update', path: rif(r), dati }); },
      }),
    },
  };
}

test('partita dalla piattaforma: due creazioni dello stesso evento → un solo documento', async () => {
  const arc = archivioTransazioni({});
  const { FB } = archivioNuovo(SUP, arc.extra);
  DO.avviaPagina('admin', () => {});
  await FB.utente();
  const campi = { tipo: 'partita', competizione: 'Ligue 1', data: '2026-11-18', titolo: 'A – B', orario: '18:00', progettoId: 'p1' };
  assert.equal(await FB.creaPartitaPiattaforma('p1', campi, 'Creata dalla piattaforma (2627-SA-042)'), true);
  assert.equal(arc.scritte.length, 1);
  const d = arc.scritte[0];
  assert.equal(d.path, 'eventi/p-p1');
  assert.equal(d.dati.stato, 'da-assegnare');
  assert.equal(d.dati.progettoId, 'p1');
  assert.deepEqual([d.dati.operatoreId, d.dati.inviata, d.dati.risposta, d.dati.rispostaIl], ['', false, '', '']);
  assert.equal(d.dati.storico[0].testo, 'Creata dalla piattaforma (2627-SA-042)');
  assert.ok(d.dati.creato);
  assert.equal(await FB.creaPartitaPiattaforma('p1', campi, 'Creata dalla piattaforma (2627-SA-042)'), false);
  assert.equal(arc.scritte.length, 1);
});

test('partita dalla piattaforma: il progettoId viene dall\'argomento, anche se i campi non lo hanno', async () => {
  const arc = archivioTransazioni({});
  const { FB } = archivioNuovo(SUP, arc.extra);
  DO.avviaPagina('admin', () => {});
  await FB.utente();
  assert.equal(await FB.creaPartitaPiattaforma('p9', { tipo: 'partita', competizione: 'Ligue 1', data: '2026-11-18', titolo: 'A – B', orario: '18:00' }, 'Creata'), true);
  assert.equal(arc.scritte[0].path, 'eventi/p-p9');
  assert.equal(arc.scritte[0].dati.progettoId, 'p9');
});

test('partita dalla piattaforma: le ore restano sulla partita creata; assenti restano assenti', async () => {
  const arc = archivioTransazioni({});
  const { FB } = archivioNuovo(SUP, arc.extra);
  DO.avviaPagina('admin', () => {});
  await FB.utente();
  const campi = { tipo: 'partita', competizione: 'Ligue 1', data: '2026-11-18', titolo: 'A – B', orario: '18:00', primaPiattaforma: 3, dopoPiattaforma: null };
  assert.equal(await FB.creaPartitaPiattaforma('p1', campi, 'Creata'), true);
  assert.equal(arc.scritte[0].dati.primaPiattaforma, 3);
  assert.equal(arc.scritte[0].dati.dopoPiattaforma, null);
  const senza = Object.assign({}, campi);
  delete senza.primaPiattaforma; delete senza.dopoPiattaforma;
  assert.equal(await FB.creaPartitaPiattaforma('p2', senza, 'Creata'), true);
  assert.ok(!('primaPiattaforma' in arc.scritte[1].dati));
  assert.ok(!('dopoPiattaforma' in arc.scritte[1].dati));
});

test('aggiornamento dalla piattaforma: scrive solo se la partita è come il giro l\'ha vista', async () => {
  const visto = { data: '2026-11-18', titolo: 'A – B', orario: '18:00', inviata: false, stato: 'da-assegnare', convocazione: '', fine: '',
    primaPiattaforma: null, dopoPiattaforma: null };
  const atteso = Object.assign({ progettoId: '' }, visto);
  const campi = { orario: '19:00', progettoId: 'p1' };
  // anche le ore della piattaforma: due dashboard al primo giro non scrivono due volte la stessa nota
  const cambi = { progettoId: { progettoId: 'p9' }, orario: { orario: '20:00' }, inviata: { inviata: true }, stato: { stato: 'assegnato' },
    data: { data: '2026-11-19' }, titolo: { titolo: 'C – D' }, convocazione: { convocazione: '15:00' }, fine: { fine: '23:00' },
    primaPiattaforma: { primaPiattaforma: 3 }, dopoPiattaforma: { dopoPiattaforma: 2.5 } };
  for (const [nome, cambio] of Object.entries(cambi)) {
    const arc = archivioTransazioni({ 'eventi/e1': Object.assign({}, visto, cambio) });
    const { FB } = archivioNuovo(SUP, arc.extra);
    DO.avviaPagina('admin', () => {});
    await FB.utente();
    assert.equal(await FB.aggiornaDallaPiattaforma('e1', atteso, campi, 'nota'), false, nome);
    assert.equal(arc.scritte.length, 0, nome);
  }
  // atteso senza progettoId mentre nel frattempo la partita è stata collegata a un altro evento
  const collegata = archivioTransazioni({ 'eventi/e1': Object.assign({}, visto, { progettoId: 'p2' }) });
  const { FB: FC } = archivioNuovo(SUP, collegata.extra);
  DO.avviaPagina('admin', () => {});
  await FC.utente();
  const senzaProgetto = Object.assign({}, atteso);
  delete senzaProgetto.progettoId;
  assert.equal(await FC.aggiornaDallaPiattaforma('e1', senzaProgetto, campi, 'nota'), false);
  assert.equal(collegata.scritte.length, 0);
  const assente = archivioTransazioni({});
  const { FB: FA } = archivioNuovo(SUP, assente.extra);
  DO.avviaPagina('admin', () => {});
  await FA.utente();
  assert.equal(await FA.aggiornaDallaPiattaforma('e1', atteso, campi, 'nota'), false);
  assert.equal(assente.scritte.length, 0);
  // ore assenti quando il giro l'ha vista (partita di prima della v47), null adesso: un'altra dashboard le ha già scritte
  const scritte = archivioTransazioni({ 'eventi/e1': Object.assign({}, visto) });
  const { FB: FS } = archivioNuovo(SUP, scritte.extra);
  DO.avviaPagina('admin', () => {});
  await FS.utente();
  const senzaOre = Object.assign({}, atteso, { primaPiattaforma: undefined, dopoPiattaforma: undefined });
  assert.equal(await FS.aggiornaDallaPiattaforma('e1', senzaOre, campi, 'nota'), false);
  assert.equal(scritte.scritte.length, 0);
  // uguale (progettoId e inviata assenti sul documento contano come '' e false; ritrovo e fine assenti come '')
  const arc = archivioTransazioni({ 'eventi/e1': Object.assign({}, visto) });
  delete arc.docs['eventi/e1'].inviata;
  delete arc.docs['eventi/e1'].convocazione;
  delete arc.docs['eventi/e1'].fine;
  delete arc.docs['eventi/e1'].primaPiattaforma;
  delete arc.docs['eventi/e1'].dopoPiattaforma;
  const { FB } = archivioNuovo(SUP, arc.extra);
  DO.avviaPagina('admin', () => {});
  await FB.utente();
  assert.equal(await FB.aggiornaDallaPiattaforma('e1', senzaOre, campi, 'Collegata alla piattaforma (2627-SA-042)'), true);
  assert.equal(arc.scritte.length, 1);
  assert.equal(arc.scritte[0].tipo, 'update');
  assert.equal(arc.scritte[0].path, 'eventi/e1');
  assert.equal(arc.scritte[0].dati.orario, '19:00');
  assert.equal(arc.scritte[0].dati.progettoId, 'p1');
  assert.equal(arc.scritte[0].dati.storico.unione[0].testo, 'Collegata alla piattaforma (2627-SA-042)');
});

test('eventi della finestra: lettura non riuscita → null, permesso negato → null in silenzio', async () => {
  const avvisi = [];
  const avviso = console.warn;
  console.warn = (...a) => avvisi.push(a);
  try {
    const { FB } = archivioNuovo(SUP, { getDocs: async () => { throw Object.assign(new Error('offline'), { code: 'unavailable' }); } });
    DO.avviaPagina('admin', () => {});
    await FB.utente();
    assert.equal(await FB.leggiProgettiFinestra('2026-11-06', '2026-12-06'), null);
    assert.equal(avvisi.length, 1);
    const { FB: FN } = archivioNuovo(SUP, { getDocs: async () => { throw Object.assign(new Error('negato'), { code: 'permission-denied' }); } });
    DO.avviaPagina('admin', () => {});
    await FN.utente();
    assert.equal(await FN.leggiProgettiFinestra('2026-11-06', '2026-12-06'), null);
    assert.equal(avvisi.length, 1);
    const { FB: FO } = archivioNuovo(SUP, { getDocs: async () => ({ docs: [{ id: 'p1', data: () => ({ data: '2026-11-18' }) }] }) });
    DO.avviaPagina('admin', () => {});
    await FO.utente();
    assert.deepEqual(await FO.leggiProgettiFinestra('2026-11-06', '2026-12-06'), [{ id: 'p1', data: '2026-11-18' }]);
  } finally { console.warn = avviso; }
});

test('competizioni della piattaforma: documento assente → [], errore → null', async () => {
  const { FB } = archivioNuovo(SUP, { getDoc: async (rif) => ({ exists: () => rif.path === 'visualizzatori/collega@x.it', data: () => ({}) }) });
  DO.avviaPagina('admin', () => {});
  await FB.utente();
  assert.deepEqual(await FB.leggiCompetizioniPiattaforma(), []);
  const richiesta = { nome: 'Cup', sport: 'Calcio', compenso: 'notturno', prima: 3, dopo: 1, chiesta: '2026-12-16T12:00:00.000Z', da: 'a@b.it' };
  const { FB: FP } = archivioNuovo(SUP, { getDoc: async (rif) => ({ exists: () => true, data: () => ({ competizioni: [{ nome: 'L1', nomeDisponibilita: 'Ligue 1', orePrima: 3, oreDopo: 2.5, x: 1 }, { nome: 'Cup', orePrima: '4', oreDopo: -1, creaInDisponibilita: richiesta }] }) }) });
  DO.avviaPagina('admin', () => {});
  await FP.utente();
  assert.deepEqual(await FP.leggiCompetizioniPiattaforma(), [{ nome: 'L1', nomeDisponibilita: 'Ligue 1', orePrima: 3, oreDopo: 2.5, creaInDisponibilita: null },
    { nome: 'Cup', nomeDisponibilita: '', orePrima: null, oreDopo: null, creaInDisponibilita: { nome: 'Cup', sport: 'Calcio', compenso: 'notturno', prima: 3, dopo: 1, chiesta: '2026-12-16T12:00:00.000Z' } }]);
  const { FB: FE } = archivioNuovo(SUP, { getDoc: async () => { throw Object.assign(new Error('offline'), { code: 'unavailable' }); } });
  DO.avviaPagina('admin', () => {});
  await FE.utente();
  assert.equal(await FE.leggiCompetizioniPiattaforma(), null);
});

test('pulisciEvento conserva progettoId', async () => {
  const scritte = {};
  const { FB } = archivioNuovo(SUP, { writeBatch: () => ({ set: (rif, dati) => { scritte[rif.path] = dati; }, commit: async () => {} }) });
  DO.avviaPagina('admin', () => {});
  await FB.utente();
  const base = { tipo: 'partita', data: '2026-11-10', titolo: 'Milan-Inter', operatoreId: 'op1', stato: 'convocato', inviata: true, storico: [] };
  await FB.importa({ operatori: [], eventi: [Object.assign({ id: 'a', progettoId: 'p1' }, base), Object.assign({ id: 'b' }, base), Object.assign({ id: 'c', progettoId: 'x'.repeat(50) }, base)], disponibilita: [], regole: null });
  assert.equal(scritte['eventi/a'].progettoId, 'p1');
  assert.ok(!('progettoId' in scritte['eventi/b']));
  assert.equal(scritte['eventi/c'].progettoId.length, 40);
});

// ---------- competizioni richieste dalla piattaforma (v49) ----------
const RICHIESTA = { nome: 'SUPERCOPPA ITALIANA', creaInDisponibilita: { nome: 'Supercoppa Italiana', sport: 'Calcio', compenso: 'diurno', prima: 4, dopo: 2, chiesta: '2026-12-16T12:00:00.000Z' } };

test('competizioni dalla piattaforma: la transazione aggiunge la competizione e registra la richiesta, senza toccare dal, precedenti e tariffe', async () => {
  const regole = { dal: '2026-11-15', precedenti: [{ dal: '', tariffe: {} }], tariffe: { 'P.IVA': { diurno: 150 } }, sport: ['Calcio'], competizioni: [{ nome: 'Serie A', sport: 'Calcio', prima: 4, dopo: 2 }] };
  const arc = archivioTransazioni({ 'impostazioni/regole': regole });
  const { FB } = archivioNuovo(SUP, arc.extra);
  DO.avviaPagina('admin', () => {});
  await FB.utente();
  const r = await FB.aggiungiCompetizioniPiattaforma([RICHIESTA]);
  assert.deepEqual(r.nomi, ['Supercoppa Italiana']);
  assert.equal(arc.scritte.length, 1);
  assert.deepEqual([arc.scritte[0].tipo, arc.scritte[0].path], ['set', 'impostazioni/regole']);
  const d = arc.scritte[0].dati;
  assert.deepEqual([d.dal, d.precedenti, d.tariffe, d.sport], [regole.dal, regole.precedenti, regole.tariffe, regole.sport]);
  assert.deepEqual(d.competizioni.map((c) => c.nome), ['Serie A', 'Supercoppa Italiana']);
  assert.deepEqual(d.competizioni[1], { nome: 'Supercoppa Italiana', sport: 'Calcio', compenso: 'diurno', prima: 4, dopo: 2, colore: '', alias: [] });
  assert.deepEqual(d.richiestePiattaforma, ['2026-12-16T12:00:00.000Z|supercoppaitaliana']);
  assert.equal(r.regole, d);
});

test('competizioni dalla piattaforma: regole senza competizioni salvate → si parte dalle predefinite', async () => {
  const arc = archivioTransazioni({ 'impostazioni/regole': { tariffe: {} } });
  const { FB } = archivioNuovo(SUP, arc.extra);
  DO.avviaPagina('admin', () => {});
  await FB.utente();
  // Supercoppa Italiana è già tra le predefinite: si chiede una competizione che non c'è
  await FB.aggiungiCompetizioniPiattaforma([{ nome: 'COPA DEL REY', creaInDisponibilita: Object.assign({}, RICHIESTA.creaInDisponibilita, { nome: 'Copa del Rey' }) }]);
  const salvate = arc.scritte[0].dati.competizioni;
  assert.equal(salvate.length, DO.regole.PREDEFINITE.competizioni.length + 1);
  assert.equal(salvate[salvate.length - 1].nome, 'Copa del Rey');
});

test('competizioni dalla piattaforma: competizione già qui → registra solo la richiesta; registrata → nessuna scrittura e null', async () => {
  const arc = archivioTransazioni({ 'impostazioni/regole': { competizioni: [{ nome: 'Supercoppa Italiana' }] } });
  const { FB } = archivioNuovo(SUP, arc.extra);
  DO.avviaPagina('admin', () => {});
  await FB.utente();
  const r = await FB.aggiungiCompetizioniPiattaforma([RICHIESTA]);
  assert.deepEqual(r.nomi, []);
  assert.equal(arc.scritte.length, 1);
  assert.deepEqual(arc.scritte[0].dati, { competizioni: [{ nome: 'Supercoppa Italiana' }], richiestePiattaforma: ['2026-12-16T12:00:00.000Z|supercoppaitaliana'] });
  arc.docs['impostazioni/regole'] = arc.scritte[0].dati;
  assert.equal(await FB.aggiungiCompetizioniPiattaforma([RICHIESTA]), null);
  assert.equal(arc.scritte.length, 1);
});

test('avvisaAnnullamento: chiama emailAnnullamento dello script con il gettone del supervisore', async () => {
  const { FB } = archivioNuovo({ email: 'sup@x.it', emailVerified: true, getIdToken: async () => 'g' });
  await FB.utente();
  const prima = DO.inviaEmail, chiamate = [];
  DO.inviaEmail = async (azione, dati) => { chiamate.push([azione, dati]); return { email: 1, nonInviate: [] }; };
  try {
    assert.deepEqual(await FB.avvisaAnnullamento('onsite', 'd1', 'https://x/'), { email: 1, nonInviate: [] });
    assert.deepEqual(chiamate, [['emailAnnullamento', { idToken: 'g', tipo: 'onsite', id: 'd1', urlSito: 'https://x/' }]]);
  } finally { DO.inviaEmail = prima; }
});

// ---------------------------------------------------------------- passo degli operatori sulla piattaforma (v55)
// Archivio con i documenti in memoria: le scritture si applicano, gli ascolti consegnano subito. `avvisi`: le chiamate allo script.
// Ogni archivio ha il suo gettone: la coda di una prova precedente, che parte dopo, non si mescola.
let archivi = 0;
async function archivioPassi(t, docs, o = {}) {
  const avvisi = [], scritte = [], gettone = 'g' + (++archivi);
  const snap = (p) => ({ id: p.split('/').pop(), exists: () => p in docs, data: () => docs[p], metadata: { fromCache: false } });
  const scrivi = (tipo) => (r, dati) => { if (o.negate) throw Object.assign(new Error('no'), { code: o.negate }); scritte.push([tipo, r.path]); if (tipo === 'delete') delete docs[r.path]; else docs[r.path] = Object.assign({}, tipo === 'set' ? {} : docs[r.path], dati); };
  let nuovi = 0;
  const { FB } = archivioNuovo(Object.assign({}, o.utente || SUP, { getIdToken: async () => gettone }), {
    collection: (db, nome) => ({ path: nome }), doc: (x, ...p) => ({ path: p.length ? p.join('/') : x.path + '/nuovo' + (nuovi++) }),
    arrayUnion: (...v) => v, arrayRemove: () => [],
    getDoc: async (r) => snap(r.path),
    getDocs: async (q) => ({ docs: Object.keys(docs).filter((p) => p.startsWith(q.path + '/')).map(snap) }),
    updateDoc: async (r, dati) => scrivi('update')(r, dati), deleteDoc: async (r) => scrivi('delete')(r),
    writeBatch: () => { const f = []; return { set: (r, d) => f.push(['set', r, d]), update: (r, d) => f.push(['update', r, d]), delete: (r) => f.push(['delete', r]), commit: async () => f.forEach(([tipo, r, d]) => scrivi(tipo)(r, d)) }; },
    runTransaction: async (db, lavoro) => lavoro({ get: async (r) => snap(r.path), set: scrivi('set'), update: scrivi('update') }),
    onSnapshot: (r, ...resto) => {
      const cb = resto.find((x) => typeof x === 'function');
      if (['eventi', 'onsite'].includes(r.path)) cb({ docs: Object.keys(docs).filter((p) => p.startsWith(r.path + '/')).map(snap), docChanges: () => [], metadata: { fromCache: false, hasPendingWrites: false } });
      return () => {};
    },
  });
  const prima = DO.inviaEmail;
  DO.inviaEmail = async (azione, dati) => { if (azione !== 'passoOperatori' || dati.idToken !== gettone) return { email: 0 }; avvisi.push([dati.da, dati.progetti]); if (o.risposta) return o.risposta(); return { cambiati: 1, errori: 0 }; };
  t.after(() => { DO.inviaEmail = prima; });
  DO.avviaPagina(o.pagina || 'admin', () => {});
  await FB.utente();
  if (!o.pagina) FB.ascolta(() => {});
  // gli avvisi del supervisore partono 1,5 secondi dopo l'ultima scrittura
  const partiti = async () => { await new Promise((fatto) => setTimeout(fatto, o.pagina ? 20 : 1600)); return avvisi.splice(0).map(([da, ids]) => [da, ids.slice().sort()]); };
  return { FB, scritte, partiti };
}
const partitaP = (progettoId, extra) => Object.assign({ tipo: 'partita', data: '2027-01-20', titolo: 'A – B', orario: '20:45', stato: 'confermato', operatoreId: 'op1', inviata: true, building: 'A' }, progettoId ? { progettoId } : {}, extra);
const deploymentP = (progettoId, extra) => Object.assign({ progettoId, luogo: 'Lecce', sport: 'Football', titolo: 'A – B', giorni: [{ data: '2099-01-20', attivita: 'MD' }], da: '2099-01-20', a: '2099-01-20', posti: { TL: 0, OP: 2 }, destinatari: ['op1', 'op2'], accettatiTL: [], accettatiOP: ['op1'], rifiuti: [], esclusi: [], stato: 'aperta' }, extra);

test('passo degli operatori: le modifiche del supervisore a una partita avvisano, quelle che non contano no', async (t) => {
  const { FB, partiti } = await archivioPassi(t, { 'eventi/e1': partitaP('m1'), 'eventi/e2': partitaP('m2'), 'eventi/e3': partitaP('m3'), 'eventi/e4': partitaP(''), 'eventi/e5': partitaP('') });
  await FB.aggiornaEvento('e1', { note: 'x' }, 'Modificato');
  await FB.aggiornaEvento('e4', { stato: 'confermato' }, 'Confermata');   // non collegata
  assert.deepEqual(await partiti(), []);
  // scritture ravvicinate: una chiamata sola
  await FB.aggiornaEvento('e1', { stato: 'confermato' }, 'Confermata dal supervisore');
  await FB.eliminaEvento('e2');
  await FB.aggiornaEvento('e3', { progettoId: '' }, 'Scollegata');
  await FB.aggiornaEvento('e5', { progettoId: 'm5' }, 'Collegata');
  assert.deepEqual(await partiti(), [['supervisore', ['m1', 'm2', 'm3', 'm5']]]);
});

test('passo degli operatori: invio delle convocazioni, giro dalla piattaforma e building da rimandare', async (t) => {
  const vista = { data: '2027-01-20', titolo: 'A – B', orario: '20:45', inviata: true, stato: 'confermato', convocazione: '', fine: '' };
  const { FB, partiti } = await archivioPassi(t, { 'eventi/e1': partitaP('m1'), 'eventi/e2': partitaP('m2'), 'eventi/e3': partitaP('m3'), 'eventi/e4': partitaP('m4') });
  await FB.inviaConvocazioni([{ id: 'e1', tipo: 'partita' }], [], '');
  assert.equal(await FB.aggiornaDallaPiattaforma('e2', Object.assign({ progettoId: 'm2' }, vista), { orario: '18:00', stato: 'assegnato', inviata: false }, 'KO'), true);
  assert.equal(await FB.aggiornaDallaPiattaforma('e3', Object.assign({ progettoId: 'altro' }, vista), { stato: 'assegnato' }, 'KO'), false);   // non scritta
  assert.equal(await FB.scriviBuilding('e4', 'A', 'B', true, { data: '2027-01-20', titolo: 'A – B' }), true);
  assert.deepEqual(await partiti(), [['supervisore', ['m1', 'm2', 'm4']]]);
  // solo il building scritto, la conferma resta: niente avviso
  assert.equal(await FB.scriviBuilding('e3', 'A', 'B', false, { data: '2027-01-20', titolo: 'A – B' }), true);
  assert.deepEqual(await partiti(), []);
});

test('passo degli operatori: le modifiche ai deployment on-site', async (t) => {
  const nuovo = { progettoId: 'm9', giorniRichiesti: [], titolo: 'A – B', luogo: 'Lecce', sport: 'Football', note: '', giorni: [{ data: '2099-01-20', attivita: 'MD' }], posti: { TL: 0, OP: 1 }, destinatari: ['op1'] };
  const { FB, partiti } = await archivioPassi(t, { 'onsite/d1': deploymentP('m1'), 'onsite/d2': deploymentP('m2'), 'onsite/d3': deploymentP('m3'), 'onsite/d4': deploymentP('m4') });
  await FB.creaOnsite(nuovo, { compenso: 0 });
  await FB.modificaOnsite('d1', { posti: { TL: 0, OP: 1 } }, {});
  await FB.togliOnsite('d2', 'op1');
  await FB.statoOnsite('d3', 'annullata');
  await FB.segnaRivisto('d4', [{ data: '2099-01-20', attivita: 'MD' }]);
  assert.deepEqual(await partiti(), [['supervisore', ['m1', 'm2', 'm3', 'm4', 'm9']]]);
  await FB.modificaOnsite('d1', { note: 'x' }, {});
  assert.deepEqual(await partiti(), []);
});

test('passo degli operatori: una scrittura rifiutata non avvisa', async (t) => {
  const { FB, partiti } = await archivioPassi(t, { 'eventi/e1': partitaP('m1') }, { negate: 'unavailable' });
  await assert.rejects(FB.aggiornaEvento('e1', { stato: 'confermato' }, ''));
  assert.deepEqual(await partiti(), []);
});

const OPERATORE = { uid: 'u1', email: 'x@operatori', emailVerified: true, getIdToken: async () => 'g' };
const docsOperatore = (extra) => Object.assign({ 'utenti/u1': { operatoreId: 'op1' }, 'operatori/op1': { nome: 'Mario', attivo: true, uid: 'u1', onsite: 'OP' }, 'impostazioni/operativo': {} }, extra);

test('passo degli operatori: chi risponde a una convocazione avvisa subito, senza aspettare lo script', async (t) => {
  // lo script non risponde mai: la conferma si chiude lo stesso
  const { FB, partiti, scritte } = await archivioPassi(t, docsOperatore({ 'eventi/e1': partitaP('m1', { stato: 'convocato' }), 'eventi/e2': partitaP('', { stato: 'convocato' }) }), { utente: OPERATORE, pagina: 'operatore', risposta: () => new Promise(() => {}) });
  const mie = await FB.mieConvocazioni();
  assert.deepEqual(mie.map((c) => [c.id, c.progettoId]), [['e1', 'm1'], ['e2', '']]);
  await FB.rispondiConvocazione(mie[0], 'confermato', '');
  assert.ok(scritte.some(([, p]) => p === 'eventi/e1'));
  assert.deepEqual(await partiti(), [['operatore', ['m1']]]);
  await FB.rispondiConvocazione(mie[0], 'rifiutato', 'impegno');
  assert.deepEqual(await partiti(), [['operatore', ['m1']]]);
  await FB.rispondiConvocazione(mie[1], 'confermato', '');   // partita non collegata alla piattaforma
  assert.deepEqual(await partiti(), []);
});

test('passo degli operatori: script in errore o scrittura fallita, dal lato dell\'operatore', async (t) => {
  const rotto = await archivioPassi(t, docsOperatore({ 'eventi/e1': partitaP('m1', { stato: 'convocato' }) }), { utente: OPERATORE, pagina: 'operatore', risposta: async () => { throw new Error('Script fermo.'); } });
  await rotto.FB.rispondiConvocazione({ id: 'e1', tipo: 'partita', data: '2027-01-20', progettoId: 'm1' }, 'confermato', '');
  assert.deepEqual(await rotto.partiti(), [['operatore', ['m1']]]);
  const negata = await archivioPassi(t, docsOperatore({ 'eventi/e1': partitaP('m1') }), { utente: OPERATORE, pagina: 'operatore', negate: 'unavailable' });
  await assert.rejects(negata.FB.rispondiConvocazione({ id: 'e1', tipo: 'partita', data: '2027-01-20', progettoId: 'm1' }, 'confermato', ''));
  assert.deepEqual(await negata.partiti(), []);
});

test('passo degli operatori: chi accetta un on-site avvisa con l\'evento del deployment; chi rifiuta no', async (t) => {
  const { FB, partiti } = await archivioPassi(t, docsOperatore({ 'onsite/d1': deploymentP('m1', { accettatiOP: [] }), 'onsite/d2': deploymentP('m2', { accettatiOP: [] }) }), { utente: OPERATORE, pagina: 'operatore' });
  await FB.rispondiOnsite('d1', true);
  assert.deepEqual(await partiti(), [['operatore', ['m1']]]);
  await FB.rispondiOnsite('d2', false);
  assert.deepEqual(await partiti(), []);
});
