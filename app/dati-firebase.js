/* Disponibilità Ops — archivio dati su Firebase: Firestore per i dati, Authentication per gli accessi.
 * Chi può leggere e scrivere cosa lo decidono le regole di Firestore, nel file unico della piattaforma TGI Sport
 * (UnionePiattaforme/firebase/firestore.rules). */
(function (DO) {
  'use strict';

  const SDK = 'https://www.gstatic.com/firebasejs/12.3.0/';
  // Ogni codice operatore è un account Firebase: email ricavata dal codice (dominio riservato, non riceve posta)
  // e password uguale al codice. Nella console di Firebase si vedono solo impronte, non i codici.
  const DOMINIO_OPERATORI = 'operatori.tgi-disponibilita.example.com';
  const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // senza 0/O e 1/I
  const GIORNI_CONSERVATI = 120;                          // i giorni più vecchi vengono tolti a ogni invio

  let ruolo = '', alloScadere = null;
  let F = null, app = null, auth = null, db = null, cachePersistente = false;
  let operatoreCorrente = null, secondaria = null;
  let accessoSola = false;   // dashboard di un collega in sola visualizzazione
  // Dashboard aperta dalla piattaforma: l'accesso che conta è il suo (app Firebase predefinita, stesso indirizzo) e `auth` ne tiene
  // una copia, solo in memoria. Altrove `piattaforma` è null e la dashboard ha il suo accesso.
  let piattaforma = null, rifiutato = '', ricaricata = false;
  const ingresso = () => piattaforma || auth;   // dove si entra e si cambia la password
  const COPIA_DI = 'do-copia-di';               // uid di chi ha la copia dei dati su questo computer (la cancella anche /sign-out)
  const NO_ACCESSO = 'Questa email non ha accesso alla dashboard: chiedi a un supervisore.';
  const SCADUTA = 'Sessione scaduta: accedi di nuovo.';

  function configura(r, scaduta) {
    ruolo = r;
    alloScadere = scaduta;
  }

  // ---------- avvio ----------
  async function avvia() {
    if (db) return;
    const [a, au, fs] = await Promise.all(['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'].map((f) => import(SDK + f)));
    F = Object.assign({}, a, au, fs);
    const cfg = DO.CONFIG, resta = [F.indexedDBLocalPersistence, F.browserLocalPersistence, F.browserSessionPersistence];
    const sotto = ruolo === 'admin' && DO.sottoPiattaforma();
    // nome diverso per le due pagine: un supervisore può provare il link di un operatore senza uscire dalla dashboard
    app = F.initializeApp(cfg.FIREBASE, ruolo === 'admin' ? 'supervisori' : 'operatori');
    // come getAuth ma senza i componenti per l'accesso con Google (popup/redirect), che qui non si usa:
    // sui telefoni getAuth li scarica (apis.google.com e una pagina nascosta) prima di dire se si è già dentro
    auth = F.initializeAuth(app, { persistence: sotto ? F.inMemoryPersistence : resta });
    if (sotto) piattaforma = F.initializeAuth(F.initializeApp(cfg.FIREBASE), { persistence: resta });
    [auth, piattaforma].filter(Boolean).forEach((a) => {
      a.languageCode = 'it';   // le email di Firebase (conferma indirizzo, nuova password) in italiano
      if (cfg.EMULATORI) F.connectAuthEmulator(a, 'http://127.0.0.1:9099', { disableWarnings: true });
    });
    await ingresso().authStateReady();
    const uid = (piattaforma && piattaforma.currentUser && piattaforma.currentUser.uid) || null;
    // la dashboard tiene una copia dei dati sul computer (su GitHub Pages solo con "Ricorda"): si apre subito, poi si aggiorna
    cachePersistente = piattaforma ? !!uid : ruolo === 'admin' && DO.ricordato();
    let archivio = apriArchivio(cachePersistente);
    // la copia lasciata da un'altra persona, o da chi è uscito, si cancella prima di leggere qualunque cosa
    if (piattaforma && DO.leggi(COPIA_DI) !== uid) {
      try {
        await F.clearIndexedDbPersistence(archivio);
        DO.scrivi(COPIA_DI, null);
      } catch (e) {
        // non si riesce (un'altra scheda la usa): questa volta si lavora senza copia, alla prossima apertura si riprova
        if (cachePersistente) {
          cachePersistente = false;
          await F.terminate(archivio).catch(() => {});
          archivio = apriArchivio(false);
        }
      }
    }
    if (piattaforma && cachePersistente) DO.scrivi(COPIA_DI, uid, true);
    db = archivio;
    // uscita dalla piattaforma, o un'altra persona, in un'altra scheda: si riparte da capo, senza i dati di prima
    if (piattaforma) F.onAuthStateChanged(piattaforma, (u) => {
      const qui = auth.currentUser;
      if (ricaricata || !qui || (u && u.uid === qui.uid)) return;
      ricaricata = true;
      location.reload();
    });
  }

  function apriArchivio(conCopia) {
    const archivio = conCopia
      ? F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) })
      : F.getFirestore(app);
    if (DO.CONFIG.EMULATORI) F.connectFirestoreEmulator(archivio, '127.0.0.1', 8080);
    return archivio;
  }

  // l'utente della piattaforma, copiato nell'app della dashboard (nessuno → la dashboard resta senza utente)
  async function copiaAccesso() {
    if (piattaforma) await F.updateCurrentUser(auth, piattaforma.currentUser);
  }

  function traduci(e, predefinito) {
    const codice = (e && e.code) || '';
    if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email', 'auth/invalid-login-credentials'].includes(codice)) return new Error(predefinito);
    if (codice === 'auth/too-many-requests') return new Error('Troppi tentativi: riprova tra qualche minuto.');
    if (codice === 'auth/network-request-failed' || codice === 'unavailable') return new Error('Connessione non riuscita: controlla la rete e riprova.');
    if (codice === 'auth/weak-password') return new Error('La password deve avere almeno 8 caratteri.');
    if (codice === 'permission-denied') return new Error('Operazione non consentita.');
    return new Error((e && e.message) || predefinito || 'Errore sconosciuto.');
  }

  // Codice cambiato, operatore disattivato, password supervisori cambiata: si torna all'accesso.
  async function negato(e, messaggio, avvisa = true) {
    if (!e || e.code !== 'permission-denied') throw traduci(e);
    if (piattaforma && messaggio === NO_ACCESSO) {
      // Firebase ha già chiuso la copia dell'accesso: non è un permesso tolto, è un accesso che non si rinnova più
      if (!auth.currentUser) return copiaScaduta();
      // sotto la piattaforma si rientra da soli: chi è appena stato rifiutato no, o si andrebbe avanti all'infinito
      rifiutato = auth.currentUser.uid;
    }
    await F.signOut(auth).catch(() => {});
    operatoreCorrente = null;
    // collega tolto dall'elenco: via anche la copia dei dati sul dispositivo (compensi compresi), come con «Esci»
    if (messaggio === NO_ACCESSO) await cancellaCopiaLocale();
    if (avvisa && alloScadere) alloScadere(messaggio);
    throw new Error(messaggio);
  }

  // L'accesso della piattaforma vale ancora? Se è stato revocato (password cambiata altrove, account disattivato) Firebase lo chiude qui
  const ancoraValido = async () => !!piattaforma.currentUser && piattaforma.currentUser.getIdToken(true).then(() => true, () => false);

  // Se vale ancora si rientra senza dire niente; se no si torna al modulo, senza la copia dei dati
  async function copiaScaduta() {
    const uid = piattaforma.currentUser ? piattaforma.currentUser.uid : '', vale = await ancoraValido();
    if (!vale) {
      rifiutato = uid;
      await cancellaCopiaLocale();
    }
    if (alloScadere) alloScadere(vale ? '' : SCADUTA);
    throw new Error(SCADUTA);
  }

  // ---------- codici operatore ----------
  const normalizza = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const formato = (c) => c.slice(0, 4) + '-' + c.slice(4);

  async function emailDaCodice(c) {
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('tgi-disponibilita:' + c)));
    return 'op-' + Array.from(hash.slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('') + '@' + DOMINIO_OPERATORI;
  }

  function generaCodice() {
    const byte = crypto.getRandomValues(new Uint8Array(8));
    return Array.from(byte, (b) => ALFABETO[b % 32]).join('');
  }

  // Gli account si creano con una seconda istanza di Firebase, per non far uscire il supervisore.
  async function creaAccount() {
    if (!secondaria) {
      const istanza = F.initializeApp(DO.CONFIG.FIREBASE, 'creazione-account');
      secondaria = F.initializeAuth(istanza, { persistence: F.inMemoryPersistence });
      if (DO.CONFIG.EMULATORI) F.connectAuthEmulator(secondaria, 'http://127.0.0.1:9099', { disableWarnings: true });
    }
    for (let i = 0; i < 5; i++) {
      const codice = generaCodice();
      try {
        const cred = await F.createUserWithEmailAndPassword(secondaria, await emailDaCodice(codice), codice);
        await F.signOut(secondaria);
        return { codice, uid: cred.user.uid };
      } catch (e) {
        if (e.code !== 'auth/email-already-in-use') throw traduci(e);
      }
    }
    throw new Error('Non riesco a creare il codice, riprova.');
  }

  const pubblico = (id, o) => ({
    id, nome: o.nome || '', mansione: o.mansione || '', email: o.email || '', telefono: o.telefono || '',
    attivo: o.attivo !== false, ultimoInvio: o.ultimoInvio || '', contratto: o.contratto || '', ruolo: o.ruolo || 'OP',
    onsite: ['TL', 'OP'].includes(o.onsite) ? o.onsite : '',
    contrattoDal: o.contrattoDal || '', contrattiPrecedenti: o.contrattiPrecedenti || [],
  });

  // ---------- sessione ----------
  async function utente() {
    await avvia();
    await copiaAccesso();
    const u = auth.currentUser;
    if (!u) return null;
    if (ruolo === 'admin') {
      const accesso = u.uid === rifiutato ? null : await accessoDashboard(u);
      if (accesso) return accesso;
      const chiusa = !auth.currentUser;   // da Firebase, durante la lettura del ruolo: l'accesso non si rinnova più
      await F.signOut(auth);
      if (!piattaforma) return null;
      // resta dentro la piattaforma, ma senza copia dei dati della dashboard
      await cancellaCopiaLocale();
      if (chiusa && !(await ancoraValido())) return null;
      return u.emailVerified ? { negato: true, email: normalizzaEmail(u.email) } : null;
    }
    if (!u.email || !u.email.endsWith('@' + DOMINIO_OPERATORI)) { await F.signOut(auth); return null; }
    try {
      return { operatore: await caricaOperatore(false) };
    } catch (e) {
      return null;
    }
  }

  // avvisa = false all'avvio e all'accesso: lì l'errore si mostra nella scheda di accesso
  async function caricaOperatore(avvisa = true) {
    const scaduto = 'Il tuo codice non è più valido: chiedine uno nuovo ai supervisori.';
    let mappa;
    try {
      mappa = await F.getDoc(F.doc(db, 'utenti', auth.currentUser.uid));
    } catch (e) {
      return negato(e, scaduto, avvisa);
    }
    if (!mappa.exists()) return negato({ code: 'permission-denied' }, scaduto, avvisa);
    const id = mappa.data().operatoreId;
    try {
      const o = await F.getDoc(F.doc(db, 'operatori', id));
      operatoreCorrente = pubblico(id, o.data());
      return operatoreCorrente;
    } catch (e) {
      return negato(e, 'Il tuo accesso è disattivato: contatta i supervisori.', avvisa);
    }
  }

  async function accediOperatore(testo, ricorda) {
    await avvia();
    const codice = normalizza(testo);
    if (codice.length !== 8) throw new Error('Il codice ha 8 caratteri, es. K7QM-4XPA.');
    const email = await emailDaCodice(codice);
    // link personale riaperto da chi è già dentro con lo stesso codice: l'accesso non si ripete
    if (operatoreCorrente && auth.currentUser && auth.currentUser.email === email) return operatoreCorrente;
    await F.setPersistence(auth, ricorda ? F.browserLocalPersistence : F.browserSessionPersistence);
    try {
      await F.signInWithEmailAndPassword(auth, email, codice);
    } catch (e) {
      throw traduci(e, 'Codice non valido.');
    }
    DO.ricorda(ricorda);
    return caricaOperatore(false);
  }

  // ---------- supervisori: ognuno con il proprio account ----------
  const normalizzaEmail = (e) => String(e || '').trim().toLowerCase();
  // un messaggio che non è un errore (es. "controlla la posta"): la scheda di accesso lo mostra in blu
  const informa = (testo) => Object.assign(new Error(testo), { info: true });

  // l'accesso si decide dopo l'ingresso (ruolo nella piattaforma, colleghi nell'elenco): qui solo il formato
  function controllaEmail(email) {
    const e = normalizzaEmail(email);
    if (!/^[^@\s/]+@[^@\s/]+\.[^@\s/]+$/.test(e)) throw new Error('Scrivi un\'email valida.');
    return e;
  }

  // documento che dice chi può entrare: null se non c'è o se la lettura è negata; senza rete l'errore resta un errore
  async function permesso(raccolta, email) {
    try {
      const d = await F.getDoc(F.doc(db, raccolta, email));
      return d.exists() ? d.data() : null;
    } catch (e) {
      if (e.code !== 'permission-denied') throw traduci(e);
      return null;
    }
  }

  // Supervisore (staff/{email} della piattaforma), collega in sola visualizzazione (visualizzatori/{email}) o nessun accesso
  async function accessoDashboard(u) {
    const email = normalizzaEmail(u.email);
    const chi = { email, verificata: u.emailVerified, adminIniziale: DO.CONFIG.ADMIN_INIZIALE, staff: null, inElenco: false };
    const daCercare = () => u.emailVerified && DO.tipoAccesso(chi) !== 'supervisore';   // si legge solo ciò che serve a decidere
    if (daCercare()) chi.staff = await permesso('staff', email);
    if (daCercare()) chi.inElenco = !!(await permesso('visualizzatori', email));
    const tipo = DO.tipoAccesso(chi);
    accessoSola = tipo === 'sola';
    return tipo === 'supervisore' ? { admin: true, email } : tipo === 'sola' ? { admin: true, sola: true, email } : null;
  }

  // Si entra solo dopo aver confermato l'indirizzo: nessuno può spacciarsi per un supervisore
  // registrandosi con la sua email, perché il link di conferma arriva solo a lui.
  async function accediSupervisore(email, password, ricorda) {
    await avvia();
    email = controllaEmail(email);
    const porta = ingresso();
    // sotto la piattaforma l'accesso resta dove lo tiene lei: in un'altra memoria del browser le due uscite si separerebbero
    if (!piattaforma) await F.setPersistence(porta, ricorda ? F.browserLocalPersistence : F.browserSessionPersistence);
    try {
      await F.signInWithEmailAndPassword(porta, email, password);
    } catch (e) {
      throw traduci(e, 'Email o password errata.');
    }
    if (!porta.currentUser.emailVerified) {
      try { await F.sendEmailVerification(porta.currentUser); } catch (e) { /* già inviata da poco */ }
      await F.signOut(porta);
      throw informa('Prima di entrare conferma il tuo indirizzo: ti abbiamo mandato un\'email con il link (guarda anche nello spam), poi entra di nuovo.');
    }
    await porta.currentUser.getIdToken(true);
    await copiaAccesso();
    rifiutato = '';
    const accesso = await accessoDashboard(auth.currentUser);
    if (!accesso) { await F.signOut(auth); throw new Error(NO_ACCESSO); }   // della piattaforma non si esce
    if (!piattaforma) DO.ricorda(ricorda);
    return accesso;
  }

  async function creaSupervisore(email, password) {
    await avvia();
    email = controllaEmail(email);
    if (String(password).length < 8) throw new Error('La password deve avere almeno 8 caratteri.');
    const porta = ingresso();
    try {
      await F.createUserWithEmailAndPassword(porta, email, password);
    } catch (e) {
      if (e.code === 'auth/email-already-in-use') throw new Error('Hai già un account: entra con la tua password, oppure usa "Password dimenticata?".');
      throw traduci(e);
    }
    try { await F.sendEmailVerification(porta.currentUser); } finally { await F.signOut(porta); }
    throw informa('Account creato. Ti abbiamo mandato un\'email: clicca il link per confermare l\'indirizzo, poi entra con la tua password.');
  }

  async function recuperaPassword(email) {
    await avvia();
    email = controllaEmail(email);
    try { await F.sendPasswordResetEmail(ingresso(), email); } catch (e) { throw traduci(e); }
    throw informa('Se l\'account esiste, ti abbiamo mandato un\'email per scegliere una nuova password.');
  }

  // Risponde con l'indirizzo dove andare: sotto la piattaforma è la sua pagina di uscita, che cancella anche la copia dei suoi dati e riporta qui.
  // L'accesso si chiude già adesso: se la rete cade prima di quella pagina, non resta sul computer
  async function esci() {
    await avvia();
    accessoSola = false;
    await F.signOut(auth).catch(() => {});
    // la copia dei dati sul computer se ne va con l'uscita
    await cancellaCopiaLocale();
    if (!piattaforma) return '';
    await F.signOut(piattaforma).catch(() => {});
    return '/sign-out?from=availability';
  }

  // Copia di Firestore salvata sul dispositivo: si chiude, si cancella e si riparte senza copia
  async function cancellaCopiaLocale() {
    accessoSola = false;
    DO.dimentica();
    if (!cachePersistente) return;
    await F.terminate(db).catch(() => {});
    // se non si riesce, COPIA_DI resta: alla prossima apertura di un'altra persona si riprova
    await F.clearIndexedDbPersistence(db).then(() => { if (piattaforma) DO.scrivi(COPIA_DI, null); }, () => {});
    cachePersistente = false;
    db = apriArchivio(false);
  }

  // Le email partono dallo script Google, che verifica chi le chiede con il gettone di Firebase.
  async function email(azione, dati) {
    const idToken = await auth.currentUser.getIdToken();
    return DO.inviaEmail(azione, Object.assign({ idToken }, dati));
  }

  // ---------- passo degli operatori sulla piattaforma (v55) ----------
  // Dopo una scrittura riuscita che può cambiare l'esito si avvisa lo script con l'id dell'evento della piattaforma (progettoId).
  // Sempre in sottofondo: nessuno aspetta la risposta né ne vede gli errori. Le scritture ravvicinate dei supervisori fanno una chiamata sola.
  const avvisaPassi = (da, attesa, massimo) => DO.passiPiattaforma.coda({ attesa, massimo, invia: async (progetti) => {
    if (DO.CONFIG.EMULATORI) { console.info('passoOperatori (emulatori, nella cartella della piattaforma: node test/passi-operatori-emulatore.ts ' + progetti.join(' ') + ')'); return; }
    try { await email('passoOperatori', { da, progetti }); } catch (e) { console.warn('Passo degli operatori non aggiornato:', e.message); }
  } });
  const passiSupervisore = avvisaPassi('supervisore', 1500, 50), passiOperatore = avvisaPassi('operatore', 0, 1);
  // progettoId di partite e deployment, dagli ascolti della dashboard: dopo un'eliminazione o uno scollegamento vale quello di prima
  const legami = { eventi: new Map(), onsite: new Map() };
  const ricordaLegami = (raccolta, elenco) => { legami[raccolta] = new Map(elenco.filter((x) => x.progettoId).map((x) => [x.id, x.progettoId])); };

  // ---------- operatore ----------
  async function mieDisponibilita() {
    // la scheda dell'operatore è appena stata letta all'accesso o all'apertura della pagina: non si rilegge
    const op = operatoreCorrente || await caricaOperatore();
    const oggi = DO.oggi();
    try {
      const [d, r] = await Promise.all([
        F.getDoc(F.doc(db, 'disponibilita', op.id)),
        F.getDocs(F.query(F.collection(db, 'richieste'), F.where('attiva', '==', true))),
      ]);
      const richieste = r.docs.map((x) => Object.assign({ id: x.id }, x.data()))
        .filter((x) => x.a >= oggi && (x.destinatari || []).includes(op.id))
        .map((x) => ({ id: x.id, da: x.da, a: x.a, messaggio: x.messaggio || '', creata: x.creata }));
      return { operatore: op, giorni: (d.exists() && d.data().giorni) || {}, richieste, oggi, limite: DO.limite() };
    } catch (e) {
      return negato(e, 'Il tuo accesso non è più valido: contatta i supervisori.');
    }
  }

  async function inviaDisponibilita(giorni) {
    const op = operatoreCorrente || await caricaOperatore();
    const min = DO.oggi(), max = DO.limite(), adesso = new Date().toISOString();
    const date = Object.keys(giorni).filter((d) => d >= min && d <= max).sort();
    let modifiche = [];
    try {
      await F.runTransaction(db, async (t) => {
        modifiche = [];
        const rif = F.doc(db, 'disponibilita', op.id);
        const snap = await t.get(rif);
        const tutti = Object.assign({}, snap.exists() ? snap.data().giorni : {});
        date.forEach((d) => {
          const s = giorni[d].s || '', n = String(giorni[d].n || '').trim().slice(0, 200);
          const prima = tutti[d] || {};
          if ((prima.s || '') === s && (prima.n || '') === n) return;
          modifiche.push({ d, da: prima.s || '', a: s, n });
          if (!s && !n) delete tutti[d];
          else tutti[d] = { s, n, t: adesso };
        });
        const soglia = DO.aggiungi(min, -GIORNI_CONSERVATI);
        Object.keys(tutti).forEach((d) => { if (d < soglia) delete tutti[d]; });
        t.set(rif, { giorni: tutti });
        t.update(F.doc(db, 'operatori', op.id), { ultimoInvio: adesso });
        t.set(F.doc(F.collection(db, 'invii')), { quando: adesso, operatoreId: op.id, nome: op.nome, modifiche, letto: false });
      });
    } catch (e) {
      return negato(e, 'Il tuo accesso non è più valido: contatta i supervisori.');
    }
    op.ultimoInvio = adesso;
    // l'email ai supervisori parte in sottofondo: l'operatore non aspetta Google
    email('notificaInvio', { modifiche }).catch((e) => console.warn('Email ai supervisori non inviata:', e.message));
    return { inviatoIl: adesso, modifiche: modifiche.length };
  }

  // ---------- supervisori ----------
  // Ascolto in tempo reale: alla prima lettura arrivano tutti i dati, poi solo ciò che cambia.
  function ascolta(cb) {
    const stato = { operatori: null, disponibilita: null, invii: null, richieste: null, eventi: null, regole: null, operativo: null, onsite: null, compensiOnsite: null, richiesteEvento: null, visualizzatori: null, messaggi: null };
    // un collega in sola visualizzazione non legge Aggiornamenti, richieste per periodo e l'elenco dei colleghi
    if (accessoSola) Object.assign(stato, { invii: [], richieste: [], visualizzatori: [] });
    // eventi e richieste per evento arrivati dal server (non solo dalla copia sul computer): solo allora la dashboard le allinea
    // (anche le regole: ritrovo e fine della copia per gli operatori si calcolano da lì)
    const dalServer = { eventi: false, richiesteEvento: false, regole: false };
    let ultimeRegole = '';
    const pronto = () => { if (Object.values(stato).every((v) => v !== null)) cb(Object.assign({ sincronizzato: dalServer.eventi && dalServer.richiesteEvento && dalServer.regole }, stato)); };
    let fermo = false;
    const errore = (e) => {
      if (fermo) return;
      // tutte le letture negate insieme (accesso tolto, sessione scaduta): si esce una volta sola
      if (e.code === 'permission-denied') { fermo = true; negato(e, accessoSola || piattaforma ? NO_ACCESSO : SCADUTA).catch(() => {}); }
      else DO.avviso('Aggiornamento in tempo reale interrotto: ' + traduci(e).message, 'errore');
    };
    // Eventi e regole sono arrivati dopo: se le regole di Firestore non sono ancora aggiornate
    // il resto della dashboard funziona lo stesso, con un avviso invece di far uscire.
    const erroreNuovo = (chiave, vuoto, messaggio = 'Convocazioni non disponibili: pubblica le nuove regole di Firestore (vedi README).') => (e) => {
      if (fermo) return;
      // per un collega una lettura negata vuol dire accesso tolto: esce
      if (e.code !== 'permission-denied' || accessoSola) { errore(e); return; }
      stato[chiave] = vuoto;
      pronto();
      if (!avvisati.has(messaggio)) { avvisati.add(messaggio); DO.avviso(messaggio, 'errore', 12000); }
    };
    const avvisati = new Set();
    const SENZA_ONSITE = 'On-site non disponibile: pubblica le nuove regole di Firestore (vedi README).';
    const ferma = [
      F.onSnapshot(F.collection(db, 'operatori'), (s) => {
        stato.operatori = s.docs.map((d) => Object.assign(pubblico(d.id, d.data()), { uid: d.data().uid }));
        pronto();
      }, errore),
      F.onSnapshot(F.collection(db, 'disponibilita'), (s) => {
        const m = {};
        s.docs.forEach((d) => { m[d.id] = d.data().giorni || {}; });
        stato.disponibilita = m;
        pronto();
      }, errore),
      ...(accessoSola ? [] : [
        F.onSnapshot(F.query(F.collection(db, 'invii'), F.orderBy('quando', 'desc'), F.limit(60)), (s) => {
          stato.invii = s.docs.map((d) => Object.assign({ id: d.id }, d.data()));
          pronto();
        }, errore),
        F.onSnapshot(F.query(F.collection(db, 'richieste'), F.where('attiva', '==', true)), (s) => {
          stato.richieste = s.docs.map((d) => Object.assign({ id: d.id }, d.data())).sort((a, b) => (a.creata < b.creata ? 1 : -1));
          pronto();
        }, errore),
        F.onSnapshot(F.collection(db, 'visualizzatori'), (s) => {
          stato.visualizzatori = s.docs.map((d) => d.data()).sort((a, b) => String(a.email).localeCompare(String(b.email)));
          pronto();
        }, erroreNuovo('visualizzatori', [], 'Accessi in sola visualizzazione non disponibili: pubblica le nuove regole di Firestore (vedi README).')),
      ]),
      // eventi e turni della stagione in corso (da agosto): calendario e riepilogo senza altre letture
      F.onSnapshot(F.query(F.collection(db, 'eventi'), F.where('data', '>=', DO.regole.stagione(DO.oggi()).da)), { includeMetadataChanges: true }, (s) => {
        if (stato.eventi !== null && DO.soloMetadati(s, dalServer.eventi)) return;
        stato.eventi = s.docs.map((d) => Object.assign({ id: d.id }, d.data()));
        ricordaLegami('eventi', stato.eventi);
        dalServer.eventi = !s.metadata.fromCache;
        pronto();
      }, erroreNuovo('eventi', [])),
      F.onSnapshot(F.doc(db, 'impostazioni', 'regole'), { includeMetadataChanges: true }, (d) => {
        const daServer = !d.metadata.fromCache, testo = JSON.stringify(d.exists() ? d.data() : null);
        if (stato.regole !== null && daServer === dalServer.regole && testo === ultimeRegole) return;
        ultimeRegole = testo;
        dalServer.regole = daServer;
        stato.regole = DO.regole.complete(d.exists() ? d.data() : null);
        pronto();
      }, erroreNuovo('regole', DO.regole.complete(null))),
      F.onSnapshot(F.doc(db, 'impostazioni', 'operativo'), (d) => {
        stato.operativo = operativoDa(d);
        pronto();
      }, erroreNuovo('operativo', Object.assign({}, DO.OPERATIVO_PREDEFINITO))),
      F.onSnapshot(F.query(F.collection(db, 'onsite'), F.where('a', '>=', DO.regole.stagione(DO.oggi()).da)), (s) => {
        stato.onsite = s.docs.map((d) => Object.assign({ id: d.id }, d.data()));
        ricordaLegami('onsite', stato.onsite);
        pronto();
      }, erroreNuovo('onsite', [], SENZA_ONSITE)),
      F.onSnapshot(F.collection(db, 'onsiteRiservato'), (s) => {
        const m = {};
        s.docs.forEach((d) => { m[d.id] = d.data().compenso; });
        stato.compensiOnsite = m;
        pronto();
      }, erroreNuovo('compensiOnsite', {}, SENZA_ONSITE)),
      F.onSnapshot(F.query(F.collection(db, 'richiesteEvento'), F.where('evento.data', '>=', DO.regole.stagione(DO.oggi()).da)), { includeMetadataChanges: true }, (s) => {
        if (stato.richiesteEvento !== null && DO.soloMetadati(s, dalServer.richiesteEvento)) return;
        stato.richiesteEvento = s.docs.map((d) => Object.assign({ id: d.id }, d.data()));
        dalServer.richiesteEvento = !s.metadata.fromCache;
        pronto();
      }, erroreNuovo('richiesteEvento', [], 'Richieste per evento non disponibili: pubblica le nuove regole di Firestore (vedi README).')),
      // messaggi della stagione: li leggono anche i colleghi in sola visualizzazione. Una lettura negata (regole non ancora
      // pubblicate) non fa uscire nessuno: un accesso davvero tolto lo segnalano già le altre letture
      F.onSnapshot(F.query(F.collection(db, 'messaggi'), F.where('quando', '>=', DO.regole.stagione(DO.oggi()).da)), (s) => {
        stato.messaggi = s.docs.map((d) => Object.assign({ id: d.id }, d.data()));
        pronto();
      }, (e) => {
        if (fermo) return;
        if (e.code !== 'permission-denied') { errore(e); return; }
        stato.messaggi = [];
        pronto();
        const messaggio = 'Messaggi non disponibili: pubblica le nuove regole di Firestore (vedi README).';
        if (!accessoSola && !avvisati.has(messaggio)) { avvisati.add(messaggio); DO.avviso(messaggio, 'errore', 12000); }
      }),
    ];
    return () => { fermo = true; ferma.forEach((f) => f()); };
  }

  async function scrivi(lavoro) {
    try { return await lavoro(); } catch (e) { return negato(e, SCADUTA); }
  }

  function segnaLetti(ids) {
    return scrivi(async () => {
      const batch = F.writeBatch(db);
      ids.slice(0, 450).forEach((id) => batch.update(F.doc(db, 'invii', id), { letto: true }));
      await batch.commit();
    });
  }

  async function salvaOperatore(o) {
    const campi = {
      nome: String(o.nome || '').trim().slice(0, 80), mansione: String(o.mansione || '').trim().slice(0, 60),
      email: String(o.email || '').trim().slice(0, 120), telefono: String(o.telefono || '').trim().slice(0, 30), attivo: o.attivo !== false,
      contratto: ['P.IVA', 'Coop'].includes(o.contratto) ? o.contratto : '', ruolo: ['TL', 'SUP'].includes(o.ruolo) ? o.ruolo : 'OP',
      onsite: ['TL', 'OP'].includes(o.onsite) ? o.onsite : '',
      contrattoDal: DO.regole.giornoContratto(o.contrattoDal), contrattiPrecedenti: DO.regole.storiaContrattiPulita(o.contrattiPrecedenti),
    };
    if (!campi.nome) throw new Error('Il nome è obbligatorio.');
    if (o.id) {
      await scrivi(() => F.updateDoc(F.doc(db, 'operatori', o.id), campi));
      return { operatore: Object.assign({ id: o.id }, campi) };
    }
    const { codice, uid } = await creaAccount();
    const rif = F.doc(F.collection(db, 'operatori'));
    await scrivi(async () => {
      const batch = F.writeBatch(db);
      batch.set(rif, Object.assign({}, campi, { uid, ultimoInvio: '', creato: new Date().toISOString() }));
      batch.set(F.doc(db, 'utenti', uid), { operatoreId: rif.id });
      await batch.commit();
    });
    return { operatore: pubblico(rif.id, campi), codice: formato(codice) };
  }

  // Il vecchio codice smette subito di funzionare: le regole guardano l'abbinamento account → operatore.
  async function nuovoCodice(id) {
    const o = await F.getDoc(F.doc(db, 'operatori', id));
    if (!o.exists()) throw new Error('Operatore non trovato.');
    const { codice, uid } = await creaAccount();
    await scrivi(async () => {
      const batch = F.writeBatch(db);
      if (o.data().uid) batch.delete(F.doc(db, 'utenti', o.data().uid));
      batch.set(F.doc(db, 'utenti', uid), { operatoreId: id });
      batch.update(F.doc(db, 'operatori', id), { uid });
      await batch.commit();
    });
    return { codice: formato(codice) };
  }

  // chi compare in un evento o tra gli accettati di un deployment non si elimina: i suoi compensi sparirebbero dal Riepilogo
  async function eliminaOperatore(id) {
    const o = await F.getDoc(F.doc(db, 'operatori', id));
    const [inEventi, inTL, inOP] = await scrivi(() => Promise.all([
      F.getDocs(F.query(F.collection(db, 'eventi'), F.where('operatoreId', '==', id), F.limit(1))),
      F.getDocs(F.query(F.collection(db, 'onsite'), F.where('accettatiTL', 'array-contains', id), F.limit(1))),
      F.getDocs(F.query(F.collection(db, 'onsite'), F.where('accettatiOP', 'array-contains', id), F.limit(1))),
    ]));
    if (!inEventi.empty || !inTL.empty || !inOP.empty) throw new Error(DO.regole.testoNonEliminabile(o.exists() ? o.data().nome : 'Questo operatore'));
    await scrivi(async () => {
      const batch = F.writeBatch(db);
      if (o.exists() && o.data().uid) batch.delete(F.doc(db, 'utenti', o.data().uid));
      batch.delete(F.doc(db, 'operatori', id));
      batch.delete(F.doc(db, 'disponibilita', id));
      await batch.commit();
    });
  }

  // La richiesta è subito visibile agli operatori; le email partono dopo, e "inviate" dice com'è andata.
  async function creaRichiesta(r) {
    if (!r.da || !r.a || r.da > r.a) throw new Error('Periodo non valido.');
    if (r.a < DO.oggi()) throw new Error('Il periodo è già passato.');
    if (!r.destinatari.length) throw new Error('Scegli almeno un operatore.');
    const doc = { creata: new Date().toISOString(), da: r.da, a: r.a, messaggio: String(r.messaggio || '').trim().slice(0, 500), destinatari: r.destinatari, attiva: true };
    const rif = await scrivi(() => F.addDoc(F.collection(db, 'richieste'), doc));
    const conEmail = r.email ? r.contatti.filter((c) => c.email) : [];
    const inviate = conEmail.length
      ? email('emailRichiesta', { destinatari: conEmail, da: r.da, a: r.a, messaggio: doc.messaggio, urlSito: r.urlSito })
      : Promise.resolve({ email: 0 });
    return { id: rif.id, senzaEmail: r.email ? r.contatti.filter((c) => !c.email).map((c) => c.nome) : [], inviate };
  }

  function chiudiRichiesta(id) {
    return scrivi(() => F.updateDoc(F.doc(db, 'richieste', id), { attiva: false }));
  }

  // ---------- eventi e convocazioni (supervisori) ----------
  const voce = (testo) => ({ quando: new Date().toISOString(), testo });

  function pulisciEvento(e) {
    const campi = {
      tipo: DO.tipoEvento(e.tipo),
      competizione: String(e.competizione || '').slice(0, 80), round: String(e.round == null ? '' : e.round).slice(0, 40),
      sport: String(e.sport || '').slice(0, 40), data: e.data, titolo: String(e.titolo || '').trim().slice(0, 120),
      orario: e.orario || '', convocazione: e.convocazione || '', note: String(e.note || '').slice(0, 300),
      // orario di ritrovo già calcolato: gli operatori non leggono le regole (anticipo, tariffe)
      convocazioneCalcolata: e.convocazioneCalcolata || '',
      fine: e.fine || '', fineCalcolata: e.fineCalcolata || '',
      gettone: e.gettone === 'maggiorato' ? 'maggiorato' : '', daSostituire: !!e.daSostituire,
    };
    // assente = convocazione inviata prima del building: il campo si scrive solo se arriva (da un backup)
    if (e.building !== undefined) campi.building = String(e.building).slice(0, 20);
    // ID dell'evento della piattaforma a cui la partita è legata: assente = partita non collegata
    if (e.progettoId) campi.progettoId = String(e.progettoId).slice(0, 40);
    // ore prima e dopo della piattaforma scritte dal giro (numero o null); assenti = partita mai toccata dal giro dalla v47: restano assenti
    const ore = (v) => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : null);
    if (e.primaPiattaforma !== undefined) campi.primaPiattaforma = ore(e.primaPiattaforma);
    if (e.dopoPiattaforma !== undefined) campi.dopoPiattaforma = ore(e.dopoPiattaforma);
    return campi;
  }

  async function creaEventi(lista) {
    await scrivi(async () => {
      for (let i = 0; i < lista.length; i += 400) {
        const batch = F.writeBatch(db);
        lista.slice(i, i + 400).forEach((e) => {
          batch.set(F.doc(F.collection(db, 'eventi')), Object.assign(pulisciEvento(e), {
            operatoreId: e.operatoreId || '', stato: e.operatoreId ? 'assegnato' : 'da-assegnare', inviata: false,
            risposta: '', rispostaIl: '', storico: [voce('Creato')], creato: new Date().toISOString(),
          }));
        });
        await batch.commit();
      }
    });
    passiSupervisore.aggiungi(...lista.map((e) => e.progettoId));
  }

  // campi: modifiche ai dati dell'evento; nota: riga da aggiungere allo storico
  async function aggiornaEvento(id, campi, nota) {
    const dati = Object.assign({}, campi), prima = legami.eventi.get(id);
    if (nota) dati.storico = F.arrayUnion(voce(nota));
    await scrivi(() => F.updateDoc(F.doc(db, 'eventi', id), dati));
    if (DO.passiPiattaforma.conta(campi)) passiSupervisore.aggiungi(prima, campi.progettoId);
  }

  async function eliminaEvento(id) {
    const prima = legami.eventi.get(id);
    await scrivi(() => F.deleteDoc(F.doc(db, 'eventi', id)));
    passiSupervisore.aggiungi(prima);
  }

  // Le convocazioni diventano visibili agli operatori; le email partono in sottofondo.
  async function inviaConvocazioni(eventi, contatti, urlSito) {
    await scrivi(async () => {
      for (let i = 0; i < eventi.length; i += 400) {
        const batch = F.writeBatch(db);
        // il building (dalla piattaforma) vale solo per le partite e solo se l'evento ha la chiave: '' = inviata senza building,
        // chiave assente = building non letti dalla piattaforma, il campo resta assente e arriverà alla prossima apertura
        eventi.slice(i, i + 400).forEach((e) => batch.update(F.doc(db, 'eventi', e.id), Object.assign({
          inviata: true, stato: 'convocato', risposta: '', rispostaIl: '', convocazioneCalcolata: e.convocazioneCalcolata || '', fineCalcolata: e.fineCalcolata || '',
          storico: F.arrayUnion(voce('Convocazione inviata')),
        }, DO.turnoRemoto(e.tipo) || !('building' in e) ? {} : { building: e.building || '' })));
        await batch.commit();
      }
    });
    passiSupervisore.aggiungi(...eventi.map((e) => legami.eventi.get(e.id)));
    const conEmail = contatti.filter((c) => c.email);
    // dentro un oggetto: restituire direttamente la promessa farebbe aspettare l'invio delle email
    return { inviate: conEmail.length ? email('emailConvocazioni', { convocazioni: conEmail, urlSito }) : Promise.resolve({ email: 0 }) };
  }

  const salvaRegole = (r) => scrivi(() => F.setDoc(F.doc(db, 'impostazioni', 'regole'), r));

  // Regole per gli operatori: le leggono anche loro (niente tariffe qui dentro).
  function operativoDa(d) {
    const x = d && d.exists() ? d.data() : {};
    const giorni = Number(x.giorniBlocco);
    return { telefono: String(x.telefono || ''), giorniBlocco: Number.isInteger(giorni) && giorni >= 0 ? giorni : DO.OPERATIVO_PREDEFINITO.giorniBlocco };
  }
  // documento assente: valori predefiniti; lettura non riuscita: errore, e la pagina tiene il valore che conosce già
  async function leggiOperativo() {
    await avvia();
    return operativoDa(await F.getDoc(F.doc(db, 'impostazioni', 'operativo')));
  }
  const salvaOperativo = (o) => scrivi(() => F.setDoc(F.doc(db, 'impostazioni', 'operativo'), { telefono: String(o.telefono || ''), giorniBlocco: o.giorniBlocco }));

  // Importazione dal file Excel: identificativi fissi, così ripeterla aggiorna senza duplicare.
  async function importa(p) {
    await scrivi(async () => {
      const scritture = [];
      p.operatori.forEach((o) => scritture.push(['set', F.doc(db, 'operatori', o.id), {
        nome: o.nome, mansione: o.mansione || '', email: o.email || '', telefono: o.telefono || '', attivo: o.attivo !== false, contratto: o.contratto, ruolo: o.ruolo,
        onsite: ['TL', 'OP'].includes(o.onsite) ? o.onsite : '',
        contrattoDal: DO.regole.giornoContratto(o.contrattoDal), contrattiPrecedenti: DO.regole.storiaContrattiPulita(o.contrattiPrecedenti),
        uid: '', ultimoInvio: '', creato: new Date().toISOString(),
      }]));
      p.eventi.forEach((e) => scritture.push(['set', F.doc(db, 'eventi', e.id), Object.assign(pulisciEvento(e), {
        operatoreId: e.operatoreId, stato: e.stato, inviata: e.inviata, risposta: String(e.risposta || '').slice(0, 200), rispostaIl: '',
        storico: e.storico, creato: new Date().toISOString(), fonte: 'excel',
      })]));
      p.disponibilita.forEach((d) => scritture.push(['set', F.doc(db, 'disponibilita', d.id), { giorni: d.giorni }]));
      // da un backup: disponibilità unite ai giorni presenti; on-site per intero, il compenso nel documento riservato
      (p.disponibilitaBackup || []).forEach((d) => scritture.push(['set', F.doc(db, 'disponibilita', d.id), { giorni: d.giorni }, { merge: true }]));
      (p.onsite || []).forEach(({ id, compenso, ...doc }) => {
        scritture.push(['set', F.doc(db, 'onsite', id), doc]);
        scritture.push(['set', F.doc(db, 'onsiteRiservato', id), { compenso }]);
      });
      if (p.regole) scritture.push(['set', F.doc(db, 'impostazioni', 'regole'), p.regole]);
      for (let i = 0; i < scritture.length; i += 400) {
        const batch = F.writeBatch(db);
        scritture.slice(i, i + 400).forEach(([, rif, dati, opzioni]) => (opzioni ? batch.set(rif, dati, opzioni) : batch.set(rif, dati)));
        await batch.commit();
      }
    });
  }

  // ---------- convocazioni (operatore) ----------
  async function mieConvocazioni() {
    const op = operatoreCorrente || await caricaOperatore();
    try {
      const s = await F.getDocs(F.query(F.collection(db, 'eventi'), F.where('operatoreId', '==', op.id), F.where('inviata', '==', true)));
      // all'operatore arrivano solo i dati operativi: niente note interne né gettoni
      return s.docs.map((d) => {
        const e = d.data();
        return { id: d.id, tipo: e.tipo, competizione: e.competizione, round: e.round, sport: e.sport, data: e.data, titolo: e.titolo,
          orario: e.orario, convocazione: e.convocazione, convocazioneCalcolata: e.convocazioneCalcolata || '',
          fine: e.fine || '', fineCalcolata: e.fineCalcolata || '', stato: e.stato, risposta: e.risposta || '',
          // l'evento della piattaforma, per avvisarla dopo la risposta: un identificativo, non un dato riservato
          progettoId: e.progettoId || '' };
      });
    } catch (e) {
      // un accesso revocato lo segnala già mieDisponibilita: qui, nel dubbio, nessuna convocazione
      if (e.code === 'permission-denied') return [];
      throw traduci(e);
    }
  }

  async function rispondiConvocazione(ev, stato, motivo) {
    const op = operatoreCorrente || await caricaOperatore();
    const adesso = new Date().toISOString();
    // per i turni remoti il nome della mansione (i vecchi turni di supervisione hanno ancora il titolo «Supervisione»)
    const voce = { titolo: DO.mansione(ev.tipo) || ev.titolo, tipo: DO.tipoEvento(ev.tipo), data: ev.data, competizione: DO.turnoRemoto(ev.tipo) ? '' : ev.competizione || '' };
    try {
      const batch = F.writeBatch(db);
      batch.update(F.doc(db, 'eventi', ev.id), { stato, risposta: String(motivo || '').slice(0, 200), rispostaIl: adesso });
      batch.set(F.doc(F.collection(db, 'invii')), {
        quando: adesso, operatoreId: op.id, nome: op.nome, modifiche: [], letto: false, tipo: 'convocazione',
        evento: Object.assign({ id: ev.id }, voce, { stato, motivo: String(motivo || '').slice(0, 200) }),
      });
      await batch.commit();
    } catch (e) {
      // Le regole rifiutano una rinuncia nella finestra di blocco: se l'accesso è ancora valido
      // non si esce, si chiede di telefonare. Solo un accesso davvero revocato riporta al login.
      if (e && e.code === 'permission-denied' && stato === 'rifiutato') {
        let valido = true;
        try { await caricaOperatore(false); } catch (x) { valido = false; }
        if (valido) throw new Error(DO.NON_PIU_RINUNCIABILE);
      }
      return negato(e, 'Il tuo accesso non è più valido: contatta i supervisori.');
    }
    passiOperatore.aggiungi(ev.progettoId);
    if (stato === 'rifiutato') {
      email('notificaRisposta', { evento: voce, stato, motivo })
        .catch((e) => console.warn('Email ai supervisori non inviata:', e.message));
    }
  }

  // ---------- deployment on-site ----------
  // Supervisori: scheda in onsite/{id}, compenso a parte in onsiteRiservato/{id} (gli operatori non lo leggono).
  const contattiEmail = (extra) => {
    const contatti = extra && extra.email ? extra.contatti || [] : [];
    return { senzaEmail: contatti.filter((c) => !c.email).map((c) => c.nome), conEmail: contatti.filter((c) => c.email) };
  };
  const mandaRichiestaOnsite = (scheda, conEmail, urlSito) => (conEmail.length
    ? email('emailOnsite', {
      destinatari: conEmail.map((c) => ({ nome: c.nome, email: c.email, ruolo: c.ruolo || '' })),
      deployment: { titolo: scheda.titolo, luogo: scheda.luogo, sport: scheda.sport, note: scheda.note, giorni: scheda.giorni, da: scheda.da, a: scheda.a, posti: scheda.posti },
      urlSito,
    })
    : Promise.resolve({ email: 0 }));

  async function creaOnsite(d, extra) {
    const scheda = DO.onsite.normalizza(d, DO.oggi());
    const destinatari = Array.from(new Set(d.destinatari || []));
    if (!destinatari.length) throw new Error('Scegli almeno un operatore.');
    const compenso = DO.onsite.compensoValido(extra && extra.compenso);
    const rif = F.doc(F.collection(db, 'onsite'));
    const completa = Object.assign({ creato: new Date().toISOString() }, scheda,
      { destinatari, accettatiTL: [], accettatiOP: [], rifiuti: [], esclusi: [], stato: 'aperta' },
      // deployment creato da un evento della piattaforma TGI Sport: resta legato a quell'evento
      DO.onsite.legame(d));
    await scrivi(async () => {
      const batch = F.writeBatch(db);
      batch.set(rif, completa);
      batch.set(F.doc(db, 'onsiteRiservato', rif.id), { compenso });
      await batch.commit();
    });
    passiSupervisore.aggiungi(completa.progettoId);
    const { senzaEmail, conEmail } = contattiEmail(extra);
    return { id: rif.id, senzaEmail, inviate: mandaRichiestaOnsite(completa, conEmail, extra.urlSito) };
  }

  // ---------- on-site dalla piattaforma TGI Sport (sola lettura di progetti) ----------
  // eventi on-site coperti dai nostri operatori, da oggi in poi; senza permesso (regole non ancora pubblicate) nessun riquadro.
  // Ogni altro errore chiude l'ascolto e arriva a errore (senza errore: elenco vuoto, come senza permesso)
  function ascoltaProgettiOnsite(cb, errore) {
    const q = F.query(F.collection(db, 'progetti'), F.where('staffOnsite.attivo', '==', true), F.where('data', '>=', DO.oggi()));
    return F.onSnapshot(q, (s) => cb(s.docs.map((d) => Object.assign({ id: d.id }, d.data()))), (e) => {
      if (e.code === 'permission-denied') { cb([]); return; }
      console.warn('Eventi della piattaforma non letti:', e.message);
      if (errore) errore(e); else cb([]);
    });
  }

  // eventi dei deployment legati che non sono più nell'elenco: { id: evento | null } (null = eliminato); chi non si è letto manca
  // (la dashboard lo ritenta dopo un minuto: O.cacheLegati)
  async function leggiProgetti(ids) {
    const letti = await Promise.all(ids.map((id) => F.getDoc(F.doc(db, 'progetti', id)).then((d) => [id, d.exists() ? Object.assign({ id }, d.data()) : null], () => null)));
    return Object.fromEntries(letti.filter(Boolean));
  }

  // Eventi della piattaforma nelle date date, per abbinare il building alle partite: lettura una tantum (mai in ascolto),
  // a blocchi da 30 date (il limite di «in»). Senza permesso o con qualsiasi errore: null (lettura non riuscita, diversa da «nessun evento»:
  // chi chiama non deve concluderne che gli eventi non ci sono) e le convocazioni restano come sono. Nessuna data o nessun evento: [].
  async function leggiProgettiDelleDate(date) {
    const giorni = Array.from(new Set(date));
    const blocchi = [];
    for (let i = 0; i < giorni.length; i += 30) blocchi.push(giorni.slice(i, i + 30));
    if (!blocchi.length) return [];
    try {
      const letti = await Promise.all(blocchi.map((b) => F.getDocs(F.query(F.collection(db, 'progetti'), F.where('data', 'in', b)))));
      return letti.flatMap((s) => s.docs.map((d) => Object.assign({ id: d.id }, d.data())));
    } catch (e) {
      if (!e || e.code !== 'permission-denied') console.warn('Eventi della piattaforma non letti:', e && e.message);
      return null;
    }
  }

  // Building di una convocazione già inviata, riletta in una transazione: si scrive solo se è ancora inviata, convocato/confermato
  // e con il building che si credeva (vecchio === undefined: campo assente, inviata prima del building).
  // rimanda: il building è cambiato dopo l'invio, la convocazione torna da inviare e l'operatore dovrà rispondere di nuovo.
  // atteso: { data, titolo } della convocazione che il supervisore ha davanti; se il documento è un'altra partita (spostata o rinominata
  // nel frattempo) non si scrive.
  async function scriviBuilding(id, vecchio, nuovo, rimanda, atteso) {
    const rif = F.doc(db, 'eventi', id);
    let scritto = false, progettoId = '';
    await scrivi(() => F.runTransaction(db, async (t) => {
      scritto = false;
      const d = await t.get(rif);
      if (!d.exists()) return;
      const e = d.data();
      progettoId = e.progettoId;
      const stessoBuilding = vecchio === undefined ? e.building === undefined : e.building === vecchio;
      const stessaPartita = !!atteso && e.data === atteso.data && e.titolo === atteso.titolo;
      if (e.inviata !== true || !['convocato', 'confermato'].includes(e.stato) || !stessoBuilding || !stessaPartita) return;
      t.update(rif, rimanda
        ? { building: nuovo, inviata: false, stato: 'assegnato', risposta: '',
          storico: F.arrayUnion(voce('Building cambiato nella piattaforma: ' + (vecchio || '—') + ' → ' + nuovo + ': convocazione da rimandare')) }
        : { building: nuovo, storico: F.arrayUnion(voce('Building dalla piattaforma: ' + nuovo)) });
      scritto = true;
    }));
    if (scritto && rimanda) passiSupervisore.aggiungi(progettoId);
    return scritto;
  }

  // ---------- partite remote dalla piattaforma (letture una tantum, scritture in transazione) ----------
  // Eventi della piattaforma con data tra da e a (inclusi), tutti i tipi e stati: lettura una tantum, mai in ascolto.
  // Lettura non riuscita o senza permesso: null (diverso da [] = nessun evento: chi chiama non deve concluderne che gli eventi non ci sono).
  async function leggiProgettiFinestra(da, a) {
    try {
      const s = await F.getDocs(F.query(F.collection(db, 'progetti'), F.where('data', '>=', da), F.where('data', '<=', a)));
      return s.docs.map((d) => Object.assign({ id: d.id }, d.data()));
    } catch (e) {
      if (!e || e.code !== 'permission-denied') console.warn('Eventi della piattaforma non letti:', e && e.message);
      return null;
    }
  }

  // Competizioni della piattaforma (configurazione/eventi): documento assente → []; errore → null
  async function leggiCompetizioniPiattaforma() {
    try {
      const d = await F.getDoc(F.doc(db, 'configurazione', 'eventi'));
      if (!d.exists()) return [];
      const lista = (d.data() || {}).competizioni;
      // ore prima e dopo della competizione (spec 2026-12-02-ore-dalla-piattaforma): numero ≥ 0, altrimenti null
      const ore = (v) => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : null);
      // richiesta di creare la competizione anche qui (spec 2026-12-16, v49): validata da partite-piattaforma.js, letto al momento della chiamata
      const P = DO.partitePiattaforma;
      return (Array.isArray(lista) ? lista : []).map((c) => ({ nome: String((c && c.nome) || ''), nomeDisponibilita: String((c && c.nomeDisponibilita) || ''),
        orePrima: ore(c && c.orePrima), oreDopo: ore(c && c.oreDopo), creaInDisponibilita: P && P.richiestaDa ? P.richiestaDa(c && c.creaInDisponibilita) : null }));
    } catch (e) {
      if (!e || e.code !== 'permission-denied') console.warn('Competizioni della piattaforma non lette:', e && e.message);
      return null;
    }
  }

  // Competizioni richieste dalla piattaforma (spec 2026-12-16, v49): in una transazione rilegge le regole, aggiunge le competizioni
  // delle richieste non ancora eseguite (DO.partitePiattaforma.competizioniDaCreare) e le registra in richiestePiattaforma.
  // Una competizione nuova non cambia i compensi: dal e precedenti restano come sono. { nomi, regole } scritte, o null se niente da fare.
  async function aggiungiCompetizioniPiattaforma(competizioniPiattaforma) {
    const rif = F.doc(db, 'impostazioni', 'regole');
    let esito = null;
    await scrivi(() => F.runTransaction(db, async (t) => {
      esito = null;
      const d = await t.get(rif);
      const letto = (d.exists() && d.data()) || {};
      const calcolo = DO.partitePiattaforma.competizioniDaCreare(competizioniPiattaforma, letto);
      if (!calcolo) return;
      // regole mai salvate: le competizioni in uso sono le predefinite, che non vanno perse
      const base = Array.isArray(letto.competizioni) ? letto.competizioni : DO.regole.PREDEFINITE.competizioni;
      const regole = Object.assign({}, letto, { competizioni: base.concat(calcolo.nuove), richiestePiattaforma: calcolo.registro });
      t.set(rif, regole);
      esito = { nomi: calcolo.nuove.map((c) => c.nome), regole };
    }));
    return esito;
  }

  // Crea eventi/p-{progettoId} in una transazione, solo se non esiste (due dashboard aperte insieme non fanno doppioni).
  // campi: dati della partita già pronti (pulisciEvento); nota: prima voce dello storico. true = creata.
  async function creaPartitaPiattaforma(progettoId, campi, nota) {
    const rif = F.doc(db, 'eventi', 'p-' + progettoId);
    let scritto = false;
    await scrivi(() => F.runTransaction(db, async (t) => {
      scritto = false;
      if ((await t.get(rif)).exists()) return;
      t.set(rif, Object.assign(pulisciEvento(Object.assign({}, campi, { progettoId })), {
        operatoreId: '', stato: 'da-assegnare', inviata: false, risposta: '', rispostaIl: '',
        storico: [voce(nota)], creato: new Date().toISOString(),
      }));
      scritto = true;
    }));
    return scritto;
  }

  // Collegamento, allineamento, annullamento, ripristino, scollegamento: in una transazione che rilegge la partita e scrive solo se
  // è ancora come il giro l'ha vista (atteso: DO.partitePiattaforma.atteso, dieci chiavi: progettoId, data, titolo, orario, inviata, stato,
  // ritrovo e fine scritti a mano, ore prima e dopo della piattaforma; una chiave mancante vale ''/false/undefined; se una è cambiata
  // nel frattempo, per esempio il supervisore ha salvato la finestra dell'evento, non si scrive). true = scritta.
  async function aggiornaDallaPiattaforma(id, atteso, campi, nota) {
    const rif = F.doc(db, 'eventi', id);
    let scritto = false, prima = '';
    await scrivi(() => F.runTransaction(db, async (t) => {
      scritto = false;
      const d = await t.get(rif);
      if (!d.exists()) return;
      const e = d.data();
      prima = e.progettoId;
      // anche ritrovo e fine scritti a mano: un override scritto mentre gira il giro vince (assenti contano come '');
      // anche le ore della piattaforma, con assente (undefined) diverso da null
      const uguale = ['progettoId', 'data', 'titolo', 'orario', 'inviata', 'stato', 'convocazione', 'fine', 'primaPiattaforma', 'dopoPiattaforma'].every((k) => {
        const a = atteso || {};
        if (k === 'progettoId' || k === 'convocazione' || k === 'fine') return (e[k] || '') === (a[k] || '');
        if (k === 'inviata') return !!e.inviata === !!a.inviata;
        return e[k] === a[k];
      });
      if (!uguale) return;
      t.update(rif, Object.assign({}, campi, { storico: F.arrayUnion(voce(nota)) }));
      scritto = true;
    }));
    if (scritto && DO.passiPiattaforma.conta(campi)) passiSupervisore.aggiungi(prima, campi.progettoId);
    return scritto;
  }

  // «Segna come rivisto»: i giorni dell'evento di adesso diventano quelli richiesti e l'avviso «giorni cambiati» si chiude
  async function segnaRivisto(id, giorni) {
    await scrivi(() => F.updateDoc(F.doc(db, 'onsite', id), { giorniRichiesti: DO.onsite.soloGiorni(giorni) }));
    passiSupervisore.aggiungi(legami.onsite.get(id));
  }

  async function leggiOnsite(id) {
    const d = await scrivi(() => F.getDoc(F.doc(db, 'onsite', id)));
    if (!d.exists()) throw new Error('Deployment non trovato.');
    return Object.assign({ id }, d.data());
  }

  // In una transazione: posti e destinatari si controllano sui dati di quel momento (un'accettazione
  // appena arrivata o un altro supervisore che aggiunge destinatari non si perdono)
  async function modificaOnsite(id, campi, extra) {
    const compenso = extra && extra.compenso !== undefined ? DO.onsite.compensoValido(extra.compenso) : undefined;
    let d, nuovi;
    const lavoro = async (t) => {
      const doc = await t.get(F.doc(db, 'onsite', id));
      if (!doc.exists()) throw new Error('Deployment non trovato.');
      d = Object.assign({ id }, doc.data());
      if (d.stato === 'annullata') throw new Error('Il deployment è annullato.');
      nuovi = DO.onsite.modifiche(d, campi || {});
      if (Object.keys(nuovi).length) t.update(F.doc(db, 'onsite', id), nuovi);
      if (compenso !== undefined) t.set(F.doc(db, 'onsiteRiservato', id), { compenso });
    };
    try {
      await F.runTransaction(db, lavoro);
    } catch (e) {
      if (!e || !e.code) throw e;   // errori di controllo (posti, annullato…): così come sono
      return negato(e, SCADUTA);
    }
    // degli altri campi il passo non tiene conto (i giorni di un deployment non si modificano)
    if (nuovi.posti) passiSupervisore.aggiungi(d.progettoId);
    const { senzaEmail, conEmail } = contattiEmail(extra);
    return { senzaEmail, inviate: mandaRichiestaOnsite(Object.assign({}, d, nuovi), conEmail, extra && extra.urlSito) };
  }

  async function togliOnsite(id, idOperatore) {
    await scrivi(() => F.updateDoc(F.doc(db, 'onsite', id), {
      accettatiTL: F.arrayRemove(idOperatore), accettatiOP: F.arrayRemove(idOperatore), esclusi: F.arrayUnion(idOperatore),
    }));
    passiSupervisore.aggiungi(legami.onsite.get(id));
  }

  async function statoOnsite(id, stato) {
    if (!['aperta', 'chiusa', 'annullata'].includes(stato)) throw new Error('Stato non valido.');
    const d = await leggiOnsite(id);
    if (d.stato === 'annullata' && stato !== 'annullata') throw new Error('Il deployment è annullato.');
    await scrivi(() => F.updateDoc(F.doc(db, 'onsite', id), { stato }));
    passiSupervisore.aggiungi(d.progettoId);
  }

  // Operatori: solo i deployment mandati a loro (le regole lo pretendono anche nella ricerca)
  async function mieiOnsite() {
    const op = operatoreCorrente || await caricaOperatore();
    try {
      const s = await F.getDocs(F.query(F.collection(db, 'onsite'), F.where('destinatari', 'array-contains', op.id)));
      return s.docs.map((d) => Object.assign({ id: d.id }, d.data()));
    } catch (e) {
      // regole non ancora pubblicate: la pagina funziona senza on-site
      if (e.code === 'permission-denied') return [];
      throw traduci(e);
    }
  }

  async function rispondiOnsite(id, accetto) {
    const op = operatoreCorrente || await caricaOperatore();
    const leggi = async () => {
      const d = await F.getDoc(F.doc(db, 'onsite', id));
      if (!d.exists() || !(d.data().destinatari || []).includes(op.id)) throw new Error('Richiesta non trovata.');
      return Object.assign({ id }, d.data());
    };
    // prima si controlla come faranno le regole, così il messaggio è quello giusto
    const controlla = (d, chi = op) => {
      const stato = DO.onsite.statoPerOperatore(d, chi, DO.oggi());
      if (accetto && !['da-rispondere', 'rifiutato'].includes(stato)) throw new Error(DO.onsite.MESSAGGI[stato]);
      if (!accetto && ['accettato', 'annullato', 'escluso', 'scaduta'].includes(stato)) throw new Error(DO.onsite.MESSAGGI[stato]);
      if (!accetto && (d.rifiuti || []).includes(op.id)) throw new Error('Hai già risposto.');
    };
    let d;
    try { d = await leggi(); } catch (e) { if (e.code) throw traduci(e); throw e; }
    controlla(d);
    const adesso = new Date().toISOString();
    try {
      const batch = F.writeBatch(db);
      batch.update(F.doc(db, 'onsite', id), accetto
        ? { ['accettati' + op.onsite]: F.arrayUnion(op.id), rifiuti: F.arrayRemove(op.id) }
        : { rifiuti: F.arrayUnion(op.id) });
      batch.set(F.doc(F.collection(db, 'invii')), {
        quando: adesso, operatoreId: op.id, nome: op.nome, modifiche: [], letto: false, tipo: 'onsite',
        evento: { id, luogo: d.luogo, da: d.da, a: d.a, stato: accetto ? 'accettato' : 'rifiutato', ruolo: accetto ? op.onsite : '' },
      });
      await batch.commit();
    } catch (e) {
      // posto preso da un altro un attimo prima, abilitazione cambiata…: si spiega senza far uscire,
      // a meno che l'accesso non sia davvero revocato
      if (e && e.code === 'permission-denied') {
        let valido = true;
        try { await caricaOperatore(false); } catch (x) { valido = false; }
        if (valido) {
          controlla(await leggi(), operatoreCorrente || op);
          throw new Error('Risposta non registrata: ricarica la pagina e riprova.');
        }
      }
      return negato(e, 'Il tuo accesso non è più valido: contatta i supervisori.');
    }
    if (accetto) passiOperatore.aggiungi(d.progettoId);
    if (accetto) email('notificaOnsite', { id }).catch((e) => console.warn('Email ai supervisori non inviata:', e.message));
  }

  // ---------- richieste di disponibilità per un evento ----------
  const SENZA_REGOLE_EVENTO = 'Pubblica le nuove regole di Firestore (vedi README).';

  async function chiediPerEvento(evento, copia, destinatari, extra) {
    const dest = Array.from(new Set(destinatari || []));
    if (!dest.length) throw new Error('Scegli almeno un operatore.');
    const motivo = DO.richiesteEvento.chiedibile(evento, DO.oggi());
    if (motivo) throw new Error(motivo);
    const messaggio = String((extra && extra.messaggio) || '').trim().slice(0, 300);
    const rif = F.doc(db, 'richiesteEvento', evento.id);
    try {
      // in una transazione: due supervisori che chiedono insieme per lo stesso evento si sommano, non si sovrascrivono
      await F.runTransaction(db, async (t) => {
        const d = await t.get(rif);
        if (!d.exists()) {
          t.set(rif, { destinatari: dest, messaggio, evento: copia, aggiornata: F.serverTimestamp(), risposte: {}, aperta: true, assegnato: '', creata: new Date().toISOString() });
          return;
        }
        const cambiata = DO.richiesteEvento.copiaDiversa(d.data().evento, copia);
        t.update(rif, Object.assign({ destinatari: F.arrayUnion(...dest), evento: copia, aperta: true, assegnato: '' },
          messaggio ? { messaggio } : {}, cambiata ? { aggiornata: F.serverTimestamp() } : {}));
      });
    } catch (e) {
      // regole non ancora pubblicate (le impostazioni si leggono ancora) oppure sessione davvero scaduta
      if (e && e.code === 'permission-denied' && await F.getDoc(F.doc(db, 'impostazioni', 'regole')).then(() => true, () => false)) throw new Error(SENZA_REGOLE_EVENTO);
      return negato(e, SCADUTA);
    }
    const { senzaEmail, conEmail } = contattiEmail(extra);
    const inviate = conEmail.length
      ? email('emailRichiestaEvento', { destinatari: conEmail.map((c) => ({ nome: c.nome, email: c.email })), evento: copia, messaggio, urlSito: extra.urlSito })
      : Promise.resolve({ email: 0 });
    return { senzaEmail, inviate };
  }

  // Correzione calcolata da DO.richiesteEvento.allineamento, riletta in una transazione: se un'altra dashboard
  // l'ha già scritta non si scrive niente. Chi chiama mostra gli errori solo in console.
  function allineaRichiestaEvento(id, campi) {
    const rif = F.doc(db, 'richiesteEvento', id);
    return F.runTransaction(db, async (t) => {
      const d = await t.get(rif);
      const nuovi = d.exists() && DO.richiesteEvento.campiDaScrivere(d.data(), campi);
      if (nuovi) t.update(rif, Object.assign(nuovi, nuovi.aggiornata ? { aggiornata: F.serverTimestamp() } : {}));
    });
  }

  // Operatori: solo le richieste mandate a loro (le regole lo pretendono anche nella ricerca)
  async function mieRichiesteEvento() {
    const op = operatoreCorrente || await caricaOperatore();
    const oggi = DO.oggi();
    const mie = F.query(F.collection(db, 'richiesteEvento'), F.where('destinatari', 'array-contains', op.id));
    try {
      let s;
      try {
        // con l'indice composto destinatari + evento.data (vedi README) si leggono solo quelle da oggi in poi
        s = await F.getDocs(F.query(mie, F.where('evento.data', '>=', oggi)));
      } catch (e) {
        if (e.code !== 'failed-precondition') throw e;
        s = await F.getDocs(mie);
      }
      return s.docs.map((d) => Object.assign({ id: d.id }, d.data())).filter((r) => ((r.evento || {}).data || '') >= oggi);
    } catch (e) {
      // regole non ancora pubblicate: la pagina funziona senza richieste per evento
      if (e.code === 'permission-denied') return [];
      throw traduci(e);
    }
  }

  async function rispondiRichiestaEvento(id, risposta) {
    if (!['si', 'no'].includes(risposta)) throw new Error('Risposta non valida.');
    const op = operatoreCorrente || await caricaOperatore();
    const leggi = async () => {
      let d;
      try { d = await F.getDoc(F.doc(db, 'richiesteEvento', id)); } catch (e) { if (e.code === 'permission-denied') throw new Error('Richiesta non trovata.'); throw traduci(e); }
      if (!d.exists() || !(d.data().destinatari || []).includes(op.id)) throw new Error('Richiesta non trovata.');
      return d.data();
    };
    // prima si controlla come faranno le regole, così il messaggio è quello giusto
    const controlla = (r) => {
      if (((r.evento || {}).data || '') < DO.oggi()) throw new Error('La partita è già passata.');
      if (!r.aperta) throw new Error('La richiesta è chiusa: il posto è già stato coperto.');
    };
    const r = await leggi();
    controlla(r);
    try {
      const batch = F.writeBatch(db);
      batch.update(F.doc(db, 'richiesteEvento', id), new F.FieldPath('risposte', op.id), { r: risposta, il: F.serverTimestamp() });
      batch.set(F.doc(F.collection(db, 'invii')), {
        quando: new Date().toISOString(), operatoreId: op.id, nome: op.nome, modifiche: [], letto: false, tipo: 'risposta-evento',
        evento: { id, titolo: r.evento.titolo || '', data: r.evento.data, risposta },
      });
      await batch.commit();
    } catch (e) {
      // richiesta chiusa un attimo prima: si spiega senza far uscire, a meno che l'accesso non sia davvero revocato
      if (e && e.code === 'permission-denied') {
        let valido = true;
        try { await caricaOperatore(false); } catch (x) { valido = false; }
        if (valido) {
          controlla(await leggi());
          throw new Error('Risposta non registrata: ricarica la pagina e riprova.');
        }
      }
      return negato(e, 'Il tuo accesso non è più valido: contatta i supervisori.');
    }
    if (risposta === 'si') email('notificaRispostaEvento', { id }).catch((e) => console.warn('Email ai supervisori non inviata:', e.message));
  }

  // ---------- accessi in sola visualizzazione (solo supervisori) ----------
  async function scriviElenco(lavoro) {
    try { return await lavoro(); } catch (e) {
      // regole non ancora pubblicate (le impostazioni si leggono ancora) oppure sessione davvero scaduta
      if (e && e.code === 'permission-denied' && await F.getDoc(F.doc(db, 'impostazioni', 'regole')).then(() => true, () => false)) throw new Error(SENZA_REGOLE_EVENTO);
      return negato(e, SCADUTA);
    }
  }

  async function aggiungiVisualizzatore(email) {
    const r = DO.controllaVisualizzatore(email, []);
    if (r.errore) throw new Error(r.errore);
    const rif = F.doc(db, 'visualizzatori', r.email);
    await scriviElenco(async () => {
      if ((await F.getDoc(rif)).exists()) throw new Error('È già nell\'elenco.');
      await F.setDoc(rif, { email: r.email, aggiunto: new Date().toISOString(), da: normalizzaEmail(auth.currentUser.email) });
    });
    return r.email;
  }

  const togliVisualizzatore = (email) => scriviElenco(() => F.deleteDoc(F.doc(db, 'visualizzatori', normalizzaEmail(email))));

  const leggiImpostazioni = () => email('leggiImpostazioni');
  const inviaBackupOra = () => email('inviaBackupOra');
  const salvaImpostazioni = (x) => email('salvaImpostazioni', x);

  async function cambiaPassword(attuale, nuova) {
    if (String(nuova).length < 8) throw new Error('La nuova password deve avere almeno 8 caratteri.');
    const u = ingresso().currentUser;
    try {
      await F.reauthenticateWithCredential(u, F.EmailAuthProvider.credential(u.email, attuale));
    } catch (e) {
      throw traduci(e, 'La password attuale non è corretta.');
    }
    try {
      await F.updatePassword(u, nuova);
    } catch (e) {
      throw traduci(e);
    }
    await copiaAccesso();   // la password nuova annulla gli accessi di prima, copia compresa
  }

  // ---------- messaggi tra operatori e supervisori ----------
  const CAMBIATA = 'La convocazione è cambiata: ricarica la pagina.';
  const TESTO_NON_VALIDO = 'Scrivi un messaggio (al massimo 500 caratteri).';
  const emailValida = (e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(e || ''));

  async function mieiMessaggi() {
    const op = operatoreCorrente || await caricaOperatore();
    try {
      const s = await F.getDocs(F.query(F.collection(db, 'messaggi'), F.where('operatoreId', '==', op.id)));
      return s.docs.map((d) => Object.assign({ id: d.id }, d.data()));
    } catch (e) {
      // regole non ancora pubblicate: la pagina funziona senza messaggi
      if (e.code === 'permission-denied') return [];
      throw traduci(e);
    }
  }

  // messaggio dell'operatore + voce di Aggiornamenti nella stessa scrittura; x = evento o deployment mostrato nella pagina
  async function scriviMessaggio({ tipo, rif, testo }, x) {
    const M = DO.messaggi, t = M.testoValido(testo);
    if (!t) throw new Error(TESTO_NON_VALIDO);
    const op = operatoreCorrente || await caricaOperatore();
    const adesso = new Date().toISOString(), nuovo = F.doc(F.collection(db, 'messaggi'));
    const m = M.nuovoMessaggio({ tipo, rif, operatoreId: op.id, da: 'operatore', autore: op.nome, testo: t }, adesso);
    try {
      const batch = F.writeBatch(db);
      batch.set(nuovo, m);
      batch.set(F.doc(F.collection(db, 'invii')), M.voceAggiornamenti(m, op, M.soggetto(tipo, x), adesso));
      await batch.commit();
    } catch (e) {
      // le regole rifiutano una convocazione non più sua, rimandata o annullata: se l'accesso è ancora valido non si esce
      if (e && e.code === 'permission-denied') {
        let valido = true;
        try { await caricaOperatore(false); } catch (z) { valido = false; }
        if (valido) throw new Error(CAMBIATA);
      }
      return negato(e, 'Il tuo accesso non è più valido: contatta i supervisori.');
    }
    email('notificaMessaggio', { id: nuovo.id }).catch((e) => console.warn('Email ai supervisori non inviata:', e.message));
    return Object.assign({ id: nuovo.id }, m);
  }

  async function segnaMessaggiLetti(ids) {
    if (!ids.length) return;
    try {
      const batch = F.writeBatch(db);
      ids.slice(0, 450).forEach((id) => batch.update(F.doc(db, 'messaggi', id), { letto: true }));
      await batch.commit();
    } catch (e) {
      throw traduci(e);
    }
  }

  // messaggio di un supervisore; le voci di Aggiornamenti di quella conversazione diventano lette.
  // L'email all'operatore parte in sottofondo (dentro un oggetto, per non aspettarla)
  async function messaggioSupervisore({ tipo, rif, operatoreId, testo, autore }, contatto, urlSito, invii) {
    const M = DO.messaggi, t = M.testoValido(testo);
    if (!t) throw new Error(TESTO_NON_VALIDO);
    const nuovo = F.doc(F.collection(db, 'messaggi'));
    await scrivi(async () => {
      const batch = F.writeBatch(db);
      batch.set(nuovo, M.nuovoMessaggio({ tipo, rif, operatoreId, da: 'supervisore', autore, testo: t }, new Date().toISOString()));
      (invii || []).slice(0, 400).forEach((id) => batch.update(F.doc(db, 'invii', id), { letto: true }));
      await batch.commit();
    });
    const senzaEmail = !emailValida((contatto || {}).email);
    return { id: nuovo.id, senzaEmail,
      inviata: senzaEmail ? Promise.resolve({ inviata: false }) : email('emailMessaggio', { id: nuovo.id, email: contatto.email, nome: contatto.nome, urlSito }) };
  }

  // Dopo un annullamento (v51): lo script rilegge la convocazione o il deployment e avvisa l'operatore, o chi aveva accettato.
  // tipo: 'evento' | 'onsite'. Risponde { email, nonInviate }.
  const avvisaAnnullamento = (tipo, id, urlSito) => email('emailAnnullamento', { tipo, id, urlSito });

  DO.firebase = {
    configura, utente, accediOperatore, accediSupervisore, creaSupervisore, recuperaPassword, esci,
    mieDisponibilita, inviaDisponibilita, mieConvocazioni, rispondiConvocazione,
    ascolta, segnaLetti, salvaOperatore, nuovoCodice, eliminaOperatore, creaRichiesta, chiudiRichiesta,
    creaEventi, aggiornaEvento, eliminaEvento, inviaConvocazioni, salvaRegole, importa, leggiOperativo, salvaOperativo,
    leggiImpostazioni, salvaImpostazioni, cambiaPassword,
    creaOnsite, modificaOnsite, togliOnsite, statoOnsite, mieiOnsite, rispondiOnsite, ascoltaProgettiOnsite, leggiProgetti, leggiProgettiDelleDate, scriviBuilding, segnaRivisto,
    leggiProgettiFinestra, leggiCompetizioniPiattaforma, aggiungiCompetizioniPiattaforma, creaPartitaPiattaforma, aggiornaDallaPiattaforma,
    chiediPerEvento, allineaRichiestaEvento, mieRichiesteEvento, rispondiRichiestaEvento,
    aggiungiVisualizzatore, togliVisualizzatore, inviaBackupOra,
    mieiMessaggi, scriviMessaggio, segnaMessaggiLetti, messaggioSupervisore, avvisaAnnullamento,
  };
})(window.DO = window.DO || {});
