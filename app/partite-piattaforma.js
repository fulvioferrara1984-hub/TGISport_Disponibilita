/* Disponibilità Ops — partite remote dalla piattaforma: funzioni pure per creare, collegare e allineare le partite
 * agli eventi della piattaforma (collezione progetti, legati dal campo `progettoId`). Le scritture stanno altrove.
 * DO.regole, DO.building e DO.aggiungi si leggono al momento della chiamata: in admin.html regole.js viene dopo questo file. */
(function (DO) {
  'use strict';

  const GIORNI = 60;
  const testo = (v) => String(v == null ? '' : v).trim();
  const norm = (s) => DO.building.normalizza(s);
  const gm = (iso) => (iso ? String(iso).slice(8, 10) + '/' + String(iso).slice(5, 7) : '');
  // «round 12 → 13», o «round 13» se prima non c'era nulla
  const cambio = (etichetta, prima, dopo) => etichetta + ' ' + (prima ? prima + ' → ' : '') + dopo;
  const PREFISSO_ANNULLATA = 'Annullata dalla piattaforma';
  const NON_RICHIESTO = 'operatore non richiesto'; // evento con la spunta No operator needed della piattaforma

  const NOTE = {
    creata: (codice) => 'Creata dalla piattaforma' + (codice ? ' (' + codice + ')' : ''),
    collegata: (codice) => 'Collegata alla piattaforma' + (codice ? ' (' + codice + ')' : ''),
    annullata: (motivo) => PREFISSO_ANNULLATA + ': ' + motivo,
    ripristinata: 'Ripristinata dalla piattaforma: evento confermato di nuovo',
    ripristinataRichiesto: 'Ripristinata dalla piattaforma: operatore di nuovo richiesto', // tolta la spunta No operator needed
    scollegata: 'Scollegata dalla piattaforma',
    PREFISSO_ANNULLATA,
  };

  // Ore prima e dopo della piattaforma (spec 2026-12-02-ore-dalla-piattaforma): numero ≥ 0, al massimo 12 come in Disponibilità
  // (oltre, il ritrovo si confonde con il giorno prima); qualsiasi altro valore → null (valgono le ore della competizione)
  const MAX_ORE = 12;
  const oreValide = (v) => (typeof v === 'number' && isFinite(v) && v >= 0 ? Math.min(v, MAX_ORE) : null);
  // nella nota: «2,5» (al massimo due decimali: «1,33»), null = ore di Disponibilità, assente (partita di prima della v47) = nessun valore di prima
  const testoOre = (v) => (v === undefined ? '' : v === null ? 'Disponibilità' : String(Math.round(v * 100) / 100).replace('.', ','));
  // Competizioni della piattaforma le cui partite già inviate prendono le ore della piattaforma anche al passaggio alla v47
  // (scelta di Fulvio, 2026-12-02). Serve solo al primo giro della v47: si può togliere da metà gennaio 2027.
  const RIMANDATE_AL_PASSAGGIO = ['BEACH ELITE', 'WOMEN CLUB WORLD CHAMP', 'MEN CLUB WORLD CHAMP'];

  // Giorni su cui lavora il giro: oggi compreso, GIORNI in tutto.
  const finestra = (oggi) => ({ da: oggi, a: DO.aggiungi(oggi, GIORNI - 1) });

  // Nome della competizione com'è scritto in Disponibilità; '' se sconosciuta (le mansioni non valgono).
  function nomeCompetizione(evento, competizioniPiattaforma, regole) {
    const nome = testo(evento && evento.competizione);
    const voce = (Array.isArray(competizioniPiattaforma) ? competizioniPiattaforma : []).find((c) => c && norm(c.nome) === norm(nome));
    const cerca = norm((voce && testo(voce.nomeDisponibilita)) || nome);
    if (!cerca) return '';
    const tutte = DO.regole.complete(regole).competizioni.filter((c) => !c.mansione);
    // nome esatto; altrimenti un nome precedente (alias): la partita nasce sotto il nome in vigore
    const trovata = tutte.find((c) => norm(c.nome) === cerca) || tutte.find((c) => (c.alias || []).some((x) => norm(x) === cerca));
    return trovata ? trovata.nome : '';
  }

  // Ore della piattaforma per l'evento: le sue, altrimenti quelle della sua competizione nella piattaforma (null se non ne ha).
  // Competizione non trovata (es. rinominata nella piattaforma, con gli eventi che tengono il nome vecchio): ora sconosciuta,
  // undefined, e il giro lascia quella salvata sulla partita invece di rimandare tutte le sue convocazioni.
  function orePiattaforma(evento, competizioniPiattaforma) {
    const nome = norm(testo(evento && evento.competizione));
    const voce = (Array.isArray(competizioniPiattaforma) ? competizioniPiattaforma : []).find((c) => c && norm(c.nome) === nome);
    const scegli = (propria, competizione) => { const v = oreValide(propria); return v !== null ? v : voce ? oreValide(competizione) : undefined; };
    return { prima: scegli(evento && evento.orePrima, voce && voce.orePrima), dopo: scegli(evento && evento.oreDopo, voce && voce.oreDopo) };
  }

  // ---------- competizioni richieste dalla piattaforma (spec 2026-12-16-competizioni-crea-elimina, v49) ----------
  // Richiesta creaInDisponibilita di una competizione della piattaforma: { nome, sport, compenso, prima, dopo, chiesta } o null.
  // Le stesse regole di richiestaGiro della piattaforma (src/logica/competizioniGiro.ts): se cambiano, vanno cambiate in tutti e due.
  const COMPENSI_RICHIESTA = ['diurno', 'notturno', 'maggiorato', 'dimezzato'];
  const oreRichiesta = (v, predefinita) => (typeof v === 'number' && isFinite(v) && v >= 0 && v <= MAX_ORE ? v : predefinita);
  function richiestaDa(v) {
    if (!v || typeof v !== 'object') return null;
    const nome = typeof v.nome === 'string' ? v.nome.trim() : '';
    if (!nome || nome.length > 80 || typeof v.chiesta !== 'string' || !v.chiesta) return null;
    return { nome, sport: testo(v.sport), compenso: COMPENSI_RICHIESTA.includes(v.compenso) ? v.compenso : 'diurno',
      prima: oreRichiesta(v.prima, 4), dopo: oreRichiesta(v.dopo, 2), chiesta: v.chiesta };
  }
  // chiave di una richiesta eseguita nel registro richiestePiattaforma (la legge anche la piattaforma: contratto tra le due app)
  const chiaveRichiesta = (r) => r.chiesta + '|' + norm(r.nome);
  const MAX_REGISTRO = 500;

  // Competizioni da aggiungere alle regole (regoleGrezze: il documento impostazioni/regole com'è salvato) per le richieste della
  // piattaforma non ancora eseguite: { nuove, registro } o null se non c'è nulla da creare. Ogni richiesta si esegue una volta sola
  // (anche se poi un supervisore toglie la competizione); una il cui nome esiste già (nome o nome precedente) non crea nulla e si
  // registra solo insieme a una creazione; due richieste con lo stesso nome nello stesso giro creano una competizione sola.
  function competizioniDaCreare(competizioniPiattaforma, regoleGrezze) {
    const grezze = regoleGrezze || {};
    const r = DO.regole.complete(grezze);
    const registro = Array.isArray(grezze.richiestePiattaforma) ? grezze.richiestePiattaforma.filter((x) => typeof x === 'string') : [];
    const sport = Array.isArray(r.sport) ? r.sport : [];
    const presi = new Set();
    r.competizioni.forEach((c) => [c.nome].concat(c.mansione ? [] : c.alias || []).forEach((n) => presi.add(norm(n))));
    const nuove = [], chiavi = [];
    (Array.isArray(competizioniPiattaforma) ? competizioniPiattaforma : []).forEach((c) => {
      const q = richiestaDa(c && c.creaInDisponibilita);
      if (!q) return;
      const k = chiaveRichiesta(q);
      if (registro.includes(k) || chiavi.includes(k)) return;
      chiavi.push(k);
      // già qui: col nome della richiesta, oppure la competizione della piattaforma è già abbinata (come nomeCompetizione:
      // nome in Disponibilità, se c'è, altrimenti il suo nome), per esempio una richiesta vecchia rimasta dopo aver scritto il nome giusto
      if (presi.has(norm(q.nome)) || presi.has(norm(testo(c.nomeDisponibilita) || testo(c.nome)))) return;
      presi.add(norm(q.nome));
      nuove.push({ nome: q.nome, sport: sport.includes(q.sport) ? q.sport : '', compenso: q.compenso, prima: q.prima, dopo: q.dopo, colore: '', alias: [] });
    });
    // anche senza competizioni nuove: una richiesta trovata già qui si registra, così se un supervisore poi toglie
    // quella competizione il giro non la ricrea (una scrittura sola: al giro dopo la chiave è nel registro)
    return chiavi.length ? { nuove, registro: registro.concat(chiavi).slice(-MAX_REGISTRO) } : null;
  }

  const titoloPiattaforma = (evento) => {
    const a = testo(evento.squadraA), b = testo(evento.squadraB);
    return a || b ? a + ' – ' + b : testo(evento.competizione);
  };

  // Partita nuova (senza operatore, da assegnare) per l'evento; i campi di sistema li aggiunge la scrittura.
  // ore: { prima, dopo } della piattaforma (orePiattaforma); la partita le ha sempre, anche null.
  function partitaDa(evento, nome, regole, ore) {
    const R = DO.regole;
    const c = R.competizione(nome, regole);
    const o = ore || {};
    const base = {
      tipo: 'partita', competizione: nome, sport: c ? c.sport : '', round: testo(evento.round), data: evento.data,
      orario: R.minuti(evento.ko) === null ? '' : R.hhmm(R.minuti(evento.ko)), titolo: titoloPiattaforma(evento),
      progettoId: evento.id, convocazione: '', fine: '', note: '', gettone: '', daSostituire: false,
      primaPiattaforma: oreValide(o.prima), dopoPiattaforma: oreValide(o.dopo),
    };
    return Object.assign(base, { convocazioneCalcolata: R.convocazione(base, regole), fineCalcolata: R.fine(base, regole) });
  }

  // Ricalcolo dell'invio rispetto a ciò che l'operatore ha ricevuto: ritrovo e fine scritti a mano, altrimenti quelli salvati
  // sulla partita (convocazioneCalcolata, fineCalcolata: li legge la sua pagina), altrimenti quelli calcolati adesso.
  // Come R.ricalcoloInvio per una partita inviata: { cambiato, calcolati } (calcolati solo se cambiato).
  function ricalcoloRicevuto(partita, campi, regole) {
    const R = DO.regole, dopo = Object.assign({}, partita, campi);
    const ricevuto = (mano, salvato, calcolo) => (R.minuti(mano) !== null ? mano : R.minuti(salvato) !== null ? salvato : calcolo(partita, regole));
    const calcolati = { convocazioneCalcolata: R.convocazione(dopo, regole), fineCalcolata: R.fine(dopo, regole) };
    const cambiato = dopo.data !== partita.data || (dopo.orario || '') !== (partita.orario || '')
      || calcolati.convocazioneCalcolata !== ricevuto(partita.convocazione, partita.convocazioneCalcolata, R.convocazione)
      || calcolati.fineCalcolata !== ricevuto(partita.fine, partita.fineCalcolata, R.fine);
    return { cambiato, calcolati: cambiato ? calcolati : null };
  }

  // Cosa cambia nella partita collegata rispetto all'evento: null se nulla.
  // opz.ore: ore della piattaforma per l'evento (orePiattaforma); senza, le ore non si guardano.
  // opz.collegamento: collegamento nuovo (dal giro o a mano), che prende sempre le ore.
  function allineamento(partita, evento, regole, oggi, opz) {
    const R = DO.regole;
    const campi = {}, parti = [];
    const km = R.minuti(evento.ko);
    if (km !== null && km !== R.minuti(partita.orario)) {
      const prima = R.minuti(partita.orario);
      campi.orario = R.hhmm(km);
      parti.push(cambio('KO', prima === null ? '' : R.hhmm(prima), campi.orario));
    }
    if (evento.data && evento.data !== partita.data && evento.data >= oggi) {
      campi.data = evento.data;
      parti.push(cambio('data', gm(partita.data), gm(evento.data)));
    }
    if (testo(evento.squadraA) && testo(evento.squadraB) && norm(partita.titolo) !== norm(evento.squadraA) + norm(evento.squadraB)) {
      campi.titolo = titoloPiattaforma(evento);
      parti.push(cambio('squadre', testo(partita.titolo), campi.titolo));
    }
    if (testo(evento.round) && testo(evento.round) !== testo(partita.round)) {
      campi.round = testo(evento.round);
      parti.push(cambio('round', testo(partita.round), campi.round));
    }
    // Ore della piattaforma. Al passaggio alla v47 una partita collegata e già inviata senza i campi (assenti) tiene le ore che ha,
    // tranne le competizioni rimandate al passaggio o se torna comunque da rimandare in questo giro (spec, «Il passaggio»).
    // Un'ora sconosciuta (undefined) lascia quella salvata sulla partita; su una partita senza campi vale null (ore di Disponibilità).
    const lette = opz && opz.ore;
    const nuova = (campo, v) => (v !== undefined ? v : partita[campo] === undefined ? null : partita[campo]);
    const ore = lette && { prima: nuova('primaPiattaforma', lette.prima), dopo: nuova('dopoPiattaforma', lette.dopo) };
    const oreDiverse = !!ore && (partita.primaPiattaforma !== ore.prima || partita.dopoPiattaforma !== ore.dopo);
    const bloccata = oreDiverse && !opz.collegamento && !!partita.inviata && partita.primaPiattaforma === undefined
      && !RIMANDATE_AL_PASSAGGIO.some((n) => norm(n) === norm(evento.competizione));
    const aggiungiOre = () => { campi.primaPiattaforma = ore.prima; campi.dopoPiattaforma = ore.dopo; };
    if (oreDiverse && !bloccata) aggiungiOre();
    if (!parti.length && !('primaPiattaforma' in campi)) return null;
    // come la finestra dell'evento: ritrovo e fine calcolati, convocazione inviata da rimandare se cambia ciò che vede l'operatore
    // (su una partita annullata nulla da rimandare: non torna «da inviare»)
    // collegamento di una partita già inviata senza le ore (creata a mano, o tornata da un backup, che non ha né progettoId né ore):
    // si confronta con ciò che l'operatore ha ricevuto, non con ritrovo e fine ricalcolati con le ore di Disponibilità di adesso
    const ricevuta = !!(opz && opz.collegamento) && !!partita.inviata && partita.primaPiattaforma === undefined;
    let invio = ricevuta ? ricalcoloRicevuto(partita, campi, regole) : R.ricalcoloInvio(partita, campi, regole);
    if (bloccata && invio.cambiato && partita.stato !== 'annullato') { aggiungiOre(); invio = R.ricalcoloInvio(partita, campi, regole); }
    const cambiato = invio.cambiato && partita.stato !== 'annullato';
    if (invio.calcolati) Object.assign(campi, invio.calcolati);
    if (cambiato) Object.assign(campi, { inviata: false, stato: 'assegnato', risposta: '' });
    // le ore nella nota; da assente a null non cambia nulla per l'operatore (ore di Disponibilità prima e dopo): il campo si scrive
    // senza dirlo, tranne quando la convocazione torna da rimandare
    const partiOre = [];
    if ('primaPiattaforma' in campi) [['ore prima', 'primaPiattaforma'], ['ore dopo', 'dopoPiattaforma']].forEach(([etichetta, k]) => {
      if (partita[k] === campi[k] || (partita[k] === undefined && campi[k] === null && !cambiato)) return;
      partiOre.push(cambio(etichetta, testoOre(partita[k]), testoOre(campi[k])));
    });
    const testi = parti.concat(partiOre);
    // solo ore scritte senza nulla da dire: nel collegamento basta la sua nota, altrimenti una frase chiara
    const nota = testi.length ? 'Dalla piattaforma: ' + testi.join(', ') + (cambiato ? ': convocazione da rimandare' : '')
      : opz && opz.collegamento ? '' : 'Dalla piattaforma: nessuna ora, restano quelle di Disponibilità';
    return { campi, rimanda: cambiato, nota };
  }

  // Collegamento a mano o automatico: progettoId più l'eventuale allineamento, con le ore della piattaforma (ore: orePiattaforma).
  function collegamento(partita, evento, regole, oggi, ore) {
    const a = allineamento(partita, evento, regole, oggi, { ore, collegamento: true });
    return {
      campi: Object.assign({ progettoId: evento.id }, a ? a.campi : {}),
      rimanda: !!(a && a.rimanda),
      nota: NOTE.collegata(evento.codice) + (a && a.nota ? '; ' + a.nota : ''),
    };
  }

  const collegata = (p) => !!p && p.tipo === 'partita' && !!p.progettoId;
  const annullata = (p) => p.stato === 'annullato';
  const ultimaVoce = (p) => { const s = Array.isArray(p.storico) ? p.storico : []; return s.length ? testo(s[s.length - 1] && s[s.length - 1].testo) : ''; };
  const annullataDalGiro = (p) => annullata(p) && ultimaVoce(p).startsWith(PREFISSO_ANNULLATA);
  const vigilia = (e) => ['MD-1', 'MD-2'].includes(testo(e.attivita).toUpperCase());
  const squadre = (e) => (testo(e.squadraA) && testo(e.squadraB) ? norm(e.squadraA) + norm(e.squadraB) : '');

  // ID dei progetti da rileggere: partite collegate da oggi in poi (non annullate, o annullate dal giro) il cui evento non è tra `progetti`.
  function daRileggere(partite, progetti, oggi) {
    const noti = new Set((progetti || []).map((e) => e && e.id));
    const ids = [];
    (partite || []).forEach((p) => {
      if (!collegata(p) || !(p.data >= oggi) || noti.has(p.progettoId) || ids.includes(p.progettoId)) return;
      if (!annullata(p) || annullataDalGiro(p)) ids.push(p.progettoId);
    });
    return ids;
  }

  // Ciò che il giro ha visto della partita: la scrittura non procede se nel frattempo è cambiato.
  // (anche ritrovo e fine scritti a mano: un override scritto mentre gira il giro vince; anche le ore della piattaforma, con
  // assente diverso da null: due dashboard che fanno il giro insieme non scrivono due volte la stessa nota)
  const atteso = (p) => ({ progettoId: p.progettoId || '', data: p.data, titolo: p.titolo, orario: p.orario, inviata: !!p.inviata, stato: p.stato,
    convocazione: p.convocazione || '', fine: p.fine || '', primaPiattaforma: p.primaPiattaforma, dopoPiattaforma: p.dopoPiattaforma });

  const puoScrivere = (s) => !!s && s.solaLettura === false && s.sincronizzato === true;

  // competizioni: nomi delle competizioni aggiunte dalla piattaforma in questo giro (v49), in testa all'avviso
  function testoAvviso(n, competizioni) {
    const forme = [['create', 'creata', 'create'], ['collegate', 'collegata', 'collegate'], ['aggiornate', 'aggiornata', 'aggiornate'],
      ['rimandate', 'da rimandare', 'da rimandare'], ['annullate', 'annullata', 'annullate'], ['ripristinate', 'ripristinata', 'ripristinate'],
      ['nonRiuscite', 'non riuscita', 'non riuscite']];
    const parti = [];
    forme.forEach(([k, uno, molti]) => {
      const v = (n && n[k]) || 0;
      if (v > 0) parti.push(v + ' ' + (parti.length ? '' : v === 1 ? 'partita ' : 'partite ') + (v === 1 ? uno : molti));
    });
    const nomi = Array.isArray(competizioni) ? competizioni : [];
    const elenco = nomi.length > 1 ? nomi.slice(0, -1).join(', ') + ' e ' + nomi[nomi.length - 1] : nomi.join('');
    const comp = nomi.length ? (nomi.length === 1 ? 'competizione ' + elenco + ' aggiunta' : 'competizioni ' + elenco + ' aggiunte') : '';
    const testi = [comp, parti.join(', ')].filter(Boolean);
    return testi.length ? 'Dalla piattaforma: ' + testi.join('; ') + '.' : '';
  }

  // Confronta gli eventi della piattaforma con le partite della stagione e dice cosa fare; non scrive nulla.
  function giro({ progetti, letti, partite, competizioniPiattaforma, regole, oggi, ora }) {
    const R = DO.regole;
    const az = { crea: [], collega: [], allinea: [], annulla: [], ripristina: [], dubbi: [], sconosciute: [], daRivedere: [] };
    const eventi = (progetti || []).filter(Boolean);
    const riletti = letti || {};
    const tutte = (partite || []).filter((p) => p && p.tipo === 'partita');
    const { da, a } = finestra(oggi);
    // evento remoto con la spunta No operator needed della piattaforma (spec 2026-11-27-fase5-senza-operatore):
    // non chiede un nostro operatore, quindi non passa e la sua partita si ritira come per un evento «non più remoto»
    const senza = (e) => !!e && e.modalita === 'REMOTE' && e.senzaOperatore === true;
    const confermato = (e) => e.modalita === 'REMOTE' && e.stato === 'CONFIRMED' && !vigilia(e) && !senza(e) && e.data >= da && e.data <= a;
    const remoti = eventi.filter(confermato);
    const noti = eventi.concat(Object.keys(riletti).map((k) => riletti[k]).filter(Boolean));
    const libere = tutte.filter((p) => !p.progettoId && !annullata(p) && p.data >= oggi);

    // A. eventi remoti confermati senza partita collegata
    remoti.filter((e) => !tutte.some((p) => p.progettoId === e.id)).forEach((e) => {
      const k = squadre(e), ore = orePiattaforma(e, competizioniPiattaforma);
      const stesse = k ? libere.filter((p) => p.data === e.data && norm(p.titolo) === k) : [];
      // una partita già iniziata non si tocca mai: l'evento resta fuori da questo giro (niente collegamento, dubbio o doppione)
      if (stesse.some((p) => R.giaIniziato(p, regole, oggi, ora))) return;
      const altri = k ? remoti.some((o) => o.id !== e.id && o.data === e.data && squadre(o) === k) : false;
      if (stesse.length && !altri) {
        stesse.forEach((p) => az.collega.push(Object.assign({ partita: p, evento: e }, collegamento(p, e, regole, oggi, ore))));
        return;
      }
      // senza orario non si può convocare (le disponibilità possono essere parziali): l'evento aspetta fuori finché il KO non arriva
      if (R.minuti(e.ko) === null) return;
      const nome = nomeCompetizione(e, competizioniPiattaforma, regole);
      if (stesse.length) return az.dubbi.push({ evento: e, candidate: stesse });
      if (nome) {
        const candidate = libere.filter((p) => p.data === e.data && norm((R.competizione(p.competizione, regole) || { nome: p.competizione }).nome) === norm(nome)
          && !noti.some((o) => o.id !== e.id && o.data === e.data && squadre(o) && squadre(o) === norm(p.titolo)));
        if (candidate.length) return az.dubbi.push({ evento: e, candidate });
      }
      if (!nome) return az.sconosciute.push({ evento: e });
      const campi = partitaDa(e, nome, regole, ore);
      if (!R.giaIniziato(campi, regole, oggi, ora)) az.crea.push({ evento: e, campi });
    });

    // B. partite collegate, da oggi in poi e non già iniziate
    tutte.filter((p) => p.progettoId && p.data >= oggi && !R.giaIniziato(p, regole, oggi, ora)).forEach((p) => {
      const id = p.progettoId;
      let e = eventi.find((x) => x.id === id);
      if (!e && riletti[id] !== undefined) e = riletti[id]; // null = eliminato
      if (e === undefined) return; // lettura non riuscita: non si tocca
      if (e && e.modalita === 'TBC') return;
      const chiusa = !e || e.stato === 'CANCELLED' || e.modalita === 'ON-SITE' || e.modalita === 'FLYKIT' || senza(e);
      if (chiusa) {
        if (annullata(p)) return;
        // «operatore non richiesto», non «senza operatore»: qui «senza operatore» vuol già dire «da assegnare»
        const motivo = !e ? 'eliminato' : e.stato === 'CANCELLED' ? 'annullato' : senza(e) ? NON_RICHIESTO : 'non più remoto';
        if (p.inviata) az.daRivedere.push({ partita: p, evento: e, motivo: motivo + ' nella piattaforma' });
        else az.annulla.push({ partita: p, nota: NOTE.annullata(motivo === NON_RICHIESTO ? motivo : 'evento ' + motivo) });
        return;
      }
      if (e.modalita !== 'REMOTE') return;
      const opz = { ore: orePiattaforma(e, competizioniPiattaforma) };
      if (!annullata(p)) {
        const al = allineamento(p, e, regole, oggi, opz);
        if (al) az.allinea.push(Object.assign({ partita: p, evento: e }, al));
      } else if (e.stato === 'CONFIRMED' && !vigilia(e) && annullataDalGiro(p)) {
        // insieme allo stato, i campi cambiati mentre era annullata (il giro non allinea le annullate)
        const al = allineamento(p, e, regole, oggi, opz);
        az.ripristina.push({ partita: p, campi: Object.assign({}, al ? al.campi : {}, { stato: p.operatoreId ? 'assegnato' : 'da-assegnare' }),
          nota: (ultimaVoce(p) === NOTE.annullata(NON_RICHIESTO) ? NOTE.ripristinataRichiesto : NOTE.ripristinata) + (al ? '; ' + al.nota : '') });
      }
    });
    return az;
  }

  // Partite in memoria con sopra i campi appena scritti dal giro (scritte: { id: campi }), senza aspettare l'ascolto
  const conScritte = (eventi, scritte) => eventi.map((e) => (scritte && scritte[e.id] ? Object.assign({}, e, scritte[e.id]) : e));

  DO.partitePiattaforma = { GIORNI, finestra, nomeCompetizione, richiestaDa, chiaveRichiesta, competizioniDaCreare, orePiattaforma, titoloPiattaforma, partitaDa, allineamento, collegamento, daRileggere, atteso, puoScrivere, testoAvviso, giro, conScritte, NOTE };
})(window.DO = window.DO || {});
