// Prove della finestra di blocco (app/comune.js): node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../app/comune.js');
const DO = window.DO;

test('lunedì bloccato da venerdì (N = 3)', () => {
  assert.equal(DO.bloccato('2026-10-12', '2026-10-09', 3), true);
  assert.equal(DO.bloccato('2026-10-13', '2026-10-09', 3), false);
  assert.equal(DO.bloccato('2026-10-12', '2026-10-08', 3), false);
});

test('oggi e i giorni passati sono bloccati', () => {
  assert.equal(DO.bloccato('2026-10-09', '2026-10-09', 3), true);
  assert.equal(DO.bloccato('2026-10-01', '2026-10-09', 3), true);
});

test('N = 0 blocca solo oggi', () => {
  assert.equal(DO.bloccato('2026-10-09', '2026-10-09', 0), true);
  assert.equal(DO.bloccato('2026-10-10', '2026-10-09', 0), false);
});

test('il cambio dell\'ora legale non sposta il conteggio', () => {
  assert.equal(DO.giorniA('2026-10-26', '2026-10-24'), 2);
  assert.equal(DO.giorniA('2026-10-01', '2026-10-09'), -8);
});

test('regole operative predefinite', () => {
  assert.deepEqual(DO.OPERATIVO_PREDEFINITO, { telefono: '', giorniBlocco: 3 });
});

test('tasti della convocazione secondo stato e finestra di blocco (spec §2)', () => {
  const az = (stato, bloccato) => DO.azioniConvocazione(stato, bloccato);
  assert.deepEqual(az('convocato', false), { azioni: ['rifiuta', 'conferma'], spiegazione: false });
  assert.deepEqual(az('convocato', true), { azioni: ['telefona', 'conferma'], spiegazione: true });
  assert.deepEqual(az('confermato', false), { azioni: ['telefona'], spiegazione: false });
  assert.deepEqual(az('confermato', true), { azioni: ['telefona'], spiegazione: false });
  assert.deepEqual(az('rifiutato', false), { azioni: ['riconferma'], spiegazione: false });
  assert.deepEqual(az('rifiutato', true), { azioni: [], spiegazione: false });
  assert.deepEqual(az('annullato', false), { azioni: [], spiegazione: false });
});

test('inizio settimana martedì (scheda Convocazioni)', () => {
  assert.equal(DO.martedi('2026-10-12'), '2026-10-06');   // lunedì → martedì prima
  assert.equal(DO.martedi('2026-10-13'), '2026-10-13');   // martedì → sé stesso
  assert.equal(DO.martedi('2026-10-11'), '2026-10-06');   // domenica
  assert.equal(DO.martedi('2027-01-04'), '2026-12-29');   // a cavallo d'anno
  assert.equal(DO.martedi('2026-10-26'), '2026-10-20');   // dopo il cambio d'ora
});

test('griglia del mese: settimane da lunedì a domenica', () => {
  const ottobre = DO.grigliaMese('2026-10');
  assert.equal(ottobre.length, 5);
  assert.ok(ottobre.every((s) => s.length === 7));
  assert.deepEqual(ottobre[0][0], { data: '2026-09-28', delMese: false });
  assert.deepEqual(ottobre[0][3], { data: '2026-10-01', delMese: true });
  assert.deepEqual(ottobre[4][6], { data: '2026-11-01', delMese: false });
  const marzo = DO.grigliaMese('2026-03');
  assert.deepEqual([marzo.length, marzo[0][0].data, marzo[5][6].data], [6, '2026-02-23', '2026-04-05']);
  const febbraio = DO.grigliaMese('2027-02');
  assert.deepEqual([febbraio.length, febbraio[0][0].data, febbraio[3][6].data], [4, '2027-02-01', '2027-02-28']);
  assert.ok(febbraio.flat().every((g) => g.delMese));
});

test('giorno di riferimento del calendario: oggi se è nella settimana mostrata', () => {
  assert.equal(DO.giornoDiRiferimento('2026-09-29', '2026-10-02'), '2026-10-02');
  assert.equal(DO.giornoDiRiferimento('2026-10-06', '2026-10-02'), '2026-10-06');
  assert.equal(DO.giornoDiRiferimento('2026-09-22', '2026-10-02'), '2026-09-22');
});

