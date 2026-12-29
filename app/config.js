/* Disponibilità Ops — configurazione del sito (vedi README).
 * Senza FIREBASE il sito parte in modalità demo, con dati di prova salvati solo nel browser.
 * Questi valori non sono segreti: la protezione dei dati sta nelle regole di Firestore. */
window.DO_CONFIG = {
  // Firebase → Impostazioni progetto → Le tue app → App web → firebaseConfig
  FIREBASE: {
    apiKey: 'AIzaSyAV-tZ8QI24bct6xzWV_2d6xV0FJL0H1O0',
    authDomain: 'tgi-availability.firebaseapp.com',
    projectId: 'tgi-availability',
    storageBucket: 'tgi-availability.firebasestorage.app',
    messagingSenderId: '761667025796',
    appId: '1:761667025796:web:c2e3c06389fec6a63f7bd1',
  },
  // supervisori: gli admin e gli ops attivi della piattaforma TGI Sport (Settings → Users), come nelle regole di Firestore.
  // L'admin iniziale entra anche senza essere in quell'elenco
  ADMIN_INIZIALE: 'fferrara@tgisport.com',
  // sito degli operatori: la dashboard si apre anche dalla piattaforma, i link nelle email portano sempre qui
  SITO: 'https://fulvioferrara1984-hub.github.io/TGISport_Disponibilita/',
  // app web di Google Apps Script che spedisce le email (backend/Codice.gs)
  EMAIL_URL: 'https://script.google.com/macros/s/AKfycbxs_SZqLk8OiIkxqxgXOkK7MVrNMDEBHRTXeSszl-4UiwUYG2lsVupwlUcwP4fsPyM-/exec',
  // solo per le prove in locale con l'emulatore di Firebase
  EMULATORI: false,
};
