// Prove di chi avvisare quando si annulla, del ripristino e dei testi (app/annullamenti.js): node --test test/*.test.js
// Spec: UnionePiattaforme docs/superpowers/specs/2026-12-18-email-annullamento-operatori-design.md
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../app/comune.js');
require('../app/regole.js');
require('../app/annullamenti.js');
const DO = window.DO;
const A = DO.annullamenti;

const REGOLE = DO.regole.complete({ competizioni: [{ nome: 'Serie A', sport: 'Calcio', prima: 2, dopo: 2 }] });
// ritrovo 18:45 (KO 20:45, 2 ore prima)
const conv = (c) => Object.assign({ id: 'c1', tipo: 'partita', competizione: 'Serie A', data: '2026-12-20', orario: '20:45', convocazione: '',
  operatoreId: 'm', inviata: true, stato: 'confermato' }, c);

test('avvisaConvocazione', () => {
  assert.equal(A.avvisaConvocazione(conv(), REGOLE, '2026-12-18', '10:00'), true);
  assert.equal(A.avvisaConvocazione(conv({ stato: 'convocato' }), REGOLE, '2026-12-18', '10:00'), true);
  assert.equal(A.avvisaConvocazione(conv(), REGOLE, '2026-12-20', '18:00'), true); // oggi, ritrovo non ancora passato
  assert.equal(A.avvisaConvocazione(conv(), REGOLE, '2026-12-20', '19:00'), false); // già iniziato
  assert.equal(A.avvisaConvocazione(conv({ stato: 'rifiutato' }), REGOLE, '2026-12-18', '10:00'), false);
  assert.equal(A.avvisaConvocazione(conv({ stato: 'assegnato', inviata: false }), REGOLE, '2026-12-18', '10:00'), false);
  assert.equal(A.avvisaConvocazione(conv({ operatoreId: '' }), REGOLE, '2026-12-18', '10:00'), false);
  assert.equal(A.avvisaConvocazione(conv({ tipo: 'supervisione', competizione: '', orario: '', convocazione: '10:00' }), REGOLE, '2026-12-20', '11:00'), false);
  // notturna: KO 02:00 del 20, ritrovo 22:00 del 19
  assert.equal(A.avvisaConvocazione(conv({ orario: '02:00', convocazione: '22:00' }), REGOLE, '2026-12-19', '21:00'), true);
  assert.equal(A.avvisaConvocazione(conv({ orario: '02:00', convocazione: '22:00' }), REGOLE, '2026-12-19', '23:00'), false);
});

test('ripristino', () => {
  assert.deepEqual(A.ripristino(conv({ operatoreId: '' }), REGOLE, '2026-12-18', '10:00'), { stato: 'da-assegnare' });
  assert.deepEqual(A.ripristino(conv({ inviata: false }), REGOLE, '2026-12-18', '10:00'), { stato: 'assegnato' });
  assert.deepEqual(A.ripristino(conv(), REGOLE, '2026-12-18', '10:00'), { stato: 'assegnato', inviata: false, risposta: '', rispostaIl: '' });
  assert.deepEqual(A.ripristino(conv(), REGOLE, '2026-12-21', '10:00'), { stato: 'convocato' });
});

test('avvisaOnsite', () => {
  const d = (c) => Object.assign({ stato: 'chiusa', da: '2026-12-18', a: '2026-12-19', accettatiTL: [], accettatiOP: ['b'] }, c);
  assert.equal(A.avvisaOnsite(d(), '2026-12-18'), true);
  assert.equal(A.avvisaOnsite(d({ accettatiOP: [], accettatiTL: ['m'] }), '2026-12-18'), true);
  assert.equal(A.avvisaOnsite(d({ accettatiOP: [] }), '2026-12-18'), false);
  assert.equal(A.avvisaOnsite(d(), '2026-12-19'), false);
  assert.equal(A.avvisaOnsite(d({ stato: 'annullata' }), '2026-12-18'), false);
  assert.equal(A.avvisaOnsite(d({ accettatiOP: undefined, accettatiTL: undefined }), '2026-12-18'), false);
});