test('indirizzo mailto con oggetto e testo', () => {
  assert.equal(DO.mailto('m@x.it', 'Oggetto è', "Ciao Nicolò, l'invito & co\nRiga 2"),
    "mailto:m@x.it?subject=Oggetto%20%C3%A8&body=Ciao%20Nicol%C3%B2%2C%20l'invito%20%26%20co%0D%0ARiga%202");
  assert.equal(DO.mailto('', 'X', 'Y'), 'mailto:?subject=X&body=Y');
});

test('nuova versione del sito pubblicata', () => {
  assert.equal(DO.versioneDa('<script src="app/comune.js?v=23"></script>'), '23');
  assert.equal(DO.versioneDa('<html></html>'), '');
  assert.equal(DO.nuovaVersione('22', '<script src="app/comune.js?v=23"></script>'), true);
  assert.equal(DO.nuovaVersione('22', '<script src="app/comune.js?v=22"></script>'), false);
  assert.equal(DO.nuovaVersione('', '<script src="app/comune.js?v=23"></script>'), false);   // versione attuale sconosciuta
  assert.equal(DO.nuovaVersione('22', 'Errore 404'), false);                                  // pagina non letta bene
});

test('foto di Firestore con soli metadati cambiati', () => {
  const foto = (cambi, daCache) => ({ metadata: { fromCache: daCache }, docChanges: () => new Array(cambi) });
  assert.equal(DO.soloMetadati(foto(0, false), true), true);    // scrittura confermata dal server: niente di nuovo
  assert.equal(DO.soloMetadati(foto(2, false), true), false);   // documenti cambiati
  assert.equal(DO.soloMetadati(foto(0, false), false), false);  // dalla copia sul computer al server
  assert.equal(DO.soloMetadati(foto(0, true), true), false);    // rete persa: di nuovo la copia sul computer
});

test('nomi dei turni remoti', () => {
  assert.deepEqual(['supervisione', 'support', 'partita', undefined].map(DO.mansione), ['Remote TL', 'Remote Support', '', '']);
  assert.deepEqual(['supervisione', 'support', 'partita'].map(DO.turnoRemoto), [true, true, false]);
  assert.deepEqual(['supervisione', 'support', 'partita'].map(DO.nomeTurno), ['Turno Remote TL', 'Turno Remote Support', '']);
  assert.deepEqual(DO.RUOLI, { OP: 'Remote OP', SUP: 'Remote Support', TL: 'Remote TL' });
});

test('tipo di evento valido', () => {
  assert.deepEqual(['partita', 'supervisione', 'support', 'boh', undefined, 'constructor'].map(DO.tipoEvento),
    ['partita', 'supervisione', 'support', 'partita', 'partita', 'partita']);
});


// ---------------------------------------------------------------- accessi in sola visualizzazione
// ingresso unico: supervisore è chi nella piattaforma è admin o ops attivo (staff/{email}), oppure l'admin iniziale
test('chi entra nella dashboard', () => {
  const t = (campi) => DO.tipoAccesso(Object.assign({ email: 'x@y.it', verificata: true, staff: null, adminIniziale: 'capo@tgisport.com', inElenco: false }, campi));
  const staff = (ruolo, attivo = true) => ({ ruolo, attivo });
  assert.equal(t({ staff: staff('admin') }), 'supervisore');
  assert.equal(t({ staff: staff('ops') }), 'supervisore');
  assert.equal(t({ staff: staff('ops'), inElenco: true }), 'supervisore');
  assert.equal(t({ staff: staff('ops', false) }), 'nessuno');
  assert.equal(t({ staff: staff('ops', false), inElenco: true }), 'sola');
  ['marketing', 'commercial', 'viewer'].forEach((ruolo) => {
    assert.equal(t({ staff: staff(ruolo) }), 'nessuno', ruolo);
    assert.equal(t({ staff: staff(ruolo), inElenco: true }), 'sola', ruolo);
  });
  assert.equal(t({ inElenco: true }), 'sola');
  assert.equal(t({}), 'nessuno');
});

