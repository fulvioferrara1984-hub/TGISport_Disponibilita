/* Disponibilità Ops — scheda Riepilogo: eventi coperti e compensi netti per operatore, competizione e mese.
 * Prende il posto dei fogli "Riepilogo" e "Consultivo mensile" del file Excel (senza la parte fatture).
 * Contano solo gli eventi confermati; quelli assegnati e non ancora confermati sono a parte («in attesa»). */
(function (DO) {
  'use strict';

  const $ = DO.$, A = DO.admin, R = DO.regole;
  const TIPI = ['diurno', 'notturno', 'maggiorato', 'dimezzato'];

  function periodi() {
    const st = R.stagione(DO.oggi()), out = [{ id: 'stagione', nome: 'Stagione ' + st.nome, da: st.da, a: st.a }];
    for (let i = 0; i < 12; i++) {
      const d = DO.daIso(st.da);
      d.setMonth(d.getMonth() + i);
      const inizio = DO.iso(d), fine = DO.iso(new Date(d.getFullYear(), d.getMonth() + 1, 0));
      out.push({ id: inizio.slice(0, 7), nome: DO.nomeMese(d.getMonth()) + ' ' + d.getFullYear(), da: inizio, a: fine });
    }
    return out;
  }
  const periodo = () => periodi().find((p) => p.id === $('rie-periodo').value) || periodi()[0];
  // gruppo dell'evento: la competizione, o la mansione per i turni Remote TL / Remote Support
  // col nome in vigore: una competizione rinominata è una riga sola (il filtro delle Convocazioni non cambia)
  const comp = (e) => { const n = R.competizioneDi(e); return n ? (R.competizione(n, A.regole) || { nome: n }).nome : '(senza competizione)'; };

  // Ogni evento che conta, con il suo gettone calcolato.
  function righe(p) {
    return A.eventi.filter((e) => R.conta(e) && e.data >= p.da && e.data <= p.a).map((e) => {
      const o = A.operatori.find((x) => x.id === e.operatoreId) || { nome: '(operatore rimosso)', contratto: '' };
      // il contratto è quello del giorno dell'evento: le colonne P.IVA e Coop seguono i cambi
      return Object.assign({}, e, { op: Object.assign({}, o, { contratto: R.contrattoDel(o, e.data) }), g: R.gettone(e, o, A.regole) });
    });
  }

  // On-site: per ogni persona accettata in un deployment non annullato, giorni ed euro del periodo.
  // Il compenso si divide in parti uguali sui giorni e quindi sui mesi (DO.onsite.quoteMese).
  // Se il contratto cambia durante il deployment, la persona ha una riga per contratto: ogni parte prende
  // la quota del mese in proporzione ai suoi giorni (l'ultima parte del mese i centesimi che restano).
  const cent = (n) => Math.round(n * 100) / 100;
  function righeOnsite(p) {
    const out = [];
    (A.onsite || []).filter((d) => d.stato !== 'annullata').forEach((d) => {
      const quote = DO.onsite.quoteMese(d, Number(A.compensiOnsite[d.id]) || 0);
      const tutti = (d.giorni || []).map((g) => g.data);
      ['TL', 'OP'].forEach((ruolo) => (d['accettati' + ruolo] || []).forEach((id) => {
        const op = A.operatori.find((x) => x.id === id) || { nome: '(operatore rimosso)', contratto: '' };
        const parti = R.datePerContratto(tutti, op);
        const ultima = {};
        parti.forEach((pt, i) => pt.date.forEach((x) => { ultima[x.slice(0, 7)] = i; }));
        const assegnato = {};
        parti.forEach((pt, i) => {
          const giorni = pt.date.filter((x) => x >= p.da && x <= p.a).length;
          const quoteParte = {};
          Object.keys(quote).forEach((m) => {
            const suoi = pt.date.filter((x) => x.slice(0, 7) === m).length;
            if (!suoi) return;
            if (parti.length === 1) { quoteParte[m] = quote[m]; return; }
            const del = tutti.filter((x) => x.slice(0, 7) === m).length;
            quoteParte[m] = ultima[m] === i ? cent(quote[m] - (assegnato[m] || 0)) : cent(quote[m] * suoi / del);
            assegnato[m] = (assegnato[m] || 0) + quoteParte[m];
          });
          if (!giorni) return;
          const euro = Object.keys(quoteParte).filter((m) => m >= p.da.slice(0, 7) && m <= p.a.slice(0, 7)).reduce((t, m) => t + quoteParte[m], 0);
          out.push({ dep: d, operatoreId: id, op: Object.assign({}, op, { contratto: pt.contratto }), ruolo, giorni, euro, quote: quoteParte });
        });
      }));
    });
    return out;
  }
  const sommaOnsite = (lista) => ({ giorni: lista.reduce((t, r) => t + r.giorni, 0), euro: lista.reduce((t, r) => t + r.euro, 0) });
  const quotaMese = (lista, mese) => lista.reduce((t, r) => t + (r.quote[mese] || 0), 0);

  function somma(lista) {
    const t = { n: lista.length, euro: 0, tl: 0, support: 0 };
    TIPI.forEach((k) => { t[k] = 0; t['e_' + k] = 0; });
    lista.forEach((r) => {
      t[r.g.tipo]++;
      t['e_' + r.g.tipo] += r.g.importo;
      t.euro += r.g.importo;
      if (r.tipo === 'supervisione') t.tl++;
      if (r.tipo === 'support') t.support++;
    });
    return t;
  }

  const num = (n) => (n ? String(n) : '<span class="tenue">0</span>');
  const eur = (n) => (n ? R.euro(n) : '<span class="tenue">–</span>');
  // nelle tabelle larghe: senza ",00" quando l'importo è intero
  const eurBreve = (n) => (!n ? '<span class="tenue">–</span>' : Number.isInteger(Math.round(n * 100) / 100)
    ? n.toLocaleString('it-IT', { useGrouping: 'always', maximumFractionDigits: 0 }) + ' €' : R.euro(n));

  function disegna() {
    if (A.vista !== 'riepilogo') return;
    const sel = $('rie-periodo'), attuale = sel.value;
    sel.innerHTML = periodi().map((p) => '<option value="' + p.id + '">' + p.nome + '</option>').join('');
    sel.value = attuale || 'stagione';
    const p = periodo(), lista = righe(p), tot = somma(lista);
    const ons = righeOnsite(p), totOn = sommaOnsite(ons);
    const futuri = A.eventi.filter((e) => e.data >= DO.oggi() && e.data <= p.a && e.stato === 'da-assegnare').length;
    // assegnati e non ancora confermati: costo previsto e quanti sono già passati (da sistemare)
    const attesa = A.eventi.filter((e) => R.inAttesa(e) && e.data >= p.da && e.data <= p.a);
    const attesaEuro = attesa.reduce((t, e) => { const o = A.operatori.find((x) => x.id === e.operatoreId); return t + (o ? R.gettone(e, o, A.regole).importo : 0); }, 0);
    const attesaPassati = attesa.filter((e) => e.data < DO.oggi()).length;
    const cambi = R.cambiNelPeriodo(A.regole, A.operatori, p.da, p.a);
    const senzaContratto = [...new Set(lista.filter((r) => r.g.senzaContratto).map((r) => r.op.nome))];
    const onsiteSenzaContratto = [...new Set(ons.filter((r) => !r.op.contratto).map((r) => r.op.nome))];

    // per operatore
    const ops = A.operatori.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'it'))
      .map((o) => ({ o, t: somma(lista.filter((r) => r.operatoreId === o.id)), on: sommaOnsite(ons.filter((r) => r.operatoreId === o.id)) }))
      .filter((x) => x.t.n || x.on.giorni || x.o.attivo);
    const tabOp = '<table class="tabella numeri"><thead><tr><th>Operatore</th><th class="sx">Ruolo</th><th class="sx">Contratto</th><th>Diurni</th><th>Notturni</th><th>Maggiorati</th><th>Dimezzati</th><th>di cui <span class="intero">Remote TL</span></th><th>di cui <span class="intero">Remote Support</span></th><th>Totale eventi</th><th>Giorni <span class="intero">on-site</span></th><th><span class="intero">€ on-site</span></th><th>Netto</th></tr></thead><tbody>'
      + ops.map(({ o, t, on }) => '<tr><td><b>' + DO.esc(o.nome) + '</b></td><td class="sx">' + R.nomeRuolo(o.ruolo) + '</td><td class="sx">' + (R.contrattoDel(o, p.a) || '<span class="testo-errore">da indicare</span>') + '</td>'
        + TIPI.map((k) => '<td>' + num(t[k]) + '</td>').join('') + '<td>' + num(t.tl) + '</td><td>' + num(t.support) + '</td><td><b>' + num(t.n) + '</b></td>'
        + '<td>' + num(on.giorni) + '</td><td>' + eur(on.euro) + '</td><td><b>' + eur(t.euro + on.euro) + '</b></td></tr>').join('')
      + '</tbody><tfoot><tr><td>Totale</td><td></td><td></td>' + TIPI.map((k) => '<td>' + tot[k] + '</td>').join('') + '<td>' + tot.tl + '</td><td>' + tot.support + '</td><td>' + tot.n + '</td>'
      + '<td>' + totOn.giorni + '</td><td>' + R.euro(totOn.euro) + '</td><td>' + R.euro(tot.euro + totOn.euro) + '</td></tr></tfoot></table>';

    // per competizione: eventi coperti, da assegnare e annullati a parte
    const nelPeriodo = A.eventi.filter((e) => e.data >= p.da && e.data <= p.a);
    const comps = [...new Set(nelPeriodo.map(comp))].sort((a, b) => a.localeCompare(b, 'it'));
    const onPiva = ons.filter((r) => r.op.contratto === 'P.IVA').reduce((t, r) => t + r.euro, 0), onCoop = ons.filter((r) => r.op.contratto === 'Coop').reduce((t, r) => t + r.euro, 0);
    const tabComp = '<table class="tabella numeri"><thead><tr><th>Competizione / mansione</th><th>Eventi coperti</th><th>Da assegnare</th><th>Annullati</th><th>Netto P.IVA</th><th>Netto Coop</th><th>Totale netto</th></tr></thead><tbody>'
      + comps.map((c) => {
        const qui = lista.filter((r) => comp(r) === c), tutti = nelPeriodo.filter((e) => comp(e) === c);
        const piva = qui.filter((r) => r.op.contratto === 'P.IVA').reduce((s, r) => s + r.g.importo, 0), coop = qui.filter((r) => r.op.contratto === 'Coop').reduce((s, r) => s + r.g.importo, 0);
        return '<tr><td><b>' + DO.esc(c) + '</b>' + (R.compensoCompetizione(c, A.regole) === 'dimezzato' ? ' <span class="tag">Dimezzato</span>' : '') + '</td><td><b>' + num(qui.length) + '</b></td>'
          + '<td>' + num(tutti.filter((e) => e.stato === 'da-assegnare').length) + '</td><td>' + num(tutti.filter((e) => e.stato === 'annullato').length) + '</td>'
          + '<td>' + eur(piva) + '</td><td>' + eur(coop) + '</td><td><b>' + eur(piva + coop) + '</b></td></tr>';
      }).join('')
      + (ons.length ? '<tr><td><b>On-site</b> <span class="tag">giorni-persona</span></td><td><b>' + num(totOn.giorni) + '</b></td><td></td><td></td>'
        + '<td>' + eur(onPiva) + '</td><td>' + eur(onCoop) + '</td><td><b>' + eur(totOn.euro) + '</b></td></tr>' : '')
      + '</tbody><tfoot><tr><td>Totale</td><td>' + (tot.n + totOn.giorni) + '</td><td></td><td></td>'
      + '<td>' + R.euro(lista.filter((r) => r.op.contratto === 'P.IVA').reduce((s, r) => s + r.g.importo, 0) + onPiva) + '</td><td>' + R.euro(lista.filter((r) => r.op.contratto === 'Coop').reduce((s, r) => s + r.g.importo, 0) + onCoop) + '</td><td>' + R.euro(tot.euro + totOn.euro) + '</td></tr></tfoot></table>';

    // per mese (solo sulla stagione): netto di ogni operatore mese per mese
    let tabMese = '';
    if (p.id === 'stagione') {
      const mesi = periodi().slice(1);
      tabMese = '<section class="scheda"><div class="scheda-testa"><h2>Netto per mese</h2></div><div class="tabella-box"><table class="tabella numeri compatta ampia"><thead><tr><th>Operatore</th>'
        + mesi.map((m) => '<th>' + m.nome.slice(0, 3) + ' ' + m.nome.slice(-2) + '</th>').join('') + '<th>Totale</th></tr></thead><tbody>'
        + ops.filter((x) => x.t.n || x.on.giorni).map(({ o, t, on }) => '<tr><td><b>' + DO.esc(o.nome) + '</b></td>' + mesi.map((m) => {
          const qui = lista.filter((r) => r.operatoreId === o.id && r.data >= m.da && r.data <= m.a);
          const suoi = ons.filter((r) => r.operatoreId === o.id);
          return '<td title="' + qui.length + ' eventi">' + eurBreve(qui.reduce((s, r) => s + r.g.importo, 0) + quotaMese(suoi, m.id)) + '</td>';
        }).join('') + '<td><b>' + eurBreve(t.euro + on.euro) + '</b></td></tr>').join('')
        + '</tbody><tfoot><tr><td>Totale</td>' + mesi.map((m) => '<td>' + eurBreve(lista.filter((r) => r.data >= m.da && r.data <= m.a).reduce((s, r) => s + r.g.importo, 0) + quotaMese(ons, m.id)) + '</td>').join('')
        + '<td>' + eurBreve(tot.euro + totOn.euro) + '</td></tr></tfoot></table></div></section>';
    }

    // operatori × competizioni
    const opsAttivi = ops.filter((x) => x.t.n);
    const tabIncrocio = opsAttivi.length ? '<section class="scheda"><div class="scheda-testa"><h2>Eventi per operatore e competizione</h2></div><div class="tabella-box"><table class="tabella numeri compatta ampia"><thead><tr><th>Competizione</th>'
      + opsAttivi.map(({ o }) => '<th>' + DO.esc(o.nome.split(' ')[0]) + ' ' + DO.esc((o.nome.split(' ')[1] || '').slice(0, 1)) + '.</th>').join('') + '<th>Totale</th></tr></thead><tbody>'
      + comps.filter((c) => lista.some((r) => comp(r) === c)).map((c) => '<tr><td><b>' + DO.esc(c) + '</b></td>' + opsAttivi.map(({ o }) =>
        '<td>' + num(lista.filter((r) => r.operatoreId === o.id && comp(r) === c).length) + '</td>').join('')
        + '<td><b>' + lista.filter((r) => comp(r) === c).length + '</b></td></tr>').join('')
      + '</tbody></table></div></section>' : '';

    $('rie-contenuto').innerHTML = '<div class="kpi">'
      + '<div><span>Eventi coperti</span><b>' + tot.n + '</b></div>'
      + '<div><span>di cui Remote TL / Remote Support</span><b>' + tot.tl + ' / ' + tot.support + '</b></div>'
      + '<div><span>Giorni on-site</span><b>' + totOn.giorni + '</b></div>'
      + '<div><span>Netto totale</span><b>' + R.euro(tot.euro + totOn.euro) + '</b></div>'
      + '<div><span>In attesa di conferma</span><b>' + attesa.length + '</b><small>' + R.euro(attesaEuro) + ' previsti'
        + (attesaPassati ? ' · ' + attesaPassati + ' già ' + (attesaPassati === 1 ? 'passato' : 'passati') : '') + '</small></div>'
      + '<div><span>Ancora da assegnare</span><b>' + futuri + '</b></div></div>'
      + (cambi.length ? '<p class="nota">' + cambi.map(DO.esc).join(' · ') + '</p>' : '')
      + (attesaPassati && !A.solaLettura ? '<div class="nota rie-attesa">' + (attesaPassati === 1
        ? '1 evento già passato non è confermato e non conta: se si è svolto, segnalo come confermato qui o dalla finestra dell\'evento.'
        : attesaPassati + ' eventi già passati non sono confermati e non contano: se si sono svolti, segnali come confermati tutti insieme qui o uno per uno dalla finestra dell\'evento.')
        + ' <button type="button" class="bottone" id="rie-conferma-passati">Segna come ' + (attesaPassati === 1 ? 'confermato' : 'confermati i ' + attesaPassati) + '</button></div>' : '')
      + (senzaContratto.length ? '<p class="errore">Contratto non indicato per ' + senzaContratto.map(DO.esc).join(', ') + ': i loro eventi non hanno compenso. Indicalo nella scheda Operatori.</p>' : '')
      + (onsiteSenzaContratto.length ? '<p class="errore">Contratto non indicato per ' + onsiteSenzaContratto.map(DO.esc).join(', ')
        + ': il loro compenso on-site è nel totale ma non nelle colonne P.IVA e Coop. Indicalo nella scheda Operatori.</p>' : '')
      + '<section class="scheda"><div class="scheda-testa"><h2>Per operatore</h2></div><div class="tabella-box">' + tabOp + '</div></section>'
      + '<section class="scheda"><div class="scheda-testa"><h2>Per competizione</h2></div><div class="tabella-box">' + tabComp + '</div></section>'
      + tabMese + tabIncrocio;
  }

  $('rie-periodo').addEventListener('change', disegna);

  // Già passati e non confermati (per esempio importati dal file della stagione senza «SI»): tutti confermati insieme
  $('rie-contenuto').addEventListener('click', async (ev) => {
    const b = ev.target.closest('#rie-conferma-passati');
    if (!b || A.solaLettura) return;
    const p = periodo();
    const passati = A.eventi.filter((e) => R.inAttesa(e) && e.data >= p.da && e.data <= p.a && e.data < DO.oggi());
    if (!passati.length || !confirm('Segnare come confermati ' + (passati.length === 1 ? 'l\'evento già passato' : 'i ' + passati.length + ' eventi già passati')
      + ' ancora in attesa di conferma?\nUsalo se si sono svolti: conteranno nel Riepilogo e nei compensi.')) return;
    b.disabled = true;
    let fatti = 0;
    try {
      for (const e of passati) {
        await DO.dati.aggiornaEvento(e.id, { stato: 'confermato', risposta: '', inviata: true }, 'Confermata dal supervisore (dal Riepilogo)');
        fatti++;
        b.textContent = 'Conferma in corso… ' + fatti + '/' + passati.length;
      }
      DO.avviso(fatti === 1 ? '1 evento segnato come confermato.' : fatti + ' eventi segnati come confermati.', 'ok');
    } catch (err) {
      DO.avviso('Confermati ' + fatti + ' eventi su ' + passati.length + ': ' + err.message, 'errore', 8000);
    }
    disegna();
  });

  // ---------- esportazione in Excel ----------
  let libreria = null;
  function caricaXlsx() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (!libreria) {
      libreria = new Promise((ok, ko) => {
        const s = document.createElement('script');
        s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
        s.onload = () => ok(window.XLSX);
        s.onerror = () => { libreria = null; ko(new Error('Non riesco a caricare la libreria Excel: controlla la connessione.')); };
        document.head.appendChild(s);
      });
    }
    return libreria;
  }
  DO.caricaXlsx = caricaXlsx;

  $('rie-excel').addEventListener('click', async () => {
    let X;
    try { X = await caricaXlsx(); } catch (e) { DO.avviso(e.message, 'errore'); return; }
    const p = periodo(), lista = righe(p).sort((a, b) => a.data.localeCompare(b.data));
    const wb = X.utils.book_new();
    const conv = [['Data', 'Tipo', 'Competizione', 'Round', 'Sport', 'Evento', 'Orario', 'Ritrovo', 'Operatore', 'Ruolo', 'Contratto', 'Stato', 'Gettone', 'Netto', 'Note']]
      .concat(A.eventi.filter((e) => e.data >= p.da && e.data <= p.a).sort((a, b) => a.data.localeCompare(b.data)).map((e) => {
        const o = A.operatori.find((x) => x.id === e.operatoreId);
        const g = R.conta(e) && o ? R.gettone(e, o, A.regole) : null;
        const turno = DO.turnoRemoto(e.tipo);
        return [e.data, R.nomeTipo(e.tipo), R.competizioneDi(e), turno ? '' : e.round, turno ? '' : e.sport, turno ? R.nomeTipo(e.tipo) : e.titolo,
          e.orario, R.convocazione(e, R.regoleDel(A.regole, e.data)), o ? o.nome : '', o ? R.nomeRuolo(o.ruolo) : '', o ? R.contrattoDel(o, e.data) : '', e.stato, g ? g.etichetta : '', g ? g.importo : 0, e.note || ''];
      }));
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(conv), 'Convocazioni');
    const ons = righeOnsite(p);
    if (ons.length) {
      X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['Dal', 'Al', 'Luogo', 'Sport', 'Titolo', 'Operatore', 'Ruolo', 'Contratto', 'Giorni nel periodo', 'Netto nel periodo']]
        .concat(ons.sort((a, b) => a.dep.da.localeCompare(b.dep.da)).map((r) => [r.dep.da, r.dep.a, r.dep.luogo, r.dep.sport, r.dep.titolo || '', r.op.nome, 'On-site ' + r.ruolo,
          r.op.contratto || '', r.giorni, Math.round(r.euro * 100) / 100]))), 'On-site');
    }
    const perOp = [['Operatore', 'Ruolo', 'Contratto', 'Diurni', 'Notturni', 'Maggiorati', 'Dimezzati', 'di cui Remote TL', 'di cui Remote Support', 'Totale eventi', 'Giorni on-site', '€ on-site', 'Netto']];
    A.operatori.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'it')).forEach((o) => {
      const t = somma(lista.filter((r) => r.operatoreId === o.id)), on = sommaOnsite(ons.filter((r) => r.operatoreId === o.id));
      if (t.n || on.giorni) perOp.push([o.nome, R.nomeRuolo(o.ruolo), R.contrattoDel(o, p.a), t.diurno, t.notturno, t.maggiorato, t.dimezzato, t.tl, t.support, t.n, on.giorni, Math.round(on.euro * 100) / 100, Math.round((t.euro + on.euro) * 100) / 100]);
    });
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(perOp), 'Per operatore');
    const perComp = [['Competizione / mansione', 'Eventi coperti', 'Netto P.IVA', 'Netto Coop', 'Totale netto']];
    [...new Set(lista.map(comp))].sort().forEach((c) => {
      const qui = lista.filter((r) => comp(r) === c);
      const piva = qui.filter((r) => r.op.contratto === 'P.IVA').reduce((s, r) => s + r.g.importo, 0), coop = qui.filter((r) => r.op.contratto === 'Coop').reduce((s, r) => s + r.g.importo, 0);
      perComp.push([c, qui.length, piva, coop, piva + coop]);
    });
    if (ons.length) {
      const piva = ons.filter((r) => r.op.contratto === 'P.IVA').reduce((t, r) => t + r.euro, 0), coop = ons.filter((r) => r.op.contratto === 'Coop').reduce((t, r) => t + r.euro, 0);
      perComp.push(['On-site (giorni-persona)', sommaOnsite(ons).giorni, piva, coop, piva + coop]);
    }
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(perComp), 'Per competizione');
    if (p.id === 'stagione') {
      const mesi = periodi().slice(1);
      const perMese = [['Operatore'].concat(mesi.map((m) => m.nome), ['Totale'])];
      A.operatori.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'it')).forEach((o) => {
        const qui = lista.filter((r) => r.operatoreId === o.id), suoi = ons.filter((r) => r.operatoreId === o.id);
        if (qui.length || suoi.length) {
          perMese.push([o.nome].concat(mesi.map((m) => qui.filter((r) => r.data >= m.da && r.data <= m.a).reduce((s, r) => s + r.g.importo, 0) + quotaMese(suoi, m.id)),
            [qui.reduce((s, r) => s + r.g.importo, 0) + sommaOnsite(suoi).euro]));
        }
      });
      X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(perMese), 'Netto per mese');
    }
    X.writeFile(wb, 'Riepilogo_' + p.nome.replace(/[^\w]+/g, '_') + '.xlsx');
  });

  A.registra({ aggiorna: disegna, mostra: (nome) => { if (nome === 'riepilogo') disegna(); } });
})(window.DO);