test('confermaConvocazione e confermaOnsite', () => {
  const mario = { nome: 'Mario Rossi', email: 'm@x.it' };
  assert.equal(A.confermaConvocazione('Roma – Lazio', conv(), mario, true),
    'Annullare "Roma – Lazio"? Non conterà più nei riepiloghi; Mario Rossi lo vedrà annullato e riceverà un\'email.');
  assert.equal(A.confermaConvocazione('Roma – Lazio', conv(), { nome: 'Mario Rossi', email: '' }, true),
    'Annullare "Roma – Lazio"? Non conterà più nei riepiloghi; Mario Rossi lo vedrà annullato. Non ha un\'email: avvisalo tu.');
  assert.equal(A.confermaConvocazione('Roma – Lazio', conv(), mario, false),
    'Annullare "Roma – Lazio"? Non conterà più nei riepiloghi e l\'operatore lo vedrà come annullato.');
  assert.equal(A.confermaConvocazione('Roma – Lazio', conv(), null, true),
    'Annullare "Roma – Lazio"? Non conterà più nei riepiloghi e l\'operatore lo vedrà come annullato.');
  assert.equal(A.confermaConvocazione('Roma – Lazio', conv({ inviata: false }), null, false), 'Annullare "Roma – Lazio"? Non conterà più nei riepiloghi.');
  assert.equal(A.confermaOnsite(true), 'Annullare il deployment? È definitivo: chi ha accettato lo vedrà annullato, riceverà un\'email e i giorni tornano liberi.');
  assert.equal(A.confermaOnsite(false), 'Annullare il deployment? È definitivo: chi ha accettato lo vedrà annullato e i giorni tornano liberi.');
});

test('esitoEmail', () => {
  assert.deepEqual(A.esitoEmail({ email: 1, nonInviate: [] }, 'evento', 'Mario Rossi'), { testo: 'Email di annullamento inviata a Mario Rossi.', tipo: 'ok', durata: 6000 });
  assert.deepEqual(A.esitoEmail({ email: 0, nonInviate: ['Mario Rossi'] }, 'evento', 'Mario Rossi'),
    { testo: 'Email di annullamento non partita per Mario Rossi: avvisalo tu.', tipo: 'errore', durata: 8000 });
  assert.deepEqual(A.esitoEmail({ email: 0, nonInviate: [] }, 'evento', 'Mario Rossi'),
    { testo: 'Nessuna email inviata: la convocazione non risulta più annullata.', tipo: 'ok', durata: 6000 });
  assert.deepEqual(A.esitoEmail({ email: 2, nonInviate: [] }, 'onsite'), { testo: 'Email di annullamento inviata a 2 operatori.', tipo: 'ok', durata: 6000 });
  assert.equal(A.esitoEmail({ email: 1, nonInviate: [] }, 'onsite').testo, 'Email di annullamento inviata a 1 operatore.');
  assert.deepEqual(A.esitoEmail({ email: 1, nonInviate: ['Luca Bianchi'] }, 'onsite'),
    { testo: 'Email di annullamento inviata a 1 operatore. Non partita per: Luca Bianchi.', tipo: 'errore', durata: 8000 });
  assert.deepEqual(A.esitoEmail({ email: 0, nonInviate: ['A', 'B'] }, 'onsite'),
    { testo: 'Email di annullamento non partita per: A, B. Avvisali tu.', tipo: 'errore', durata: 8000 });
  assert.deepEqual(A.esitoEmail({ email: 0, nonInviate: [] }, 'onsite'),
    { testo: 'Nessuna email inviata: il deployment non risulta più annullato.', tipo: 'ok', durata: 6000 });
  // risposta ripetuta dalla cache dello script: stesso esito
  assert.equal(A.esitoEmail({ email: 1, nonInviate: [], ripetuto: true }, 'evento', 'Mario Rossi').testo, 'Email di annullamento inviata a Mario Rossi.');
});

