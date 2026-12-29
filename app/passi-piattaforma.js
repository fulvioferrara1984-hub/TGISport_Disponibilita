/* Disponibilità Ops — passo degli operatori sulla piattaforma TGI Sport (dalla versione 55).
 * Dopo una scrittura che può cambiare l'esito (conferma, operatore, data, collegamento…) si avvisa lo script unico, che rilegge i dati
 * e aggiorna il passo «Operators assigned» della partita. Qui: quali campi contano e la coda che riunisce gli avvisi ravvicinati.
 * Se un avviso si perde ci pensa il controllo del mattino dello script. Chi avvisa: app/dati-firebase.js.
 * Spec: UnionePiattaforme docs/superpowers/specs/2026-12-29-passo-operatori-automatico-design.md §7 */
(function (DO) {
  'use strict';

  const CAMPI = ['stato', 'operatoreId', 'daSostituire', 'data', 'progettoId'];
  const conta = (campi) => CAMPI.some((k) => k in (campi || {}));

  // invia(ids): la chiamata, i suoi errori non escono mai di qui; attesa: millisecondi dopo l'ultimo id aggiunto (0 = subito);
  // massimo: id per ogni chiamata
  function coda({ invia, attesa, massimo }) {
    const ids = new Set();
    let timer = null;
    const svuota = () => {
      clearTimeout(timer);
      const tutti = Array.from(ids);
      ids.clear();
      for (let i = 0; i < tutti.length; i += massimo) {
        try { Promise.resolve(invia(tutti.slice(i, i + massimo))).catch(() => {}); } catch (e) { /* solo un avviso */ }
      }
    };
    const aggiungi = (...nuovi) => {
      nuovi.filter(Boolean).forEach((id) => ids.add(id));
      if (!ids.size) return;
      if (!attesa) { svuota(); return; }
      clearTimeout(timer);
      timer = setTimeout(svuota, attesa);
    };
    return { aggiungi, svuota };
  }

  DO.passiPiattaforma = { CAMPI, conta, coda };
})(window.DO = window.DO || {});
