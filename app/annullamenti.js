/* Disponibilità Ops — annullamenti con l'email all'operatore (dalla versione 51).
 * Chi avvisare quando un supervisore annulla una convocazione o un deployment, il ripristino che riporta «da inviare»,
 * i testi delle conferme e degli avvisi, e la chiamata allo script (emailAnnullamento). Le funzioni ricevono l'evento o il
 * deployment com'era PRIMA dell'annullamento.
 * Spec: UnionePiattaforme docs/superpowers/specs/2026-12-18-email-annullamento-operatori-design.md */
(function (DO) {
  'use strict';

  const lista = (x) => (Array.isArray(x) ? x : []);

  // convocazione già inviata, confermata o in attesa di risposta, con l'operatore, e non ancora iniziata
  function avvisaConvocazione(e, regole, oggi, ora) {
    return e.inviata === true && ['convocato', 'confermato'].includes(e.stato) && !!e.operatoreId
      && !DO.regole.giaIniziato(e, regole, oggi, ora);
  }

  // campi di «Ripristina evento»: una convocazione inviata e non ancora iniziata torna «da inviare» (l'operatore l'aveva vista
  // annullata, quindi va rimandata con la sua email); già iniziata torna in attesa come prima della versione 51
  function ripristino(e, regole, oggi, ora) {
    if (!e.operatoreId) return { stato: 'da-assegnare' };
    if (!e.inviata) return { stato: 'assegnato' };
    if (DO.regole.giaIniziato(e, regole, oggi, ora)) return { stato: 'convocato' };
    return { stato: 'assegnato', inviata: false, risposta: '', rispostaIl: '' };
  }

  // Annulla evento / Ripristina evento: la direzione è quella dell'etichetta, decisa all'apertura della finestra (aperto).
  // Se nel frattempo l'evento è stato annullato o ripristinato (un altro supervisore, un secondo clic mentre si salvava) → ''.
  function azioneAnnullo(aperto, attuale) {
    const ripristina = aperto.stato === 'annullato';
    if ((attuale.stato === 'annullato') !== ripristina) return '';
    return ripristina ? 'ripristina' : 'annulla';
  }

  // deployment non ancora annullato, con qualcuno che l'ha accettato, che inizia oggi o dopo
  function avvisaOnsite(d, oggi) {
    return d.stato !== 'annullata' && lista(d.accettatiTL).length + lista(d.accettatiOP).length > 0 && String(d.da || '') >= oggi;
  }

  // op: { nome, email } dell'operatore, o null; avvisa: avvisaConvocazione
  function confermaConvocazione(titolo, e, op, avvisa) {
    const inizio = 'Annullare "' + titolo + '"? Non conterà più nei riepiloghi';
    if (avvisa && op) return inizio + '; ' + op.nome + ' lo vedrà annullato' + (op.email ? ' e riceverà un\'email.' : '. Non ha un\'email: avvisalo tu.');
    return inizio + (e.inviata ? ' e l\'operatore lo vedrà come annullato.' : '.');
  }

  const confermaOnsite = (avvisa) => 'Annullare il deployment? È definitivo: chi ha accettato lo vedrà annullato'
    + (avvisa ? ', riceverà un\'email' : '') + ' e i giorni tornano liberi.';

  // avviso dopo la risposta dello script { email, nonInviate } (anche ripetuta dalla sua cache); tipo: 'evento' | 'onsite'
  function esitoEmail(x, tipo, nome) {
    const email = Number(x && x.email) || 0, non = lista(x && x.nonInviate);
    const ok = (testo) => ({ testo, tipo: 'ok', durata: 6000 }), errore = (testo) => ({ testo, tipo: 'errore', durata: 8000 });
    if (tipo === 'evento') {
      if (email > 0) return ok('Email di annullamento inviata a ' + nome + '.');
      // una sola persona: il nome che la dashboard conosce (lo script mette l'ID se non ha letto la scheda)
      if (non.length) return errore('Email di annullamento non partita per ' + (nome || non.join(', ')) + ': avvisalo tu.');
      return ok('Nessuna email inviata: la convocazione non risulta più annullata.');
    }
    if (email > 0) {
      const testo = 'Email di annullamento inviata a ' + (email === 1 ? '1 operatore.' : email + ' operatori.');
      return non.length ? errore(testo + ' Non partita per: ' + non.join(', ') + '.') : ok(testo);
    }
    if (non.length) return errore('Email di annullamento non partita per: ' + non.join(', ') + (non.length === 1 ? '. Avvisalo tu.' : '. Avvisali tu.'));
    return ok('Nessuna email inviata: il deployment non risulta più annullato.');
  }

  // la chiamata allo script non è riuscita (rete, script non ancora pubblicato): l'annullamento resta
  function erroreEmail(err, tipo) {
    const motivo = String((err && err.message) || 'errore sconosciuto').trim();
    return (tipo === 'onsite' ? 'Deployment' : 'Evento') + ' annullato, ma l\'email non è partita: ' + motivo + (/[.!?]$/.test(motivo) ? '' : '.')
      + (tipo === 'onsite' ? ' Avvisa tu gli operatori.' : ' Avvisa tu l\'operatore.');
  }

  // dopo l'annullamento salvato: email in sottofondo e avviso con l'esito. Non rifiuta mai.
  function manda(tipo, id, nome) {
    return DO.dati.avvisaAnnullamento(tipo, id, DO.admin.linkSito()).then((x) => {
      const a = esitoEmail(x, tipo, nome);
      DO.avviso(a.testo, a.tipo, a.durata);
    }, (err) => DO.avviso(erroreEmail(err, tipo), 'errore', 8000));
  }

  DO.annullamenti = { avvisaConvocazione, ripristino, azioneAnnullo, avvisaOnsite, confermaConvocazione, confermaOnsite, esitoEmail, erroreEmail, manda };
})(window.DO = window.DO || {});