test('erroreEmail', () => {
  assert.equal(A.erroreEmail(new Error('Connessione non riuscita.'), 'evento'),
    'Evento annullato, ma l\'email non è partita: Connessione non riuscita. Avvisa tu l\'operatore.');
  assert.equal(A.erroreEmail(new Error('Connessione non riuscita.'), 'onsite'),
    'Deployment annullato, ma l\'email non è partita: Connessione non riuscita. Avvisa tu gli operatori.');
  assert.equal(A.erroreEmail(new Error('Quota finita'), 'evento'), 'Evento annullato, ma l\'email non è partita: Quota finita. Avvisa tu l\'operatore.');
});

test('manda: chiama subito lo script e poi avvisa', async () => {
  const chiamate = [], avvisi = [];
  DO.admin = { linkSito: () => 'https://x/' };
  DO.avviso = (testo, tipo, durata) => avvisi.push([testo, tipo, durata]);
  DO.dati = { avvisaAnnullamento: (...a) => { chiamate.push(a); return Promise.resolve({ email: 1, nonInviate: [] }); } };
  const p = A.manda('evento', 'c1', 'Mario Rossi');
  assert.deepEqual(chiamate, [['evento', 'c1', 'https://x/']]);
  await p;
  assert.deepEqual(avvisi, [['Email di annullamento inviata a Mario Rossi.', 'ok', 6000]]);
});

test('manda: script non ancora pubblicato → avviso d\'errore, nessuna eccezione', async () => {
  const avvisi = [];
  DO.admin = { linkSito: () => 'https://x/' };
  DO.avviso = (testo, tipo, durata) => avvisi.push([testo, tipo, durata]);
  DO.dati = { avvisaAnnullamento: () => Promise.reject(new Error('Script delle email da aggiornare (vedi README).')) };
  await A.manda('evento', 'c1', 'Mario Rossi');
  assert.deepEqual(avvisi, [['Evento annullato, ma l\'email non è partita: Script delle email da aggiornare (vedi README). Avvisa tu l\'operatore.', 'errore', 8000]]);
});

test('azioneAnnullo: la direzione è quella del pulsante, e si ferma se lo stato è cambiato a finestra aperta', () => {
  assert.equal(A.azioneAnnullo(conv(), conv()), 'annulla');
  assert.equal(A.azioneAnnullo(conv(), conv({ stato: 'rifiutato' })), 'annulla'); // l'operatore risponde: si annulla lo stesso
  assert.equal(A.azioneAnnullo(conv({ stato: 'annullato' }), conv({ stato: 'annullato' })), 'ripristina');
  // un altro supervisore ha annullato, o un secondo clic mentre si salvava: il pulsante dice ancora «Annulla evento»
  assert.equal(A.azioneAnnullo(conv(), conv({ stato: 'annullato' })), '');
  // ripristinato nel frattempo: il pulsante dice ancora «Ripristina evento»
  assert.equal(A.azioneAnnullo(conv({ stato: 'annullato' }), conv({ stato: 'assegnato' })), '');
});

// minori della revisione finale (v52)
test('esitoEmail: un solo operatore on-site non raggiunto → «Avvisalo tu»', () => {
  assert.deepEqual(A.esitoEmail({ email: 0, nonInviate: ['Luca Bianchi'] }, 'onsite'),
    { testo: 'Email di annullamento non partita per: Luca Bianchi. Avvisalo tu.', tipo: 'errore', durata: 8000 });
  assert.equal(A.esitoEmail({ email: 0, nonInviate: ['A', 'B'] }, 'onsite').testo, 'Email di annullamento non partita per: A, B. Avvisali tu.');
});

test('esitoEmail: partita con la scheda non letta dallo script → il nome che la dashboard conosce, non l\'ID', () => {
  assert.equal(A.esitoEmail({ email: 0, nonInviate: ['kX3a9'] }, 'evento', 'Mario Rossi').testo,
    'Email di annullamento non partita per Mario Rossi: avvisalo tu.');
  assert.equal(A.esitoEmail({ email: 0, nonInviate: ['kX3a9'] }, 'evento', '').testo,
    'Email di annullamento non partita per kX3a9: avvisalo tu.');
});