test('admin iniziale: supervisore anche senza documento nello staff', () => {
  const t = (campi) => DO.tipoAccesso(Object.assign({ email: 'capo@tgisport.com', verificata: true, staff: null, adminIniziale: 'capo@tgisport.com', inElenco: false }, campi));
  assert.equal(t({}), 'supervisore');
  assert.equal(t({ email: 'Capo@TGIsport.com ' }), 'supervisore');
  assert.equal(t({ staff: { ruolo: 'viewer', attivo: false } }), 'supervisore');   // come nelle regole
});

test('indirizzo non confermato: non entra nessuno', () => {
  const t = (campi) => DO.tipoAccesso(Object.assign({ email: 'x@y.it', verificata: false, staff: null, adminIniziale: 'capo@tgisport.com', inElenco: false }, campi));
  assert.equal(t({ email: 'capo@tgisport.com' }), 'nessuno');
  assert.equal(t({ staff: { ruolo: 'admin', attivo: true } }), 'nessuno');
  assert.equal(t({ inElenco: true }), 'nessuno');
});

test('sotto la piattaforma solo dentro /availability/', () => {
  ['/availability/', '/availability/index.html'].forEach((p) => assert.equal(DO.sottoPiattaforma(p), true, p));
  ['/', '/TGISport_Disponibilita/admin.html', '/admin.html', '/x/availability/', '/availability-vecchia/', undefined].forEach((p) => assert.equal(DO.sottoPiattaforma(p), false, String(p)));
});

test('indirizzi: dalla piattaforma i link degli operatori portano sempre al loro sito', () => {
  const SITO = 'https://fulvioferrara1984-hub.github.io/TGISport_Disponibilita/';
  const prima = DO.CONFIG.SITO;
  DO.CONFIG.SITO = SITO;
  try {
    ['https://tgi-availability.web.app/availability/', 'https://tgi-availability.web.app/availability/#riepilogo', 'https://tgi-availability.web.app/availability/index.html?versione=1#x'].forEach((href) =>
      assert.deepEqual(DO.indirizzi(href), { operatori: SITO + 'index.html', admin: SITO + 'admin.html', dashboard: 'https://tgi-availability.web.app/availability/' }, href));
    // altrove le pagine sono una accanto all'altra, come sempre
    assert.deepEqual(DO.indirizzi(SITO + 'admin.html#aggiornamenti'), { operatori: SITO + 'index.html', admin: SITO + 'admin.html', dashboard: SITO + 'admin.html' });
    assert.deepEqual(DO.indirizzi('http://localhost:8765/admin.html'), { operatori: 'http://localhost:8765/index.html', admin: 'http://localhost:8765/admin.html', dashboard: 'http://localhost:8765/admin.html' });
  } finally { DO.CONFIG.SITO = prima; }
});

test('controlli dell\'elenco in sola visualizzazione', () => {
  const c = (email, elenco = ['anna@x.it']) => DO.controllaVisualizzatore(email, elenco);
  assert.deepEqual(c(' Mario.Rossi@TGIsport.com '), { email: 'mario.rossi@tgisport.com' });
  assert.deepEqual(c('mario'), { errore: 'Scrivi un\'email valida.' });
  assert.deepEqual(c(''), { errore: 'Scrivi un\'email valida.' });
  assert.deepEqual(c('Anna@X.it'), { errore: 'È già nell\'elenco.' });
  assert.equal(DO.normalizzaEmail(' A@B.IT '), 'a@b.it');
});

test('invito in sola visualizzazione', () => {
  const u = DO.invitoVisualizzatore('mario.rossi@tgisport.com', 'https://x.github.io/sito/admin.html');
  assert.ok(u.startsWith('mailto:mario.rossi@tgisport.com?subject='));
  const testo = decodeURIComponent(u);
  ['TGI Sport · accesso alla dashboard in sola visualizzazione', 'Convocazioni, Riepilogo, Operatori', 'https://x.github.io/sito/admin.html',
    '"Crea account" con questa email (mario.rossi@tgisport.com)', 'entra con la tua password'].forEach((x) => assert.ok(testo.includes(x), x));
});

