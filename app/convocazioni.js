/* Disponibilità Ops — scheda Convocazioni: partite e turni remoti (Remote TL, Remote Support), assegnazioni, invio agli operatori.
 * Prende il posto del foglio "Convocazioni" del file Excel. */
(function (DO) {
  'use strict';

  const $ = DO.$, A = DO.admin, R = DO.regole;
  // la settimana delle Convocazioni va da martedì a lunedì: una giornata di Serie A (venerdì–lunedì) sta tutta insieme
  let inizio = DO.martedi(DO.oggi());
  let inModifica = null;

  const STATI = {
    'da-assegnare': { nome: 'Da assegnare', cls: 'st-vuoto' },
    assegnato: { nome: 'Da inviare', cls: 'st-P' },
    convocato: { nome: 'In attesa di risposta', cls: 'st-blu' },
    confermato: { nome: 'Confermato', cls: 'st-D' },
    rifiutato: { nome: 'Rifiutato', cls: 'st-A' },
    annullato: { nome: 'Annullato', cls: 'st-annullato' },
  };

  const plurale = (n, uno, molti) => n + ' ' + (n === 1 ? uno : molti);
  const operatore = (id) => A.operatori.find((o) => o.id === id);
  const nomeOp = (id) => (operatore(id) || {}).nome || 'operatore rimosso';
  const turno = (e) => DO.turnoRemoto(e.tipo);
  const titolo = R.titoloTurno;
  // turni remoti prima delle partite, poi in ordine di ritrovo vero (una partita notturna ha il ritrovo la sera prima);
  // senza ritrovo in fondo
  const momento = (e) => { const r = R.convocazione(e, A.regole); return r ? DO.momentoRitrovo(e.data, e.orario, r) : e.data + 'T99'; };
  const ordina = (a, b) => (turno(b) - turno(a)) || momento(a).localeCompare(momento(b)) || titolo(a).localeCompare(titolo(b));
  // altri impegni dello stesso operatore lo stesso giorno (doppio turno) e nei giorni vicini (turni a cavallo della mezzanotte)
  const altriImpegni = (e, idOp) => R.altriImpegni(e, A.eventi, idOp);
  // doppio turno (orari separati) o turni sovrapposti, per l'operatore idOp su questo evento
  const conflitto = (e, idOp) => R.conflitto(e, altriImpegni(e, idOp), A.regole);
  // orari con il giorno del ritrovo se è della sera prima; gli impegni di un altro giorno dicono il loro giorno
  const orariTurno = (x) => R.orariTurno(x, A.regole);
  const elencoTurni = (lista, e) => R.elencoTurni(lista, e, A.regole);
  const Q = DO.richiesteEvento;
  const richiestaDi = (id) => A.richiesteEvento.find((r) => r.id === id) || null;

  // ---------- building (dalla piattaforma) ----------
  // Eventi della piattaforma letti una volta (mai in ascolto): alla prima apertura della scheda per i giorni delle partite
  // già assegnate, e a ogni apertura di «Invia convocazioni» per i soli giorni da inviare. Servono ad abbinare il building alle partite.
  const B = DO.building;
  let progetti = [];
  let letti = false;

  // la lettura sostituisce per giorno: degli eventi già noti nei giorni appena letti non resta nulla (anche quelli spostati o eliminati
  // nella piattaforma), poi si aggiungono quelli letti adesso; i giorni non riletti restano come sono
  function unisciProgetti(date, nuovi) {
    progetti = progetti.filter((p) => !date.includes(p.data)).concat(nuovi);
  }

  // Building della partita: quello salvato se è già stata inviata, altrimenti quello che l'abbinamento trova adesso. Turni remoti: mai.
  const buildingDi = (e) => (turno(e) ? '' : e.inviata ? e.building || '' : B.abbina(e, progetti).building);

  // Convocazioni già inviate il cui building nella piattaforma è cambiato (da rimandare) o mancava (da completare):
  // una scrittura per volta, ciascuna in una transazione; un errore non ferma le altre né la pagina.
  // Si guardano solo i giorni appena letti (date): per gli altri la copia in memoria potrebbe essere vecchia. Senza giorni, niente.
  // Il collega in sola visualizzazione non scrive mai. Non si scrive nemmeno finché le convocazioni vengono dalla copia locale
  // e non dal server (come l'allineamento delle richieste per evento): una copia vecchia darebbe cambi che non ci sono.
  // Le partite già iniziate oggi non si rimettono da inviare (stesso controllo della finestra Invia); si completano comunque.
  async function controllaBuilding(date) {
    if (A.solaLettura || !A.sincronizzato || !date.length) return;
    const oggi = DO.oggi(), ora = new Date().toTimeString().slice(0, 5), eventi = A.eventi.filter((e) => date.includes(e.data));
    const atteso = (e) => ({ data: e.data, titolo: e.titolo });
    for (const x of B.daCompletare(eventi, progetti, oggi)) {
      try { await DO.dati.scriviBuilding(x.evento.id, undefined, x.nuovo, false, atteso(x.evento)); } catch (err) { console.warn('Building non completato:', err && err.message); }
    }
    let rimesse = 0;
    for (const x of B.daRimandare(eventi.filter((e) => !R.giaIniziato(e, A.regole, oggi, ora)), progetti, oggi)) {
      try { if (await DO.dati.scriviBuilding(x.evento.id, x.vecchio, x.nuovo, true, atteso(x.evento))) rimesse++; } catch (err) { console.warn('Building non aggiornato:', err && err.message); }
    }
    if (rimesse) DO.avviso(plurale(rimesse, 'convocazione da rimandare', 'convocazioni da rimandare') + ': building cambiato nella piattaforma.', 'ok', 8000);
  }

  // Lettura della piattaforma (una tantum, mai in ascolto): gli eventi della finestra dei prossimi 60 giorni (per il giro delle partite
  // remote e per il building) e, con leggiProgettiDelleDate, i soli giorni di giorniExtra oltre la finestra (building delle partite
  // più avanti). Una lettura non riuscita (null) non vuol dire che gli eventi non ci sono: niente unione, niente controllo, niente giro.
  // Il giro parte solo se la finestra è stata letta. Dice cosa è riuscito, e per quali giorni extra.
  // Una lettura alla volta: Invia convocazioni o la prima lettura arrivati durante un giro aspettano che finisca e poi fanno il loro
  // (le transazioni rifiutano le scritture già fatte dal giro prima, quindi niente doppioni né avvisi doppi delle stesse partite).
  // Chi ha aspettato riceve anche le scritte del giro prima (Invia convocazioni le sovrappone ad A.eventi).
  let ultimaLettura = 0, pendenti = 0, coda = Promise.resolve(null);
  const giorniFinestra = () => { const f = DO.partitePiattaforma.finestra(DO.oggi()), g = []; for (let d = f.da; d <= f.a; d = DO.aggiungi(d, 1)) g.push(d); return g; };
  const oltreFinestra = (giorni) => { const f = DO.partitePiattaforma.finestra(DO.oggi()); return giorni.filter((d) => d > f.a); };
  function letturaPiattaforma(giorniExtra) {
    const haAspettato = pendenti > 0;
    pendenti++;
    const p = coda.then(async (prima) => {
      try {
        const r = await lettura(giorniExtra);
        if (haAspettato && prima && prima.scritte) r.scritte = Object.assign({}, prima.scritte, r.scritte);
        return r;
      } finally {
        pendenti--;
      }
    });
    coda = p.catch(() => null);
    return p;
  }
  async function lettura(giorniExtra) {
    const fin = DO.partitePiattaforma.finestra(DO.oggi());
    const extra = oltreFinestra(giorniExtra || []);
    const nelleFinestra = await DO.dati.leggiProgettiFinestra(fin.da, fin.a).catch(() => null);
    const oltre = extra.length ? await DO.dati.leggiProgettiDelleDate(extra).catch(() => null) : [];
    const letti = [];
    if (nelleFinestra !== null) { const g = giorniFinestra(); unisciProgetti(g, nelleFinestra); letti.push(...g); }
    if (oltre !== null && extra.length) { unisciProgetti(extra, oltre); letti.push(...extra); }
    await controllaBuilding(letti);
    let scritte = {};
    if (nelleFinestra !== null) {
      try { scritte = (await DO.partiteAdmin.esegui(nelleFinestra)) || {}; } catch (err) { console.warn('Partite dalla piattaforma non controllate:', err && err.message); }
    }
    // senza la finestra il prossimo ritorno su Convocazioni riprova subito, non dopo 15 minuti
    if (nelleFinestra !== null) ultimaLettura = Date.now();
    disegna();
    return { finestra: nelleFinestra !== null, extra: oltre !== null, giorniExtra: extra, scritte };
  }

  // prima lettura: a scheda visibile e con le convocazioni arrivate dal server (una volta sola, non a ogni aggiornamento dei dati;
  // finché vengono dalla copia locale si aspetta il prossimo aggiornamento, senza segnare la lettura come fatta)
  function primaLettura() {
    if (letti || A.vista !== 'convocazioni' || !A.eventi.length || !A.sincronizzato) return;
    letti = true;
    letturaPiattaforma(oltreFinestra(B.giorniDaLeggere(A.eventi, DO.oggi()))).catch((err) => console.warn('Piattaforma non letta:', err && err.message));
  }

  // tornando su Convocazioni dopo 15 minuti la dashboard (aperta tutto il giorno) rilegge la piattaforma
  const RILETTURA = 15 * 60 * 1000;
  function riletturaSeVecchia() {
    if (!letti || pendenti > 0 || !A.sincronizzato || Date.now() - ultimaLettura < RILETTURA) return;
    letturaPiattaforma(oltreFinestra(B.giorniDaLeggere(A.eventi, DO.oggi()))).catch((err) => console.warn('Piattaforma non letta:', err && err.message));
  }

  // ---------- disegno ----------
  function filtroStato(e) {
    const f = $('ev-filtro-stato').value;
    if (f === 'sostituire') return e.daSostituire && e.stato !== 'annullato';
    return e.stato === f;
  }

  function eventiVisibili() {
    const comp = $('ev-filtro-comp').value, f = $('ev-filtro-stato').value, oggi = DO.oggi();
    return A.eventi.filter((e) => (!comp || R.competizioneDi(e) === comp)
      && (f ? filtroStato(e) && (e.data >= oggi || f === 'rifiutato') : e.data >= inizio && e.data <= DO.aggiungi(inizio, 6)));
  }

  function disegna() {
    if (A.vista !== 'convocazioni') return;
    if (!$('ev-mese').dataset.scelto) $('ev-mese').value = inizio.slice(0, 7);
    const f = $('ev-filtro-stato').value;
    $('ev-navigatore').classList.toggle('spento', !!f);
    $('ev-etichetta').textContent = f ? 'Tutte le date' : DO.etichettaSettimana(inizio);
    // la vista principale è la settimana: un filtro per stato è una lista a parte, con il ritorno ben visibile
    $('ev-filtro-attivo').hidden = !f;
    if (f) $('ev-filtro-attivo').innerHTML = 'Stai vedendo: <b>' + DO.esc($('ev-filtro-stato').selectedOptions[0].textContent.replace(' (tutte)', '')) + '</b>, tutte le date'
      + '<button type="button" class="bottone" id="ev-torna">← Torna alla settimana</button>';
    aggiornaCompetizioni();
    const lista = eventiVisibili();
    const attivi = lista.filter((e) => e.stato !== 'annullato');
    $('ev-riepilogo').textContent = attivi.length ? attivi.length + (attivi.length === 1 ? ' evento' : ' eventi') + ' · ' + attivi.filter((e) => !e.operatoreId).length + ' da assegnare' : '';
    disegnaConteggi();

    const giorni = f ? [...new Set(lista.map((e) => e.data))].sort() : DO.settimana(inizio);
    if (!lista.length && f) { $('ev-giorni').innerHTML = '<div class="griglia-vuota">Nessun evento in questo stato.</div>'; return; }
    $('ev-giorni').innerHTML = giorni.map((d) => {
      const evs = lista.filter((e) => e.data === d).sort(ordina);
      const g = DO.giorno(d);
      const testa = '<div class="ev-giorno-testa' + (d === DO.oggi() ? ' oggi' : '') + '"><b>' + g.nome + ' ' + g.num + ' ' + g.mese + '</b>'
        + '<span>' + (evs.length ? plurale(evs.filter((e) => e.stato !== 'annullato').length, 'evento', 'eventi') : 'nessun evento') + '</span>'
        + '<button type="button" class="link solo-modifica" data-nuovo-turno="supervisione" data-giorno="' + d + '">+ Remote TL</button>'
        + '<button type="button" class="link solo-modifica" data-nuovo-turno="support" data-giorno="' + d + '">+ Remote Support</button>'
        + '<button type="button" class="link solo-modifica" data-nuove="' + d + '">+ partite</button></div>';
      return '<div class="ev-giorno' + (d < DO.oggi() ? ' passato' : '') + '">' + testa + (f ? '' : righeOnsite(d)) + evs.map(riga).join('') + '</div>';
    }).join('');
  }

  // giorni dei deployment on-site (non annullati): una riga per giorno, clic → scheda del deployment
  function righeOnsite(d) {
    return A.onsite.filter((x) => x.stato !== 'annullata' && (x.giorni || []).some((g) => g.data === d)).map((x) => {
      const g = x.giorni.find((y) => y.data === d);
      const nomi = ['TL', 'OP'].flatMap((r) => (x['accettati' + r] || []).map((id) => nomeOp(id) + ' (' + r + ')'));
      return '<div class="ev-riga onsite" data-onsite="' + x.id + '" role="button" tabindex="0" style="--comp: ' + DO.onsite.COLORE + '">'
        + '<div class="ev-ora"><b>On-site</b><small>' + DO.esc(g.attivita) + '</small></div>'
        + '<div class="ev-info"><b>' + DO.esc([g.attivita, g.partita, x.luogo, x.sport].filter(Boolean).join(' · ')) + '</b>'
        + (x.titolo ? '<small>' + DO.esc(x.titolo) + '</small>' : '') + '</div>'
        + '<div class="ev-op"><small>' + (nomi.length ? DO.esc(nomi.join(', ')) : 'nessuno ha ancora accettato') + '</small></div>'
        + '<div class="ev-stato"><span class="stato-chip st-onsite">' + DO.onsite.etichettaPosti(x) + '</span>'
        + (x.stato === 'chiusa' ? '<small>richiesta chiusa</small>' : '') + segnoMessaggio('onsite', x.id) + '</div>'
        + '<span class="ev-modifica" aria-hidden="true"></span></div>';
    }).join('');
  }

  // 💬 su eventi e deployment con un messaggio di un operatore non ancora letto (voci di Aggiornamenti)
  const segnoMessaggio = (tipo, id) => (A.segniMessaggi.has(tipo + '/' + id) ? '<span class="segno-msg" title="Messaggio da leggere">💬</span>' : '');

  function riga(e) {
    const st = STATI[e.stato] || STATI['da-assegnare'];
    const conv = DO.esc(DO.ritrovoConGiorno(e.data, e.orario, R.convocazione(e, A.regole))), fine = DO.esc(R.fine(e, A.regole)), notte = R.notturno(e, A.regole), annullato = e.stato === 'annullato';
    const buildingRiga = buildingDi(e);
    const tag = [];
    if (turno(e)) tag.push('<span class="tag tag-sup">' + R.nomeTipo(e.tipo) + '</span>');
    // compenso come nel calcolo dei gettoni: il maggiorato vale su tutto, poi quello della competizione
    const comp = R.compensoCompetizione(R.competizioneDi(e), A.regole);
    if (e.gettone === 'maggiorato' || comp === 'maggiorato') tag.push('<span class="tag tag-magg">Maggiorato</span>');
    else if (comp === 'dimezzato') tag.push('<span class="tag">Dimezzato</span>');
    else if (comp === 'notturno') tag.push('<span class="tag">Notturno</span>');
    if (e.daSostituire && !annullato) tag.push('<span class="tag tag-errore">Da sostituire</span>');
    // nella finestra di blocco gli operatori non possono più cambiare: ciò che manca va sistemato ora
    if ((e.stato === 'da-assegnare' || e.stato === 'convocato') && e.data >= DO.oggi() && DO.bloccato(e.data, DO.oggi(), A.operativo.giorniBlocco)) {
      tag.push('<span class="tag tag-ridosso">⏰ a ridosso</span>');
    }
    return '<div class="ev-riga' + (annullato ? ' annullato' : '') + (turno(e) ? ' sup' : '') + '" data-id="' + e.id + '" style="--comp: ' + R.coloreCompetizione(R.competizioneDi(e), A.regole) + '">'
      + '<div class="ev-ora">' + (turno(e) ? '<b>' + (conv || '—') + '</b><small>' + (fine ? 'fine ' + fine : 'inizio turno') + '</small>'
        : '<b>' + DO.esc(e.orario || '—') + '</b><small' + (DO.ritrovoDelGiornoPrima(e.orario, R.convocazione(e, A.regole)) ? ' class="ritrovo-giorno"' : '') + '>ritrovo ' + (conv || '—') + '</small>' + (buildingRiga ? '<small class="ev-building">' + DO.esc(buildingRiga) + '</small>' : '') + (fine ? '<small>fine ' + fine + '</small>' : ''))
        + (notte ? '<small class="notte">notturno</small>' : '') + '</div>'
      + '<div class="ev-info"><b>' + DO.esc(titolo(e)) + '</b>'
        + (turno(e) ? '' : '<small>' + DO.esc([e.competizione, e.round && (/^\d+$/.test(e.round) ? 'giornata ' + e.round : e.round)].filter(Boolean).join(' · ')) + '</small>')
        + (tag.length ? '<span class="ev-tag">' + tag.join('') + '</span>' : '')
        + (e.note ? '<small class="ev-nota">' + DO.esc(e.note) + '</small>' : '') + '</div>'
      + '<div class="ev-op">' + selettore(e) + avvisiOperatore(e) + '</div>'
      + '<div class="ev-stato"><span class="stato-chip ' + st.cls + '" title="' + DO.esc(e.risposta || '') + '">' + st.nome + '</span>'
        + (e.stato === 'rifiutato' && e.risposta ? '<small class="testo-errore">' + DO.esc(e.risposta) + '</small>' : '') + segnoMessaggio('evento', e.id) + '</div>'
      + '<button type="button" class="icona ev-modifica" data-modifica-evento="' + e.id + '" aria-label="' + (A.solaLettura ? 'Apri evento' : 'Modifica evento') + '">'
        + '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/></svg></button>'
      + '</div>';
  }

  // Menu operatori secondo il ruolo (Remote TL: solo TL; Remote Support: Support e TL); prima chi è disponibile,
  // con i segnali di disponibilità e doppio turno.
  function selettore(e) {
    const ammessi = R.assegnabili(A.operatori, e);
    const peso = { D: 0, P: 1, '': 2, A: 3 };
    // chi ha risposto «sì» alla richiesta per questo evento sale in cima
    const r = richiestaDi(e.id), hannoDettoSi = new Set(r ? Q.riassunto(r).si : []);
    const voci = ammessi.map((o) => {
      const v = A.valore(o.id, e.data), { livello } = conflitto(e, o.id), si = hannoDettoSi.has(o.id);
      const segno = v.onsite || livello === 'sovrapposto' ? '⛔' : livello === 'doppio' ? '⚠' : { D: '✓', P: '½', A: '✕' }[v.s] || '·';
      const extra = v.onsite ? ' — on-site a ' + v.onsite.luogo
        : (v.s === 'P' && v.n ? ' — ' + v.n : v.s === 'A' ? ' — non disponibile' : !v.s ? ' — disponibilità non indicata' : '')
        + (livello === 'sovrapposto' ? ' · sovrapposto' : livello === 'doppio' ? ' · ha già un turno' : '');
      const vecchio = si && Q.primaDellaModifica(r, o.id) ? ' (prima della modifica)' : '';
      const testo = segno + ' ' + o.nome + (si ? ' — ✓ ha detto sì' + vecchio + extra.replace(/^ — /, ' · ') : extra);
      return { o, peso: (si ? -10 : 0) + peso[v.s || ''] + (v.onsite ? 0.9 : livello === 'sovrapposto' ? 0.8 : livello ? 0.5 : 0), testo };
    }).sort((a, b) => a.peso - b.peso || a.o.nome.localeCompare(b.o.nome, 'it'));
    return '<select data-assegna="' + e.id + '"' + (e.stato === 'annullato' || A.solaLettura ? ' disabled' : '') + ' aria-label="Operatore">'
      + '<option value="">' + R.sceltaOperatore(e.tipo) + '</option>'
      + voci.map((x) => '<option value="' + x.o.id + '"' + (x.o.id === e.operatoreId ? ' selected' : '') + '>' + DO.esc(x.testo) + '</option>').join('')
      + '</select>';
  }

  function avvisiOperatore(e) {
    if (!e.operatoreId || e.stato === 'annullato') return '';
    const out = [], v = A.valore(e.operatoreId, e.data), c = conflitto(e, e.operatoreId);
    if (c.livello === 'sovrapposto') out.push('<small class="avviso-op rosso">⛔ Turni sovrapposti con ' + DO.esc(elencoTurni(c.con, e)) + '</small>');
    else if (c.livello === 'doppio') out.push('<small class="avviso-op giallo">⚠ Doppio turno: anche ' + DO.esc(elencoTurni(c.con, e)) + '</small>');
    if (v.onsite) out.push('<small class="avviso-op rosso">⛔ in on-site a ' + DO.esc(v.onsite.luogo) + '</small>');
    else if (v.s === 'A') out.push('<small class="avviso-op rosso">✕ Ha indicato non disponibile' + (v.n ? ': ' + DO.esc(v.n) : '') + '</small>');
    else if (v.s === 'P') out.push('<small class="avviso-op giallo">½ Parziale' + (v.n ? ': ' + DO.esc(v.n) : '') + '</small>');
    const o = operatore(e.operatoreId);
    if (o && !o.contratto) out.push('<small class="avviso-op">Contratto non indicato</small>');
    return out.join('');
  }

  function disegnaConteggi() {
    const oggi = DO.oggi(), futuri = A.eventi.filter((e) => e.data >= oggi && e.stato !== 'annullato');
    const n = {
      'da-assegnare': futuri.filter((e) => e.stato === 'da-assegnare').length,
      assegnato: futuri.filter((e) => e.stato === 'assegnato').length,
      convocato: futuri.filter((e) => e.stato === 'convocato').length,
      rifiutato: A.eventi.filter((e) => e.stato === 'rifiutato').length,
      sostituire: futuri.filter((e) => e.daSostituire).length,
    };
    const etichette = { 'da-assegnare': 'da assegnare', assegnato: 'da inviare', convocato: 'in attesa di risposta', rifiutato: 'rifiutate', sostituire: 'da sostituire' };
    $('ev-conteggi').innerHTML = Object.keys(n).filter((k) => n[k]).map((k) =>
      '<button type="button" class="conteggio-conv conv-' + k + ($('ev-filtro-stato').value === k ? ' attivo' : '') + '" data-filtra="' + k + '"><b>' + n[k] + '</b> ' + etichette[k] + '</button>').join('');
    $('ev-invia').textContent = n.assegnato ? 'Invia convocazioni (' + n.assegnato + ')' : 'Invia convocazioni';
    $('ev-invia').disabled = !n.assegnato;
    // il numero rosso chiede di intervenire: non per il collega in sola visualizzazione
    $('badge-conv').textContent = !A.solaLettura && n.rifiutato + n.sostituire ? String(n.rifiutato + n.sostituire) : '';
  }

  function aggiornaCompetizioni() {
    const nomi = A.regole.competizioni.map((c) => c.nome);
    A.eventi.forEach((e) => { const c = R.competizioneDi(e); if (c && !nomi.includes(c)) nomi.push(c); });
    const sel = $('ev-filtro-comp'), attuale = sel.value;
    const html = '<option value="">Tutte le competizioni</option>' + nomi.map((n) => '<option>' + DO.esc(n) + '</option>').join('');
    if (sel.dataset.html !== html) { sel.innerHTML = html; sel.dataset.html = html; sel.value = attuale; }
  }

  // elenchi dei menu nelle finestre (competizioni e sport dalle regole)
  function riempiElenchi(radice) {
    radice.querySelectorAll('select[data-elenco]').forEach((sel) => {
      // le mansioni (Remote TL, Remote Support) non sono competizioni delle partite
      const voci = sel.dataset.elenco === 'sport' ? A.regole.sport : A.regole.competizioni.filter((c) => !c.mansione).map((c) => c.nome);
      sel.innerHTML = '<option value="">—</option>' + voci.map((v) => '<option>' + DO.esc(v) + '</option>').join('');
    });
  }
  const sportDi = (comp) => (R.competizione(comp, A.regole) || {}).sport || '';

  // ---------- assegnazione ----------
  $('ev-giorni').addEventListener('change', async (ev) => {
    const sel = ev.target.closest('[data-assegna]');
    if (!sel) return;
    const e = A.eventi.find((x) => x.id === sel.dataset.assegna), nuovo = sel.value;
    if (!e) return;
    if (nuovo) {
      const o = operatore(nuovo), v = A.valore(nuovo, e.data), c = conflitto(e, nuovo);
      const avvisi = [], turni = R.avvisoConflitto(o.nome, e, c, A.regole);
      if (turni) avvisi.push(turni);
      if (v.onsite) avvisi.push(o.nome + ' è in on-site a ' + v.onsite.luogo + '.');
      else if (v.s === 'A') avvisi.push(o.nome + ' ha indicato NON DISPONIBILE per questo giorno' + (v.n ? ' (' + v.n + ')' : '') + '.');
      if (avvisi.length && !confirm(avvisi.join('\n\n') + '\n\nAssegnare comunque?')) { sel.value = e.operatoreId || ''; return; }
    }
    const nota = !nuovo ? 'Tolto ' + nomeOp(e.operatoreId)
      : e.operatoreId ? 'Sostituito ' + nomeOp(e.operatoreId) + ' con ' + nomeOp(nuovo) : 'Assegnato a ' + nomeOp(nuovo);
    sel.disabled = true;
    try {
      await DO.dati.aggiornaEvento(e.id, {
        operatoreId: nuovo, stato: nuovo ? 'assegnato' : 'da-assegnare', inviata: false, risposta: '', rispostaIl: '', daSostituire: false,
      }, nota);
    } catch (err) {
      DO.avviso(err.message, 'errore');
      sel.value = e.operatoreId || '';
    } finally {
      sel.disabled = false;
    }
  });

  // ---------- navigazione e filtri ----------
  $('ev-prec').addEventListener('click', () => { inizio = DO.aggiungi(inizio, -7); disegna(); });
  $('ev-succ').addEventListener('click', () => { inizio = DO.aggiungi(inizio, 7); disegna(); });
  $('ev-calendario').addEventListener('click', () => DO.calendario.apri(DO.giornoDiRiferimento(inizio, DO.oggi())));
  $('ev-oggi').addEventListener('click', () => { inizio = DO.martedi(DO.oggi()); $('ev-filtro-stato').value = ''; disegna(); });
  $('ev-filtro-comp').addEventListener('change', disegna);
  $('ev-mese').addEventListener('change', () => { $('ev-mese').dataset.scelto = '1'; });
  $('ev-filtro-attivo').addEventListener('click', (e) => { if (e.target.id === 'ev-torna') { $('ev-filtro-stato').value = ''; disegna(); } });
  const apriOnsite = (e) => { const r = e.target.closest('[data-onsite]'); if (r) DO.onsiteAdmin.apri(r.dataset.onsite); };
  $('ev-giorni').addEventListener('click', apriOnsite);
  $('ev-giorni').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('[data-onsite]')) apriOnsite(e); });
  // all'apertura si parte sempre dalla settimana corrente (il browser altrimenti ricorda l'ultimo filtro)
  $('ev-filtro-stato').value = '';
  $('ev-filtro-comp').value = '';
  $('ev-filtro-stato').addEventListener('change', disegna);
  $('ev-conteggi').addEventListener('click', (e) => {
    const b = e.target.closest('[data-filtra]');
    if (!b) return;
    $('ev-filtro-stato').value = $('ev-filtro-stato').value === b.dataset.filtra ? '' : b.dataset.filtra;
    disegna();
  });
  $('ev-giorni').addEventListener('click', (e) => {
    const m = e.target.closest('[data-modifica-evento]');
    if (m) apriEvento(A.eventi.find((x) => x.id === m.dataset.modificaEvento));
    const s = e.target.closest('[data-nuovo-turno]');
    if (s) apriTurni(s.dataset.nuovoTurno, s.dataset.giorno, s.dataset.giorno);
    const p = e.target.closest('[data-nuove]');
    if (p) apriPartite(p.dataset.nuove);
  });

  // ---------- modifica evento ----------
  function apriEvento(e) {
    if (!e) return;
    inModifica = e;
    const f = $('form-evento');
    riempiElenchi(f);
    // collega in sola visualizzazione: la finestra si apre solo per leggere
    f.querySelectorAll('input, select, textarea').forEach((x) => { x.disabled = A.solaLettura; });
    const sup = turno(e);
    // turni remoti: niente competizione, round, partita, orario e sport (conta la mansione)
    $('evd-titolo').textContent = sup ? DO.nomeTurno(e.tipo) : 'Partita';
    ['evd-titolo-riga', 'evd-orario-riga', 'evd-comp-riga', 'evd-sport-riga'].forEach((id) => { $(id).hidden = sup; });
    aggiungiOpzione($('evd-competizione'), e.competizione);
    aggiungiOpzione($('evd-sport'), e.sport);
    $('evd-competizione').value = e.competizione || '';
    $('evd-round').value = e.round || '';
    $('evd-partita').value = e.titolo || '';
    $('evd-data').value = e.data;
    $('evd-orario').value = e.orario || '';
    // in sola visualizzazione si leggono gli orari veri, non il campo vuoto con «(automatico …)»
    $('evd-convocazione').value = sup || A.solaLettura ? R.convocazione(e, A.regole) : e.convocazione || '';
    $('evd-fine').value = A.solaLettura ? R.fine(e, A.regole) : e.fine || '';
    $('evd-sport').value = e.sport || '';
    $('evd-note').value = e.note || '';
    disegnaBuildingEvento();
    disegnaPiattaformaEvento();
    $('evd-maggiorato').checked = e.gettone === 'maggiorato';
    $('evd-sostituire').checked = !!e.daSostituire;
    $('evd-annulla-evento').textContent = e.stato === 'annullato' ? 'Ripristina evento' : 'Annulla evento';
    // confermata a voce o su WhatsApp: il supervisore la segna (resta nello storico)
    $('evd-conferma-sup').hidden = !confermabile(e) || A.solaLettura;
    $('evd-errore').hidden = true;
    ritrovoAuto();
    $('evd-storico').innerHTML = (e.storico || []).length ? '<b>Storico</b>' + e.storico.slice().reverse().map((s) =>
      '<span>' + DO.quando(s.quando) + ' · ' + DO.esc(s.testo) + '</span>').join('') : '';
    disegnaRichiestaEvento();
    disegnaMessaggiEvento();
    $('dlg-evento').showModal();
  }

  // «Building T1 (dalla piattaforma)», in sola lettura; senza building (o nei turni remoti) la riga non compare
  function disegnaBuildingEvento() {
    const e = eventoAttuale(), b = e ? buildingDi(e) : '';
    $('evd-building').textContent = b ? 'Building ' + b + ' (dalla piattaforma)' : '';
    $('evd-building').hidden = !b;
  }

  // «Dalla piattaforma · 2627-SA-042» per le partite collegate (il codice solo se l'evento è tra quelli letti); sennò la riga non compare
  function disegnaPiattaformaEvento() {
    const e = eventoAttuale(), c = e && e.tipo === 'partita' && e.progettoId;
    const p = c ? progetti.find((x) => x.id === e.progettoId) : null;
    $('evd-piattaforma').textContent = c ? 'Dalla piattaforma' + (p && p.codice ? ' · ' + p.codice : '') : '';
    $('evd-piattaforma').hidden = !c;
  }

  // ---------- messaggi con l'operatore dell'evento ----------
  function disegnaMessaggiEvento() {
    const e = eventoAttuale(), box = $('evd-messaggi'), M = DO.messaggi;
    const gruppi = e ? M.perEvento(A.messaggi, 'evento', e.id, e.operatoreId) : [];
    const attuale = e && e.operatoreId ? (gruppi.find((g) => g.operatoreId === e.operatoreId) || { messaggi: [] }) : null;
    const chiuso = e ? M.chiusoPerSupervisore(e) : '';
    box.innerHTML = (attuale ? '<b>Messaggi con ' + DO.esc(nomeOp(e.operatoreId)) + '</b>' + M.htmlConversazione(attuale.messaggi, 'supervisore')
      + (A.solaLettura ? '' : chiuso ? '<p class="nota">' + DO.esc(chiuso) + '</p>'
        : '<button type="button" class="bottone" data-msg-scrivi>' + (attuale.messaggi.length ? 'Rispondi' : 'Scrivi all\'operatore') + '</button>') : '')
      + gruppi.filter((g) => !e || g.operatoreId !== e.operatoreId).map((g) => '<details class="msg-precedenti"><summary>Conversazioni precedenti: '
        + DO.esc(nomeOp(g.operatoreId)) + ' (' + g.messaggi.length + ')</summary>' + M.htmlConversazione(g.messaggi, 'supervisore') + '</details>').join('');
    box.hidden = !box.innerHTML;
  }
  $('evd-messaggi').addEventListener('click', (ev) => {
    const e = eventoAttuale();
    if (e && ev.target.closest('[data-msg-scrivi]')) A.apriMessaggi('evento', e.id, e.operatoreId);
  });

  // ---------- richiesta di disponibilità per questo evento ----------
  // Si può segnare confermata una convocazione in attesa di risposta, o una da inviare già iniziata o passata
  // (operatore cambiato o orari corretti a cose fatte, accordi presi fuori dalla piattaforma)
  const confermabile = (e) => !!e && !!e.operatoreId && (e.stato === 'convocato'
    || (e.stato === 'assegnato' && R.giaIniziato(e, A.regole, DO.oggi(), new Date().toTimeString().slice(0, 5))));
  DO.confermabile = confermabile;
  const eventoAttuale = () => (inModifica && A.eventi.find((x) => x.id === inModifica.id)) || inModifica;

  // «Sì: Marco Rossi (prima della modifica) · No: Luca Bianchi · In attesa: 2», e il tasto solo se l'evento è scoperto
  function disegnaRichiestaEvento() {
    const e = eventoAttuale(), r = richiestaDi(e.id), puoChiedere = !Q.chiedibile(e, DO.oggi());
    $('evd-richiesta').hidden = !r && !puoChiedere;
    $('evd-chiedi').hidden = !puoChiedere;
    if (!r) { $('evd-risposte').innerHTML = ''; return; }
    const { si, no, attesa } = Q.riassunto(r);
    const parti = [];
    if (si.length) parti.push('<b>Sì:</b> ' + si.map((id) => DO.esc(nomeOp(id)) + (Q.primaDellaModifica(r, id) ? ' <small>(prima della modifica)</small>' : '')).join(', '));
    if (no.length) parti.push('<b>No:</b> ' + no.map((id) => DO.esc(nomeOp(id))).join(', '));
    if (attesa) parti.push('In attesa: ' + attesa);
    $('evd-risposte').innerHTML = 'Disponibilità chiesta · ' + parti.join(' · ');
  }

  $('evd-chiedi').addEventListener('click', () => apriChiedi(eventoAttuale()));

  let daChiedere = null;
  function apriChiedi(e) {
    daChiedere = e;
    const g = DO.giorno(e.data), sup = turno(e);
    $('chi-evento').textContent = titolo(e) + ' · ' + g.nome + ' ' + g.num + ' ' + g.mese + ' · ' + (sup ? 'turno ' : 'ritrovo ') + orariTurno(e);
    $('chi-messaggio').value = '';
    $('chi-email').checked = true;
    $('chi-errore').hidden = true;
    const r = richiestaDi(e.id);
    const ammessi = A.operatori.filter((o) => o.attivo && R.puoFare(o.ruolo, e.tipo)).sort((a, b) => a.nome.localeCompare(b.nome, 'it'));
    $('chi-destinatari').innerHTML = ammessi.length ? ammessi.map((o) => {
      const v = A.valore(o.id, e.data), { livello } = conflitto(e, o.id);
      const chiesto = !!r && r.destinatari.includes(o.id), risposta = r && (r.risposte || {})[o.id];
      const segni = [{ D: '✓ disponibile', P: '½ parziale' + (v.n ? ' (' + v.n + ')' : ''), A: '✕ non disponibile' }[v.s] || '· disponibilità non indicata'];
      if (v.onsite) segni[0] = '⛔ on-site a ' + v.onsite.luogo;
      else if (livello === 'sovrapposto') segni.push('⛔ sovrapposto');
      else if (livello === 'doppio') segni.push('ha già un turno');
      const qui = o.id === e.operatoreId;   // ha rifiutato questo evento o va sostituito proprio qui
      if (qui) segni.push(e.stato === 'rifiutato' ? 'ha rifiutato questo evento' : 'da sostituire su questo evento');
      if (chiesto) segni.push('già chiesto' + (risposta ? ': ha risposto ' + (risposta.r === 'si' ? 'sì' : 'no') : ''));
      if (!o.email) segni.push('senza email');
      const spunta = Q.preselezione({ disponibilita: v.s, impegnato: R.impegnato(e, altriImpegni(e, o.id), A.regole), onsite: !!v.onsite, giaChiesto: chiesto, assegnato: qui });
      return '<li><label><input type="checkbox" value="' + o.id + '"' + (spunta ? ' checked' : '') + '><span class="chi"><b>' + DO.esc(o.nome) + '</b><small>'
        + DO.esc(segni.join(' · ')) + '</small></span></label></li>';
    }).join('') : '<li class="nota">' + (sup ? 'Nessun operatore attivo con il ruolo adatto a questo turno.' : 'Nessun operatore attivo.') + '</li>';
    aggiornaBottoneChiedi();
    $('dlg-chiedi').showModal();
  }

  function aggiornaBottoneChiedi() {
    const n = $('chi-destinatari').querySelectorAll('input:checked').length;
    $('chi-invia').disabled = !n;
    $('chi-invia').textContent = n ? 'Chiedi a ' + n + (n === 1 ? ' operatore' : ' operatori') : 'Scegli gli operatori';
  }
  $('chi-destinatari').addEventListener('change', aggiornaBottoneChiedi);
  $('chi-tutti').addEventListener('click', () => {
    const caselle = [...$('chi-destinatari').querySelectorAll('input')];
    const tutti = caselle.every((x) => x.checked);
    caselle.forEach((x) => { x.checked = !tutti; });
    aggiornaBottoneChiedi();
  });

  $('form-chiedi').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const e = (daChiedere && A.eventi.find((x) => x.id === daChiedere.id)) || daChiedere;
    const destinatari = [...$('chi-destinatari').querySelectorAll('input:checked')].map((x) => x.value);
    const messaggio = $('chi-messaggio').value.trim(), email = $('chi-email').checked;
    const contatti = A.operatori.filter((o) => destinatari.includes(o.id)).map((o) => ({ nome: o.nome, email: o.email }));
    $('chi-invia').disabled = true;
    $('chi-invia').textContent = 'Invio in corso…';
    $('chi-errore').hidden = true;
    try {
      const r = await DO.dati.chiediPerEvento(e, Q.copiaEvento(e, A.regole), destinatari, { messaggio, email, contatti, urlSito: A.linkSito() });
      $('dlg-chiedi').close();
      const g = DO.giorno(e.data);
      A.esitoRichiesta(r, email, 'Ciao! I supervisori TGI Sport ti chiedono se sei disponibile per ' + titolo(e) + ' (' + g.breve.toLowerCase() + ' ' + g.num + ' '
        + g.meseBreve + ', ' + (turno(e) ? 'turno ' : 'ritrovo ') + orariTurno(e) + ').' + (messaggio ? '\n' + messaggio : '') + '\n\nRispondi qui: ' + A.linkSito());
    } catch (err) {
      mostraErrore('chi-errore', err.message);
      aggiornaBottoneChiedi();
    }
  });

  function aggiungiOpzione(sel, valore) {
    if (valore && ![...sel.options].some((o) => o.value === valore)) sel.insertAdjacentHTML('beforeend', '<option>' + DO.esc(valore) + '</option>');
  }

  // orari automatici con le ore della piattaforma salvate sulla partita, altrimenti con le regole della competizione scelta:
  // lasciando vuoto il campo si usano questi
  function ritrovoAuto() {
    if (!inModifica) return;
    const sup = turno(inModifica);
    const bozza = { tipo: inModifica.tipo, competizione: sup ? DO.mansione(inModifica.tipo) : $('evd-competizione').value, orario: sup ? '' : $('evd-orario').value, convocazione: sup ? $('evd-convocazione').value : '' };
    if (!sup) Object.assign(bozza, { primaPiattaforma: inModifica.primaPiattaforma, dopoPiattaforma: inModifica.dopoPiattaforma });
    const auto = R.convocazione(bozza, A.regole), fineAuto = R.fine(bozza, A.regole);
    // «(automatico 22:00 del giorno prima)», e anche il ritrovo scritto a mano lo dice se è della sera prima
    $('evd-ritrovo-auto').textContent = sup || A.solaLettura ? '' : R.notaRitrovo(bozza.orario, auto, $('evd-convocazione').value, typeof bozza.primaPiattaforma === 'number');
    $('evd-convocazione').placeholder = auto;
    $('evd-fine-auto').textContent = A.solaLettura ? '' : R.notaFine(fineAuto, typeof bozza.dopoPiattaforma === 'number');
    $('evd-fine').placeholder = fineAuto;
  }
  $('evd-orario').addEventListener('input', ritrovoAuto);
  $('evd-convocazione').addEventListener('input', ritrovoAuto);
  $('evd-competizione').addEventListener('change', ritrovoAuto);
  $('evd-competizione').addEventListener('change', () => { if (!$('evd-sport').value) $('evd-sport').value = sportDi($('evd-competizione').value); });

  $('form-evento').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const e = inModifica, sup = turno(e);
    const campi = {
      competizione: sup ? DO.mansione(e.tipo) : $('evd-competizione').value, round: sup ? '' : $('evd-round').value.trim(), data: $('evd-data').value,
      sport: sup ? '' : $('evd-sport').value, note: $('evd-note').value.trim(), gettone: $('evd-maggiorato').checked ? 'maggiorato' : '',
      daSostituire: $('evd-sostituire').checked,
    };
    if (sup) { campi.convocazione = $('evd-convocazione').value; campi.orario = ''; } else {
      campi.titolo = $('evd-partita').value.trim();
      campi.orario = $('evd-orario').value;
      campi.convocazione = $('evd-convocazione').value;
    }
    campi.fine = $('evd-fine').value;
    if (!campi.data) { mostraErrore('evd-errore', 'Indica la data.'); return; }
    // una convocazione già inviata con data o orari cambiati va rimandata all'operatore;
    // se gli orari non cambiano restano quelli salvati all'invio, anche se nel frattempo sono cambiate le regole
    const { cambiato, calcolati } = R.ricalcoloInvio(e, campi, A.regole);
    if (calcolati) Object.assign(campi, calcolati);
    if (cambiato && e.stato !== 'annullato') Object.assign(campi, { inviata: false, stato: 'assegnato', risposta: '' });
    try {
      await DO.dati.aggiornaEvento(e.id, campi, cambiato ? 'Modificati data/orari: convocazione da rimandare' : 'Modificato');
      $('dlg-evento').close();
      if (cambiato) DO.avviso('Data o orari cambiati: la convocazione va inviata di nuovo.', 'ok', 6000);
    } catch (err) { mostraErrore('evd-errore', err.message); }
  });

  // Annulla evento / Ripristina evento (v51): sulla versione attuale, perché l'operatore può aver risposto con la finestra aperta.
  // Annullando una convocazione inviata e non iniziata l'operatore riceve un'email; ripristinandola torna «da inviare».
  // La direzione resta quella dell'etichetta: se nel frattempo l'evento è stato annullato o ripristinato ci si ferma.
  $('evd-annulla-evento').addEventListener('click', async () => {
    const e = eventoAttuale(), Ann = DO.annullamenti, oggi = DO.oggi(), ora = new Date().toTimeString().slice(0, 5);
    const azione = Ann.azioneAnnullo(inModifica, e);
    if (!azione) { mostraErrore('evd-errore', 'Lo stato è cambiato nel frattempo: chiudi e riapri l\'evento.'); return; }
    const ripristina = azione === 'ripristina';
    const op = operatore(e.operatoreId) || null, avvisa = !ripristina && Ann.avvisaConvocazione(e, A.regole, oggi, ora);
    if (!ripristina && !confirm(Ann.confermaConvocazione(titolo(e), e, op, avvisa))) return;
    const campi = ripristina ? Ann.ripristino(e, A.regole, oggi, ora) : { stato: 'annullato' };
    const bottone = $('evd-annulla-evento');
    bottone.disabled = true;
    try {
      await DO.dati.aggiornaEvento(e.id, campi, ripristina ? 'Ripristinato' : 'Annullato');
      $('dlg-evento').close();
      if (avvisa && op && op.email) Ann.manda('evento', e.id, op.nome);
      if (ripristina && campi.inviata === false && e.inviata) DO.avviso('Evento ripristinato: la convocazione va inviata di nuovo.', 'ok', 6000);
    } catch (err) { mostraErrore('evd-errore', err.message); } finally { bottone.disabled = false; }
  });

  $('evd-conferma-sup').addEventListener('click', async () => {
    // la versione attuale: se nel frattempo l'operatore ha risposto, la sua risposta non si sovrascrive
    const e = eventoAttuale();
    if (!confermabile(e)) { mostraErrore('evd-errore', 'Lo stato è cambiato nel frattempo: chiudi e riapri l\'evento.'); return; }
    const o = operatore(e.operatoreId) || {};
    if (!confirm('Segnare come confermata la convocazione di ' + (o.nome || 'questo operatore') + ' per "' + titolo(e) + '"?\nUsalo quando ha confermato a voce o per messaggio: conterà nel Riepilogo.')) return;
    try {
      await DO.dati.aggiornaEvento(e.id, { stato: 'confermato', risposta: '', inviata: true }, 'Confermata dal supervisore');
      $('dlg-evento').close();
      DO.avviso('Convocazione segnata come confermata.', 'ok');
    } catch (err) { mostraErrore('evd-errore', err.message); }
  });

  $('evd-elimina').addEventListener('click', async () => {
    const e = inModifica;
    const msg = (e.inviata ? 'L\'evento è già stato inviato all\'operatore: se non si svolge è meglio "Annulla evento". Eliminarlo comunque?' : 'Eliminare definitivamente "' + titolo(e) + '"?')
      + (e.progettoId ? '\nÈ collegata alla piattaforma: tornerà al prossimo controllo. Per toglierla usa "Annulla evento".' : '');
    if (!confirm(msg)) return;
    try {
      await DO.dati.eliminaEvento(e.id);
      $('dlg-evento').close();
    } catch (err) { mostraErrore('evd-errore', err.message); }
  });

  function mostraErrore(id, testo) { $(id).textContent = testo; $(id).hidden = false; }

  // ---------- nuove partite ----------
  function apriPartite(data) {
    const f = $('form-partite');
    riempiElenchi(f);
    $('evp-righe').value = data ? data.slice(8) + '/' + data.slice(5, 7) + ' ' : '';
    $('evp-errore').hidden = true;
    anteprimaPartite();
    $('dlg-partite').showModal();
    $('evp-righe').focus();
  }
  $('ev-nuove').addEventListener('click', () => apriPartite(''));
  $('evp-competizione').addEventListener('change', () => { $('evp-sport').value = sportDi($('evp-competizione').value); });

  // "17/10 15:00 Venezia-Napoli" (anche "17/10 15", "17/10 ore 18"): doppioni e partite già presenti non si creano
  const leggiRighe = () => R.leggiPartite($('evp-righe').value, DO.oggi(), A.eventi);
  function anteprimaPartite() {
    const { ok, errori, doppie } = leggiRighe();
    $('evp-anteprima').textContent = !ok.length && !errori.length && !doppie.length ? 'Scrivi una partita per riga, es. 17/10 15:00 Venezia-Napoli.'
      : (ok.length ? ok.length + (ok.length === 1 ? ' partita riconosciuta' : ' partite riconosciute')
        // come è stata letta ogni riga: un errore di battitura si vede prima di creare
        + ': ' + ok.slice(0, 8).map((p) => p.data.slice(8) + '/' + p.data.slice(5, 7) + ' ' + p.orario + ' ' + p.titolo).join('; ') + (ok.length > 8 ? '; …' : '')
        : 'Nessuna partita nuova')
        + (doppie.length ? ' · non si creano (doppie): ' + doppie.join('; ') : '')
        + (errori.length ? ' · da correggere: ' + errori.join('; ') : '');
    $('evp-crea').textContent = ok.length ? 'Crea ' + ok.length + (ok.length === 1 ? ' partita' : ' partite') : 'Crea partite';
  }
  $('evp-righe').addEventListener('input', anteprimaPartite);
  $('form-partite').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const { ok, errori, doppie } = leggiRighe();
    if (errori.length) { mostraErrore('evp-errore', 'Correggi le righe: ' + errori.join('; ')); return; }
    if (!ok.length) { mostraErrore('evp-errore', doppie.length ? 'Queste partite ci sono già: ' + doppie.join('; ') : 'Nessuna partita da creare.'); return; }
    const comune = { tipo: 'partita', competizione: $('evp-competizione').value, round: $('evp-round').value.trim(), sport: $('evp-sport').value };
    try {
      await DO.dati.creaEventi(ok.map((p) => {
        const e = Object.assign({}, comune, p);
        return Object.assign(e, { convocazioneCalcolata: R.convocazione(e, A.regole), fineCalcolata: R.fine(e, A.regole) });
      }));
      $('dlg-partite').close();
      inizio = DO.martedi(ok[0].data);
      $('ev-filtro-stato').value = '';
      DO.avviso(ok.length + (ok.length === 1 ? ' partita creata.' : ' partite create.'), 'ok');
      disegna();
    } catch (err) { mostraErrore('evp-errore', err.message); }
  });

  // ---------- nuovi turni remoti (Remote TL, Remote Support) ----------
  let tipoTurno = 'supervisione';
  function apriTurni(tipo, da, a) {
    tipoTurno = tipo === 'support' ? 'support' : 'supervisione';
    const sab = DO.aggiungi(inizio, 4);   // sabato della settimana mostrata (da martedì)
    $('evs-titolo').textContent = tipoTurno === 'support' ? 'Turni Remote Support' : 'Turni Remote TL';
    $('evs-nota').textContent = 'Un turno per ogni giorno del periodo. ' + (tipoTurno === 'support'
      ? 'Si possono assegnare operatori con ruolo Remote Support o Remote TL.' : 'Si possono assegnare solo operatori con ruolo Remote TL.');
    $('evs-da').value = da || sab;
    $('evs-a').value = a || DO.aggiungi(sab, 1);
    const ops = R.assegnabili(A.operatori, { tipo: tipoTurno }).sort((x, y) => x.nome.localeCompare(y.nome, 'it'));
    $('evs-op').innerHTML = '<option value="">— da assegnare —</option>' + ops.map((o) => '<option value="' + o.id + '">' + DO.esc(o.nome) + '</option>').join('');
    $('evs-errore').hidden = true;
    $('dlg-supervisione').showModal();
  }
  $('ev-nuovo-tl').addEventListener('click', () => apriTurni('supervisione'));
  $('ev-nuovo-support').addEventListener('click', () => apriTurni('support'));
  $('form-supervisione').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const da = $('evs-da').value, a = $('evs-a').value, ritrovo = $('evs-ritrovo').value;
    if (!da || !a || a < da) { mostraErrore('evs-errore', 'Controlla le date.'); return; }
    const giorni = [];
    for (let d = da; d <= a; d = DO.aggiungi(d, 1)) giorni.push(d);
    if (giorni.length > 31) { mostraErrore('evs-errore', 'Al massimo 31 giorni alla volta.'); return; }
    const nome = DO.mansione(tipoTurno);
    // giorni che hanno già un turno dello stesso tipo: un secondo turno solo se il supervisore lo vuole
    const occupati = giorni.filter((d) => A.eventi.some((x) => x.tipo === tipoTurno && x.data === d && x.stato !== 'annullato'));
    if (occupati.length) {
      const elenco = occupati.map((d) => { const g = DO.giorno(d); return g.breve.toLowerCase() + ' ' + g.num + ' ' + g.meseBreve; }).join(', ');
      const ancheLi = confirm((occupati.length === 1 ? 'Questo giorno ha' : 'Questi giorni hanno') + ' già un turno ' + nome + ': ' + elenco + '.\n\n'
        + 'OK: crea un altro turno anche lì.\nAnnulla: salta ' + (occupati.length === 1 ? 'quel giorno' : 'quei giorni') + '.');
      if (!ancheLi) giorni.splice(0, giorni.length, ...giorni.filter((d) => !occupati.includes(d)));
      if (!giorni.length) { $('dlg-supervisione').close(); DO.avviso('Nessun turno creato: tutti i giorni avevano già un turno ' + nome + '.'); return; }
    }
    try {
      await DO.dati.creaEventi(giorni.map((d) => ({ tipo: tipoTurno, competizione: nome, sport: '', data: d, titolo: nome,
        orario: '', convocazione: ritrovo, convocazioneCalcolata: ritrovo, fineCalcolata: R.fine({ tipo: tipoTurno, convocazione: ritrovo }, A.regole),
        operatoreId: $('evs-op').value })));
      $('dlg-supervisione').close();
      inizio = DO.martedi(da);
      $('ev-filtro-stato').value = '';
      DO.avviso(giorni.length + (giorni.length === 1 ? ' turno creato.' : ' turni creati.'), 'ok');
      disegna();
    } catch (err) { mostraErrore('evs-errore', err.message); }
  });

  // ---------- esportazione mensile (solo presenze, nessun compenso) ----------
  async function esportaMese(mese) {
    // la dashboard legge solo la stagione in corso: un mese precedente uscirebbe vuoto o a metà
    if (mese < R.stagione(DO.oggi()).da.slice(0, 7)) {
      DO.avviso('La dashboard carica la stagione in corso (dal 1° agosto): per i mesi precedenti usa un backup.', 'errore', 8000);
      return;
    }
    let X;
    try { X = await DO.caricaXlsx(); } catch (e) { DO.avviso(e.message, 'errore'); return; }
    const { convocazioni, presenze } = R.righeMese(A.eventi, A.operatori, A.regole, mese, A.onsite);
    if (convocazioni.length === 1) { DO.avviso('Nessun evento in questo mese.'); return; }
    const wb = X.utils.book_new();
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(convocazioni), 'Convocazioni');
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(presenze), 'Presenze');
    X.writeFile(wb, 'Convocazioni_' + mese + '.xlsx');
  }
  $('ev-esporta').addEventListener('click', () => esportaMese($('ev-mese').value || inizio.slice(0, 7)));

  // ---------- invio delle convocazioni ----------
  // Invio: tutte le convocazioni pronte, raggruppate per operatore; si può togliere la spunta a quelle da tenere per dopo.
  let daInviare = [], progettiInvio = [], apreInvio = false;
  // la lettura dei building è fallita all'apertura: le partite partono senza la chiave `building` (il campo resta com'è)
  let buildingNonLetti = false;
  // building che parte con la convocazione: quello trovato adesso nella piattaforma; quello già salvato resta solo se l'evento
  // della piattaforma c'è ma non ha più il building; evento non trovato o ambiguo: '' (e «senza building» in rosso nella finestra)
  const buildingInvio = (e) => { const a = B.abbina(e, progettiInvio); return a.motivo === '' ? (a.building || e.building || '') : ''; };
  // riga già in HTML (testo con escape): per le partite dice il building che partirà, o «senza building» in rosso;
  // se i building non sono stati letti le righe non ne dicono nulla
  const rigaInvio = (e) => {
    const g = DO.giorno(e.data), senza = turno(e) || buildingNonLetti, b = senza ? '' : buildingInvio(e);
    return DO.esc(g.breve.toLowerCase() + ' ' + g.num + ' ' + g.meseBreve + ' · ' + titolo(e) + (!turno(e) && e.competizione ? ' · ' + e.competizione : '') + (turno(e) ? ' · dalle ' : ' · ritrovo ') + (DO.ritrovoConGiorno(e.data, e.orario, R.convocazione(e, A.regole)) || '—')
      + (b ? ' · building ' + b : ''))
      + (!senza && !b ? ' <span class="testo-errore">· senza building</span>' : '');
  };
  function contaScelte() {
    const n = $('evi-elenco').querySelectorAll('input[data-evento]:checked').length;
    $('evi-conferma').disabled = !n;
    $('evi-conferma').textContent = n ? 'Invia ' + n + (n === 1 ? ' convocazione' : ' convocazioni') : 'Scegli le convocazioni';
    $('evi-elenco').querySelectorAll('input[data-gruppo]').forEach((g) => {
      const suoi = [...$('evi-elenco').querySelectorAll('input[data-evento][data-op="' + g.dataset.gruppo + '"]')];
      const scelti = suoi.filter((x) => x.checked).length;
      g.checked = scelti === suoi.length;
      g.indeterminate = scelti > 0 && scelti < suoi.length;
    });
  }
  $('ev-invia').addEventListener('click', async () => {
    if (apreInvio) return;
    apreInvio = true;
    try {
      await apriInvio();
    } finally {
      apreInvio = false;
    }
  });
  async function apriInvio() {
    // piattaforma letta adesso, prima di calcolare le partite da inviare: KO (il giro può aggiornarli) e building freschi per l'invio
    const previste = A.eventi.filter((e) => e.stato === 'assegnato' && e.data >= DO.oggi());
    const lettura = await letturaPiattaforma(B.giorniDaLeggere(previste, DO.oggi())).catch(() => ({ finestra: false, extra: false, giorniExtra: [], scritte: {} }));
    // le scritte del giro appena fatto non sono ancora arrivate dall'ascolto: si sovrappongono qui (KO, ritrovo, partite tornate da inviare o annullate)
    daInviare = DO.partitePiattaforma.conScritte(A.eventi, lettura.scritte).filter((e) => e.stato === 'assegnato' && e.data >= DO.oggi()).sort((a, b) => a.data.localeCompare(b.data));
    const giorni = B.giorniDaLeggere(daInviare, DO.oggi());
    // building non letti: la lettura è fallita per uno dei giorni da inviare (finestra per quelli dentro, giorni extra per quelli fuori)
    const fuori = oltreFinestra(giorni);
    buildingNonLetti = giorni.some((d) => (fuori.includes(d) ? !(lettura.extra && lettura.giorniExtra.includes(d)) : !lettura.finestra));
    progettiInvio = buildingNonLetti ? [] : progetti.filter((p) => giorni.includes(p.data));
    const perOp = {};
    daInviare.forEach((e) => { (perOp[e.operatoreId] = perOp[e.operatoreId] || []).push(e); });
    $('evi-elenco').innerHTML = '<p style="margin: 0 0 10px;">Le convocazioni compaiono sulla pagina di ciascun operatore, che potrà confermare. Chi ha un\'email la riceve anche per posta. Togli la spunta a quelle da inviare più tardi.</p>'
      + (buildingNonLetti ? '<p class="avviso-op giallo" style="margin: 0 0 10px;">Building non letti dalla piattaforma: le partite partono senza, lo riceveranno alla prossima apertura senza tornare da inviare.</p>' : '')
      + Object.keys(perOp).map((id) => {
        const o = operatore(id) || {};
        return '<div class="invio-gruppo"><label class="spunta invio-op"><input type="checkbox" data-gruppo="' + id + '" checked><span><b>' + DO.esc(o.nome || '?') + '</b>'
          + (o.email ? '' : ' <span class="testo-errore">(senza email)</span>') + (o.uid === '' ? ' <span class="testo-errore">(senza codice: non può ancora vederle)</span>' : '') + '</span></label>'
          // un evento di oggi già iniziato (ritrovo passato) resta senza spunta
          + '<ul class="elenco-invio">' + perOp[id].map((e) => {
            const iniziato = R.giaIniziato(e, A.regole, DO.oggi(), new Date().toTimeString().slice(0, 5));
            return '<li><label class="spunta"><input type="checkbox" data-evento="' + e.id + '" data-op="' + id + '"' + (iniziato ? '' : ' checked') + '><span>'
              + rigaInvio(e) + (iniziato ? ' <span class="testo-errore">· già iniziato</span>' : '') + '</span></label></li>';
          }).join('') + '</ul></div>';
      }).join('');
    contaScelte();
    $('dlg-invia').showModal();
  }
  $('evi-elenco').addEventListener('change', (e) => {
    if (e.target.dataset.gruppo) {
      $('evi-elenco').querySelectorAll('input[data-evento][data-op="' + e.target.dataset.gruppo + '"]').forEach((x) => { x.checked = e.target.checked; });
    }
    contaScelte();
  });
  $('form-invia').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const b = $('evi-conferma');
    b.disabled = true;
    const perOp = {};
    const scelti = new Set([...$('evi-elenco').querySelectorAll('input[data-evento]:checked')].map((x) => x.dataset.evento));
    // mentre la finestra era aperta un altro supervisore può aver annullato o riassegnato qualcosa: si invia solo
    // ciò che è ancora «da inviare» allo stesso operatore, con i dati aggiornati
    const attuali = new Map(A.eventi.map((e) => [e.id, e]));
    const ancoraValidi = daInviare.filter((e) => scelti.has(e.id))
      .map((e) => ({ prima: e, ora: attuali.get(e.id) }))
      .filter((x) => x.ora && x.ora.stato === 'assegnato' && x.ora.operatoreId === x.prima.operatoreId)
      .map((x) => x.ora);
    const cambiati = scelti.size - ancoraValidi.length;
    // le partite partono con il building trovato adesso nella piattaforma (regola di buildingInvio); i turni remoti non ne hanno;
    // se i building non sono stati letti la chiave non c'è e il campo non si scrive
    const eventi = ancoraValidi.map((e) => Object.assign({}, e, { convocazioneCalcolata: R.convocazione(e, A.regole), fineCalcolata: R.fine(e, A.regole) },
      turno(e) || buildingNonLetti ? {} : { building: buildingInvio(e) }));
    if (cambiati) DO.avviso(cambiati + (cambiati === 1 ? ' convocazione è cambiata' : ' convocazioni sono cambiate') + ' mentre la finestra era aperta e non è stata inviata: controlla e riprova.', 'errore', 8000);
    if (!eventi.length) { b.disabled = false; $('dlg-invia').close(); return; }
    eventi.forEach((e) => { (perOp[e.operatoreId] = perOp[e.operatoreId] || []).push(e); });
    const contatti = Object.keys(perOp).map((id) => {
      const o = operatore(id) || {};
      return { nome: o.nome || '', email: o.email || '', eventi: perOp[id].map((e) => ({
        data: e.data, titolo: titolo(e), tipo: e.tipo, competizione: turno(e) ? '' : e.competizione || '', round: turno(e) ? '' : e.round || '', orario: e.orario || '', convocazione: e.convocazioneCalcolata, fine: e.fineCalcolata, building: e.building || '',
      })) };
    });
    try {
      const r = await DO.dati.inviaConvocazioni(eventi, contatti, A.linkSito());
      $('dlg-invia').close();
      DO.avviso(eventi.length + (eventi.length === 1 ? ' convocazione inviata.' : ' convocazioni inviate.'), 'ok');
      r.inviate.then((x) => { if (x.email) DO.avviso(x.email === 1 ? 'Email inviata a 1 operatore.' : 'Email inviate a ' + x.email + ' operatori.', 'ok'); })
        .catch((e) => DO.avviso('Convocazioni visibili sulla piattaforma, ma le email non sono partite: ' + e.message, 'errore', 8000));
    } catch (err) {
      DO.avviso(err.message, 'errore');
    } finally {
      b.disabled = false;
    }
  });

  A.registra({
    aggiorna: () => { disegna(); if ($('dlg-evento').open && inModifica) { disegnaRichiestaEvento(); disegnaMessaggiEvento(); disegnaBuildingEvento(); disegnaPiattaformaEvento(); } primaLettura(); },
    mostra: (nome) => { if (nome === 'convocazioni') { disegna(); primaLettura(); riletturaSeVecchia(); } },
    // arrivando da un altro punto (calendario, Aggiornamenti) si toglie ogni filtro: l'evento cercato deve vedersi
    vaiA: (data) => { if (data) inizio = DO.martedi(data); $('ev-filtro-stato').value = ''; $('ev-filtro-comp').value = ''; disegna(); },
  });
  DO.convocazioni = { apriEvento };
})(window.DO);
