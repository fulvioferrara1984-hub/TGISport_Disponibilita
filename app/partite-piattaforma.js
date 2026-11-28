/* Disponibilità Ops — partite remote dalla piattaforma: funzioni pure per creare, collegare e allineare le partite
 * agli eventi della piattaforma (collezione progetti, legati dal campo `progettoId`). Le scritture stanno altrove.
 * DO.regole, DO.building e DO.aggiungi si leggono al momento della chiamata: in admin.html regole.js viene dopo questo file. */
(function (DO) {
  'use strict';

  const GIORNI = 35;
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

  const titoloPiattaforma = (evento) => {
    const a = testo(evento.squadraA), b = testo(evento.squadraB);
    return a || b ? a + ' – ' + b : testo(evento.competizione);
  };

  // Partita nuova (senza operatore, da assegnare) per l'evento; i campi di sistema li aggiunge la scrittura.
  function partitaDa(evento, nome, regole) {
    const R = DO.regole;
    const c = R.competizione(nome, regole);
    const base = {
      tipo: 'partita', competizione: nome, sport: c ? c.sport : '', round: testo(evento.round), data: evento.data,
      orario: R.minuti(evento.ko) === null ? '' : R.hhmm(R.minuti(evento.ko)), titolo: titoloPiattaforma(evento),
      progettoId: evento.id, convocazione: '', fine: '', note: '', gettone: '', daSostituire: false,
    };
    return Object.assign(base, { convocazioneCalcolata: R.convocazione(base, regole), fineCalcolata: R.fine(base, regole) });
  }

  // Cosa cambia nella partita collegata rispetto all'evento: null se nulla.
  function allineamento(partita, evento, regole, oggi) {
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
    if (!parti.length) return null;
    // come la finestra dell'evento: ritrovo e fine calcolati, convocazione inviata da rimandare se cambia ciò che vede l'operatore
    // (su una partita annullata nulla da rimandare: non torna «da inviare»)
    const { cambiato: cambiatoInvio, calcolati } = R.ricalcoloInvio(partita, campi, regole);
    const cambiato = cambiatoInvio && partita.stato !== 'annullato';
    if (calcolati) Object.assign(campi, calcolati);
    if (cambiato) Object.assign(campi, { inviata: false, stato: 'assegnato', risposta: '' });
    return { campi, rimanda: cambiato, nota: 'Dalla piattaforma: ' + parti.join(', ') + (cambiato ? ': convocazione da rimandare' : '') };
  }

  // Collegamento a mano o automatico: progettoId più l'eventuale allineamento.
  function collegamento(partita, evento, regole, oggi) {
    const a = allineamento(partita, evento, regole, oggi);
    return {
      campi: Object.assign({ progettoId: evento.id }, a ? a.campi : {}),
      rimanda: !!(a && a.rimanda),
      nota: NOTE.collegata(evento.codice) + (a ? '; ' + a.nota : ''),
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
  const atteso = (p) => ({ progettoId: p.progettoId || '', data: p.data, titolo: p.titolo, orario: p.orario, inviata: !!p.inviata, stato: p.stato });

  const puoScrivere = (s) => !!s && s.solaLettura === false && s.sincronizzato === true;

  function testoAvviso(n) {
    const forme = [['create', 'creata', 'create'], ['collegate', 'collegata', 'collegate'], ['aggiornate', 'aggiornata', 'aggiornate'],
      ['rimandate', 'da rimandare', 'da rimandare'], ['annullate', 'annullata', 'annullate'], ['ripristinate', 'ripristinata', 'ripristinate'],
      ['nonRiuscite', 'non riuscita', 'non riuscite']];
    const parti = [];
    forme.forEach(([k, uno, molti]) => {
      const v = (n && n[k]) || 0;
      if (v > 0) parti.push(v + ' ' + (parti.length ? '' : v === 1 ? 'partita ' : 'partite ') + (v === 1 ? uno : molti));
    });
    return parti.length ? 'Dalla piattaforma: ' + parti.join(', ') + '.' : '';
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
      const k = squadre(e);
      const stesse = k ? libere.filter((p) => p.data === e.data && norm(p.titolo) === k) : [];
      // una partita già iniziata non si tocca mai: l'evento resta fuori da questo giro (niente collegamento, dubbio o doppione)
      if (stesse.some((p) => R.giaIniziato(p, regole, oggi, ora))) return;
      const altri = k ? remoti.some((o) => o.id !== e.id && o.data === e.data && squadre(o) === k) : false;
      if (stesse.length && !altri) {
        stesse.forEach((p) => az.collega.push(Object.assign({ partita: p, evento: e }, collegamento(p, e, regole, oggi))));
        return;
      }
      const nome = nomeCompetizione(e, competizioniPiattaforma, regole);
      if (stesse.length) return az.dubbi.push({ evento: e, candidate: stesse });
      if (nome) {
        const candidate = libere.filter((p) => p.data === e.data && norm((R.competizione(p.competizione, regole) || { nome: p.competizione }).nome) === norm(nome)
          && !noti.some((o) => o.id !== e.id && o.data === e.data && squadre(o) && squadre(o) === norm(p.titolo)));
        if (candidate.length) return az.dubbi.push({ evento: e, candidate });
      }
      if (!nome) return az.sconosciute.push({ evento: e });
      const campi = partitaDa(e, nome, regole);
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
      if (!annullata(p)) {
        const al = allineamento(p, e, regole, oggi);
        if (al) az.allinea.push(Object.assign({ partita: p, evento: e }, al));
      } else if (e.stato === 'CONFIRMED' && !vigilia(e) && annullataDalGiro(p)) {
        // insieme allo stato, i campi cambiati mentre era annullata (il giro non allinea le annullate)
        const al = allineamento(p, e, regole, oggi);
        az.ripristina.push({ partita: p, campi: Object.assign({}, al ? al.campi : {}, { stato: p.operatoreId ? 'assegnato' : 'da-assegnare' }),
          nota: (ultimaVoce(p) === NOTE.annullata(NON_RICHIESTO) ? NOTE.ripristinataRichiesto : NOTE.ripristinata) + (al ? '; ' + al.nota : '') });
      }
    });
    return az;
  }

  // Partite in memoria con sopra i campi appena scritti dal giro (scritte: { id: campi }), senza aspettare l'ascolto
  const conScritte = (eventi, scritte) => eventi.map((e) => (scritte && scritte[e.id] ? Object.assign({}, e, scritte[e.id]) : e));

  DO.partitePiattaforma = { GIORNI, finestra, nomeCompetizione, titoloPiattaforma, partitaDa, allineamento, collegamento, daRileggere, atteso, puoScrivere, testoAvviso, giro, conScritte, NOTE };
})(window.DO = window.DO || {});