// ---------------------------------------------------------------- piccoli miglioramenti
test('testo del blocco', () => {
  assert.equal(DO.testoBlocco(0), 'È il giorno dell\'evento: per rinunciare chiama il supervisore.');
  assert.equal(DO.testoBlocco(1), 'Manca 1 giorno o meno: per rinunciare chiama il supervisore.');
  assert.equal(DO.testoBlocco(3), 'Mancano 3 giorni o meno: per rinunciare chiama il supervisore.');
});

test('giorni da compilare in una richiesta: come la pagina operatori, senza i giorni bloccati', () => {
  // oggi venerdì 9, blocco 3: bloccati fino a lunedì 12 compreso
  assert.deepEqual(DO.giorniDaCompilare('2026-10-08', '2026-10-15', '2026-10-09', '2026-12-31', 3), ['2026-10-13', '2026-10-14', '2026-10-15']);
  assert.deepEqual(DO.giorniDaCompilare('2026-10-10', '2026-10-12', '2026-10-09', '2026-12-31', 3), []);
  assert.deepEqual(DO.giorniDaCompilare('2026-12-30', '2027-01-03', '2026-10-09', '2026-12-31', 3), ['2026-12-30', '2026-12-31']);
});

test('numero di reperibilità valido', () => {
  ['', '+39 333 000 0000', '02/1234567', '(06) 123-4567'].forEach((t) => assert.equal(DO.telefonoValido(t), true, t));
  ['ciao', '123', '+39 333 abc', '<script>'].forEach((t) => assert.equal(DO.telefonoValido(t), false, t));
});

test('email con la barra non è valida', () => {
  assert.deepEqual(DO.controllaVisualizzatore('mario/rossi@x.it', []), { errore: 'Scrivi un\'email valida.' });
});

test('martedì della settimana col cambio d\'ora di marzo', () => {
  // domenica 29 marzo 2026 si passa all'ora legale: la settimana resta da martedì 24 a lunedì 30
  ['2026-03-24', '2026-03-28', '2026-03-29', '2026-03-30'].forEach((d) => assert.equal(DO.martedi(d), '2026-03-24', d));
  assert.equal(DO.martedi('2026-03-31'), '2026-03-31');
});


test('script delle email non aggiornato: messaggio chiaro', async () => {
  const prima = global.fetch;
  DO.CONFIG.EMAIL_URL = 'https://script.example/exec';
  global.fetch = async () => ({ text: async () => JSON.stringify({ ok: false, errore: 'Operazione non consentita.' }) });
  try {
    await assert.rejects(DO.inviaEmail('azioneNuova', {}), /Script delle email da aggiornare \(vedi README\)\./);
    global.fetch = async () => ({ text: async () => JSON.stringify({ ok: false, errore: 'Accesso non consentito.' }) });
    await assert.rejects(DO.inviaEmail('emailRichiesta', {}), /^Error: Accesso non consentito\.$/);
  } finally { global.fetch = prima; delete DO.CONFIG.EMAIL_URL; }
});

test('nome del mese con la maiuscola (un solo elenco dei mesi)', () => {
  assert.equal(DO.nomeMese(0), 'Gennaio');
  assert.equal(DO.nomeMese(11), 'Dicembre');
});

test('avvisi: dentro lo schermo intero solo se è ancora visibile (uscita forzata col calendario a schermo intero)', () => {
  const nodo = () => ({ figli: [], parentNode: null, hidden: false, setAttribute() {}, appendChild(x) { x.parentNode = this; this.figli.push(x); return x; }, remove() {} });
  const body = nodo(), cal = nodo();
  let box = null;
  global.document = { body, fullscreenElement: cal, querySelector: (s) => (s === '.avvisi' ? box : null), createElement: () => { const n = nodo(); if (!box) box = n; return n; } };
  try {
    DO.avviso('a schermo intero', 'ok', 1);
    assert.equal(box.parentNode, cal);
    cal.hidden = true;   // calendario chiuso, il browser non è ancora uscito dallo schermo intero
    DO.avviso('Questa email non ha accesso.', 'errore', 1);
    assert.equal(box.parentNode, body);
  } finally { delete global.document; }
});

