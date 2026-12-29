/* Disponibilità Ops — la dashboard dei supervisori sta sotto la piattaforma: dal vecchio indirizzo si va al nuovo, con lo stesso #.
 * Primo script di admin.html: altrove (piattaforma, prove in locale) non fa niente. Per tornare indietro basta toglierlo da lì. */
(function (DO) {
  const VECCHIO = 'fulvioferrara1984-hub.github.io', NUOVO = 'https://tgi-availability.web.app/availability/';
  // app «supervisori»: la pagina degli operatori (app «operatori»), sullo stesso indirizzo, non si tocca
  const DATI = 'firestore/supervisori/tgi-availability/main';
  const DEI_SUPERVISORI = /^firebase:.+:supervisori$|firestore\/supervisori\/tgi-availability\//;
  const ATTESA = 2000;   // la dashboard aperta in un'altra scheda può tenere occupato l'archivio

  const nuovoIndirizzo = ({ hostname, hash }) => (hostname === VECCHIO ? NUOVO + (hash || '') : null);

  // prima di andare via: qui non deve restare né la copia dei dati né un accesso che nessuno chiuderebbe più. Non fallisce mai
  const prova = (f) => new Promise((fatto) => { try { f(fatto); } catch { fatto(); /* dati del sito bloccati dal browser */ } });
  const togliDati = () => prova((fatto) => {
    const r = window.indexedDB.deleteDatabase(DATI);
    r.onsuccess = r.onerror = () => fatto();   // se è occupato si aspetta, fino ad ATTESA
  });
  const togliAccesso = () => prova((fatto) => {
    const r = window.indexedDB.open('firebaseLocalStorageDb');
    r.onupgradeneeded = () => r.transaction.abort();   // mai entrato da qui: l'archivio non va creato, vuoto fermerebbe Firebase
    r.onerror = () => fatto();
    r.onsuccess = () => {
      const db = r.result, fine = () => { db.close(); fatto(); };
      try {
        const t = db.transaction('firebaseLocalStorage', 'readwrite'), voci = t.objectStore('firebaseLocalStorage'), chiavi = voci.getAllKeys();
        chiavi.onsuccess = () => chiavi.result.filter((k) => DEI_SUPERVISORI.test(k)).forEach((k) => voci.delete(k));
        t.oncomplete = t.onerror = t.onabort = fine;
      } catch { fine(); }
    };
  });
  const togliVoci = (quale) => prova((fatto) => {
    const m = window[quale];
    Array.from({ length: m.length }, (_, i) => m.key(i)).filter((k) => DEI_SUPERVISORI.test(k)).forEach((k) => m.removeItem(k));
    fatto();
  });

  DO.nuovoIndirizzo = nuovoIndirizzo;
  const dove = nuovoIndirizzo(location);
  if (!dove) return;
  window.stop();   // il resto della pagina non parte: riaprirebbe l'archivio da cancellare
  const pulita = Promise.all([togliDati(), togliAccesso(), togliVoci('localStorage'), togliVoci('sessionStorage')]);
  Promise.race([pulita, new Promise((f) => setTimeout(f, ATTESA))]).then(() => location.replace(dove));
})(window.DO = window.DO || {});