test('turni sovrapposti dello stesso giorno, anche oltre la mezzanotte', () => {
  const t = (data, inizio, fine) => ({ data, inizio, fine });
  assert.equal(DO.orariSovrapposti(t('2026-10-17', '11:00', '17:00'), t('2026-10-17', '14:00', '20:00')), true);
  assert.equal(DO.orariSovrapposti(t('2026-10-17', '11:00', '14:00'), t('2026-10-17', '14:00', '20:00')), false);
  assert.equal(DO.orariSovrapposti(t('2026-10-17', '11:00', '17:00'), t('2026-10-18', '11:00', '17:00')), false);
  assert.equal(DO.orariSovrapposti(t('2026-10-17', '20:00', '00:30'), t('2026-10-17', '23:00', '23:30')), true);
  // senza fine conta il solo inizio
  assert.equal(DO.orariSovrapposti(t('2026-10-17', '10:00', ''), t('2026-10-17', '09:00', '12:00')), true);
  assert.equal(DO.orariSovrapposti(t('2026-10-17', '13:00', ''), t('2026-10-17', '09:00', '12:00')), false);
});

test('ritrovo del giorno prima: partite notturne', () => {
  assert.equal(DO.ritrovoDelGiornoPrima('02:00', '22:00'), true);
  assert.equal(DO.ritrovoDelGiornoPrima('2:00', '22:00'), true);
  assert.equal(DO.ritrovoDelGiornoPrima('20:45', '16:45'), false);
  assert.equal(DO.ritrovoDelGiornoPrima('02:00', '02:00'), false);
  assert.equal(DO.ritrovoDelGiornoPrima('', '22:00'), false);      // turno remoto: nessun orario della partita
  assert.equal(DO.ritrovoDelGiornoPrima('02:00', ''), false);
  assert.equal(DO.ritrovoDelGiornoPrima('20:45', '21:00'), false); // scritto per errore dopo il calcio d'inizio
  assert.equal(DO.ritrovoDelGiornoPrima('06:00', '18:00'), true);  // 12 ore prima: ancora la sera prima
  assert.equal(DO.ritrovoDelGiornoPrima('06:00', '17:59'), false);
  assert.equal(DO.giornoRitrovo('2026-11-21', '02:00', '22:00'), '2026-11-20');
  assert.equal(DO.giornoRitrovo('2026-11-21', '20:45', '16:45'), '2026-11-21');
  assert.equal(DO.giornoRitrovo('2026-12-01', '01:00', '21:00'), '2026-11-30');
  assert.equal(DO.giornoRitrovo('2027-01-01', '00:30', '20:30'), '2026-12-31');
});

test('orari con i secondi: non validi, come nelle regole (R.minuti)', () => {
  assert.equal(DO.ritrovoDelGiornoPrima('02:00', '22:00:00'), false);
  assert.equal(DO.momentoRitrovo('2026-11-21', '02:00', '22:00:00'), '2026-11-21');
  assert.equal(DO.orariSovrapposti({ data: '2026-11-20', inizio: '22:00:00', fine: '' }, { data: '2026-11-20', inizio: '21:00', fine: '23:00' }), false);
});

test('ritrovo scritto con il suo giorno', () => {
  assert.equal(DO.ritrovoConGiorno('2026-11-21', '02:00', '22:00'), 'ven 20 alle 22:00');
  assert.equal(DO.ritrovoConGiorno('2026-11-21', '20:45', '16:45'), '16:45');
  assert.equal(DO.ritrovoConGiorno('2026-11-21', '', '10:00'), '10:00');
  assert.equal(DO.ritrovoConGiorno('2026-11-21', '02:00', ''), '');
});

test('momento del ritrovo, per ordinare', () => {
  assert.equal(DO.momentoRitrovo('2026-11-21', '02:00', '22:00'), '2026-11-20T22:00');
  assert.equal(DO.momentoRitrovo('2026-11-21', '20:45', '9:30'), '2026-11-21T09:30');
  assert.equal(DO.momentoRitrovo('2026-11-21', '', ''), '2026-11-21');
  assert.ok(DO.momentoRitrovo('2026-11-21', '02:00', '22:00') < DO.momentoRitrovo('2026-11-21', '18:00', '14:00'));
});

test('turni sovrapposti a cavallo della mezzanotte, tra giorni diversi', () => {
  const t = (data, inizio, fine) => ({ data, inizio, fine });
  const notte = t('2026-11-20', '22:00', '04:00');                 // partita di sabato alle 02:00
  assert.equal(DO.orariSovrapposti(notte, t('2026-11-20', '21:00', '23:30')), true);
  assert.equal(DO.orariSovrapposti(notte, t('2026-11-21', '22:00', '23:00')), false);
  assert.equal(DO.orariSovrapposti(notte, t('2026-11-21', '03:00', '05:00')), true);
  assert.equal(DO.orariSovrapposti(t('2026-11-21', '03:00', '05:00'), notte), true);
});

test('celle del mese per la vista mensile degli operatori', () => {
  const stati = { '2026-10-16': { s: 'P', n: 'dalle 18' }, '2026-10-20': { s: 'D', n: '' } };
  const celle = DO.celleMese('2026-10', {
    oggi: '2026-10-12',
    valore: (d) => stati[d] || { s: '', n: '' },
    modificabile: (d) => d >= '2026-10-16' && d <= '2026-10-31',
    bloccato: (d) => d >= '2026-10-12' && d < '2026-10-16',
    richiesto: (d) => d === '2026-10-21',
    convocato: (d) => d === '2026-10-17',
    onsite: (d) => (d === '2026-10-24' ? { luogo: 'Roma' } : null),
    modificato: (d) => d === '2026-10-20',
  });
  // ottobre 2026 inizia di giovedì: la griglia parte da lunedì 28 settembre, 5 settimane
  assert.equal(celle.length, 35);
  assert.deepEqual([celle[0].data, celle[0].delMese, celle[3].data, celle[3].num], ['2026-09-28', false, '2026-10-01', 1]);
  const c = (d) => celle.find((x) => x.data === d);
  assert.deepEqual(c('2026-10-16'), { data: '2026-10-16', num: 16, delMese: true, s: 'P', nota: 'dalle 18', oggi: false, modificabile: true, bloccato: false,
    richiesto: false, convocato: false, onsite: null, modificato: false });
  assert.deepEqual([c('2026-10-12').oggi, c('2026-10-12').bloccato, c('2026-10-12').modificabile], [true, true, false]);
  assert.deepEqual([c('2026-10-20').modificato, c('2026-10-21').richiesto, c('2026-10-17').convocato, c('2026-10-24').onsite], [true, true, true, { luogo: 'Roma' }]);
});

test('finestra del sito: senza <dialog> si usano confirm e prompt del sistema', async () => {
  const nodo = () => ({ id: '', className: '', innerHTML: '', appendChild() {}, setAttribute() {} });
  const chiamate = [];
  global.document = { body: nodo(), getElementById: () => null, createElement: () => nodo() };
  global.confirm = (t) => { chiamate.push('confirm ' + t); return true; };
  global.prompt = (t) => { chiamate.push('prompt ' + t); return ' ho un impegno '; };
  try {
    assert.equal(await DO.chiedi({ titolo: 'Uscire?', testo: 'Hai modifiche non inviate.' }), true);
    assert.equal(await DO.chiedi({ titolo: 'Non puoi partecipare?', campo: { etichetta: 'Perché' } }), 'ho un impegno');
    assert.deepEqual(chiamate, ['confirm Uscire?\n\nHai modifiche non inviate.', 'prompt Non puoi partecipare?\n\nPerché']);
  } finally { delete global.document; delete global.confirm; delete global.prompt; }
});
