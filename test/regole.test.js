// Prove dei calcoli di turno (app/regole.js): node --test test/
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../app/comune.js');
require('../app/onsite.js');
require('../app/regole.js');
const R = window.DO.regole;

const regole = R.complete({
  competizioni: [
    { nome: 'Serie A', prima: 4, dopo: 2 },
    { nome: 'Champions League', uefa: true, prima: 1, dopo: 2 },
    { nome: 'Ligue 1', prima: 1, dopo: null },
  ],
});
const turno = (e) => [R.convocazione(e, regole), R.fine(e, regole)];
// competizioni vere, senza le righe fisse delle mansioni (Remote TL, Remote Support) che stanno in cima
const normali = (r) => r.competizioni.filter((c) => !c.mansione);

test('ritrovo e fine per competizione', () => {
  assert.deepEqual(turno({ competizione: 'Serie A', orario: '20:45' }), ['16:45', '22:45']);
  assert.deepEqual(turno({ competizione: 'Champions League', orario: '21:00' }), ['20:00', '23:00']);
});

test('un solo campo compilato: l\'altro usa il valore generale', () => {
  assert.deepEqual(turno({ competizione: 'Ligue 1', orario: '20:45' }), ['19:45', '22:45']);
});

test('competizione sconosciuta usa i valori generali', () => {
  assert.deepEqual(turno({ competizione: 'X', orario: '15:00' }), ['11:00', '17:00']);
});

test('valori scritti a mano vincono', () => {
  assert.deepEqual(turno({ competizione: 'Serie A', orario: '20:45', convocazione: '18:00', fine: '23:30' }), ['18:00', '23:30']);
});

test('supervisione: durata predefinita dal ritrovo', () => {
  const sup = { tipo: 'supervisione', competizione: 'Champions League', convocazione: '10:00' };
  assert.equal(R.fine(sup, regole), '16:00');
  assert.deepEqual(R.intervallo(sup, regole), { inizio: 600, fine: 960 });
  assert.equal(R.fine(Object.assign({}, sup, { fine: '13:00' }), regole), '13:00');
});

test('supervisione importata: ritrovo dall\'anticipo generale, non dalla competizione', () => {
  assert.deepEqual(turno({ tipo: 'supervisione', competizione: 'Champions League', orario: '18:00' }), ['14:00', '20:00']);
});

test('fine oltre la mezzanotte: nel confronto passa al giorno dopo', () => {
  const tardi = { competizione: 'Serie A', orario: '22:45' };
  assert.equal(R.fine(tardi, regole), '00:45');
  assert.equal(R.intervallo(tardi, regole).fine, 1440 + 45);
});

test('sovrapposti', () => {
  const p = (orario, data = '2026-10-17') => ({ competizione: 'Serie A', orario, data });
  assert.equal(R.sovrapposti(p('15:00'), p('20:45'), regole), true);
  assert.equal(R.sovrapposti(p('12:30'), p('20:45'), regole), false);
  assert.equal(R.sovrapposti(p('15:00'), p('20:45', '2026-10-18'), regole), false);
});

const notte = (campi) => R.notturno(Object.assign({ tipo: 'partita', competizione: 'Serie A', data: '2026-12-01', orario: '', convocazione: '' }, campi), regole);
test('notturno dal 1/12/2026: conta l\'orario della partita', () => {
  assert.deepEqual(['21:59', '22:00', '23:30', '01:59', '05:59', '06:00', '08:00'].map((orario) => notte({ orario })),
    [false, true, true, true, true, false, false]);
});
test('notturno fino al 30/11/2026: conta ancora il ritrovo', () => {
  assert.deepEqual(['23:30', '02:00', '08:00'].map((orario) => notte({ data: '2026-11-30', orario })), [false, true, true]);
});
test('notturno dal 1/12/2026: il ritrovo scritto a mano non conta, senza orario mai notturno', () => {
  assert.equal(notte({ data: '2026-12-05', orario: '23:30', convocazione: '19:30' }), true);
  assert.equal(notte({ data: '2026-12-05', orario: '20:45', convocazione: '23:00' }), false);
  assert.equal(notte({ data: '2026-12-05', orario: '', convocazione: '23:00' }), false);
  assert.equal(notte({ data: '2026-11-28', orario: '', convocazione: '23:00' }), true);
});
test('notturno: data vuota segue la regola nuova', () => {
  assert.equal(notte({ data: '', orario: '23:30' }), true);
});
test('notturno: Remote TL e Support contano dall\'inizio del turno, prima e dopo il 1/12', () => {
  const t = (tipo, data, inizio) => notte({ tipo, competizione: '', data, orario: '', convocazione: inizio });
  assert.deepEqual([t('supervisione', '2026-12-05', '22:00'), t('support', '2026-12-05', '10:00'), t('supervisione', '2026-11-20', '23:00')], [true, false, true]);
});
test('gettone: dal 1/12/2026 il notturno segue l\'orario della partita, novembre resta com\'era', () => {
  const g = (data, orario) => { const x = R.gettone({ tipo: 'partita', competizione: 'Serie A', data, orario, convocazione: '' }, { contratto: 'P.IVA' }, regole); return [x.tipo, x.importo]; };
  assert.deepEqual([g('2026-12-01', '23:30'), g('2026-12-01', '08:00'), g('2026-11-30', '23:30'), g('2026-11-30', '08:00')],
    [['notturno', 210], ['diurno', 140], ['diurno', 140], ['notturno', 210]]);
});

test('competizioni salvate senza orari: si completano con i valori usati finora', () => {
  const r = R.complete({ competizioni: [{ nome: 'Serie A', sport: 'Calcio', uefa: false }] });
  assert.equal(normali(r)[0].prima, 4);
  assert.equal(normali(r)[0].dopo, 2);
  assert.deepEqual(turno({ competizione: 'Serie A', orario: '20:45' }), ['16:45', '22:45']);
});

test('conflitto: doppio turno o turni sovrapposti nello stesso giorno', () => {
  const g = '2026-10-17';
  const partita = { competizione: 'Serie A', orario: '20:45', data: g };
  const supMattina = { tipo: 'supervisione', convocazione: '10:00', data: g };
  const supPomeriggio = { tipo: 'supervisione', convocazione: '14:00', data: g };
  assert.deepEqual(R.conflitto(partita, [], regole), { livello: '', con: [] });
  assert.equal(R.conflitto(partita, [supMattina], regole).livello, 'doppio');
  assert.equal(R.conflitto(partita, [supPomeriggio], regole).livello, 'sovrapposto');
  const due = R.conflitto(partita, [supMattina, supPomeriggio], regole);
  assert.equal(due.livello, 'sovrapposto');
  assert.equal(due.con.length, 2);
});

test('conflitto a cavallo della mezzanotte', () => {
  const notte = { id: 'n', tipo: 'partita', data: '2026-11-21', orario: '02:00', convocazione: '22:00', fine: '04:00' };
  const venerdi = { id: 'v', tipo: 'partita', data: '2026-11-20', orario: '23:00', convocazione: '21:00', fine: '23:30' };
  const sabatoSera = { id: 's', tipo: 'partita', data: '2026-11-21', orario: '23:00', convocazione: '22:00', fine: '23:30' };
  const tlNotte = { id: 't', tipo: 'supervisione', data: '2026-11-20', orario: '', convocazione: '23:00', fine: '05:00' };
  const giovedi = { id: 'g', tipo: 'partita', data: '2026-11-19', orario: '20:45', convocazione: '18:45', fine: '22:45' };
  assert.equal(R.sovrapposti(notte, venerdi, regole), true);
  assert.equal(R.sovrapposti(venerdi, notte, regole), true);
  assert.equal(R.sovrapposti(notte, sabatoSera, regole), false);
  assert.equal(R.sovrapposti(notte, tlNotte, regole), true);
  assert.deepEqual(R.conflitto(notte, [venerdi], regole), { livello: 'sovrapposto', con: [venerdi] });
  assert.deepEqual(R.conflitto(venerdi, [notte], regole), { livello: 'sovrapposto', con: [notte] });
  assert.deepEqual(R.conflitto(notte, [sabatoSera], regole), { livello: 'doppio', con: [sabatoSera] });
  assert.deepEqual(R.conflitto(notte, [giovedi], regole), { livello: '', con: [] });
});

test('fine turno uguale al ritrovo: nel confronto vale fine giornata, non 24 ore', () => {
  const sup = { tipo: 'supervisione', data: '2026-11-20', convocazione: '10:00', fine: '10:00' };
  assert.deepEqual(R.intervallo(sup, regole), { inizio: 600, fine: 1439 });
  const sabato = { tipo: 'supervisione', data: '2026-11-21', convocazione: '08:00', fine: '12:00' };
  assert.equal(R.sovrapposti(sup, sabato, regole), false);
});

const venerdi20 = { id: 'v', tipo: 'partita', titolo: 'Torino-Parma', data: '2026-11-20', orario: '23:00', convocazione: '21:00', fine: '23:30' };
const notte21 = { id: 'n', tipo: 'partita', titolo: 'Hobart-Sydney', data: '2026-11-21', orario: '02:00', convocazione: '22:00', fine: '04:00' };
const sabato21 = { id: 's', tipo: 'partita', titolo: 'Venezia-Napoli', data: '2026-11-21', orario: '15:00', convocazione: '11:00', fine: '17:00' };

test('elenco degli altri turni: il giorno solo dove serve, e una volta sola', () => {
  const tl = { id: 't', tipo: 'supervisione', data: '2026-11-20', convocazione: '23:00', fine: '05:00' };
  assert.equal(R.orariTurno(notte21, regole), 'ven 20 alle 22:00–04:00');
  assert.equal(R.orariTurno(sabato21, regole), '11:00–17:00');
  assert.equal(R.elencoTurni([sabato21, venerdi20], notte21, regole), 'Venezia-Napoli 11:00–17:00, ven 20 Torino-Parma 21:00–23:30');
  assert.equal(R.elencoTurni([notte21], venerdi20, regole), 'Hobart-Sydney ven 20 alle 22:00–04:00');
  assert.equal(R.elencoTurni([tl], notte21, regole), 'ven 20 Remote TL 23:00–05:00');
});

test('avviso quando si assegna: «il sabato 21» solo se gli altri turni sono dello stesso giorno', () => {
  const avviso = (e, altri) => R.avvisoConflitto('Marco', e, R.conflitto(e, altri, regole), regole);
  assert.equal(avviso(notte21, [venerdi20]),
    'TURNI SOVRAPPOSTI: Marco ha già un turno in orari che si sovrappongono (ven 20 Torino-Parma 21:00–23:30; questo turno ven 20 alle 22:00–04:00).');
  const sabatoNotte = { id: 'x', tipo: 'partita', titolo: 'Perth-Adelaide', data: '2026-11-21', orario: '03:00', convocazione: '01:00', fine: '05:00' };
  assert.equal(avviso(notte21, [sabatoNotte]),
    'TURNI SOVRAPPOSTI: Marco il sabato 21 ha già un turno in orari che si sovrappongono (Perth-Adelaide 01:00–05:00; questo turno ven 20 alle 22:00–04:00).');
  assert.equal(avviso(notte21, [sabato21]),
    'DOPPIO TURNO: Marco ha già un turno il sabato 21 (Venezia-Napoli 11:00–17:00; questo turno ven 20 alle 22:00–04:00).');
  assert.equal(avviso(notte21, []), '');
});

test('nota del ritrovo nella finestra dell\'evento, anche per quello scritto a mano', () => {
  assert.equal(R.notaRitrovo('02:00', '22:00', ''), '(automatico 22:00 del giorno prima)');
  assert.equal(R.notaRitrovo('20:45', '16:45', ''), '(automatico 16:45)');
  assert.equal(R.notaRitrovo('02:00', '22:00', '21:30'), '(automatico 22:00 del giorno prima) · 21:30 del giorno prima');
  assert.equal(R.notaRitrovo('20:45', '16:45', '17:00'), '(automatico 16:45)');
  assert.equal(R.notaRitrovo('', '', ''), '');
});

test('chiedi disponibilità: impegnato se ha un turno lo stesso giorno o uno sovrapposto del giorno vicino', () => {
  const e = { id: 's', data: '2026-11-21', orario: '18:00', competizione: 'Serie A' };
  const venerdiSera = { id: 'v', operatoreId: 'op', data: '2026-11-20', orario: '20:45', competizione: 'Serie A', stato: 'confermato' };
  assert.equal(R.impegnato(e, [venerdiSera], regole), false);   // giorno vicino che non si tocca: resta spuntato
  const rifiutatoStessoGiorno = { id: 'm', data: '2026-11-21', orario: '12:30', competizione: 'Serie A', stato: 'rifiutato' };
  assert.equal(R.impegnato(e, [rifiutatoStessoGiorno], regole), true);   // come prima: lo stesso giorno conta sempre
  const notte = { id: 'n', tipo: 'partita', data: '2026-11-21', orario: '02:00', convocazione: '22:00', fine: '04:00' };
  const venerdi = { id: 'v2', tipo: 'partita', data: '2026-11-20', orario: '23:00', convocazione: '21:00', fine: '23:30', stato: 'confermato' };
  assert.equal(R.impegnato(notte, [venerdi], regole), true);
  assert.equal(R.impegnato(e, [], regole), false);
});

test('altri impegni: lo stesso giorno della partita e quelli vicini', () => {
  const e = { id: 'n', operatoreId: 'op', data: '2026-11-21' };
  const ev = [e, { id: 'a', operatoreId: 'op', data: '2026-11-20' }, { id: 'b', operatoreId: 'op', data: '2026-11-21' },
    { id: 'c', operatoreId: 'op', data: '2026-11-22' }, { id: 'd', operatoreId: 'op', data: '2026-11-23' },
    { id: 'f', operatoreId: 'altro', data: '2026-11-21' }, { id: 'g', operatoreId: 'op', data: '2026-11-21', stato: 'annullato' }];
  assert.deepEqual(R.altriImpegni(e, ev, 'op').map((x) => x.id), ['a', 'b', 'c']);
});

test('esportazione mensile: due fogli, solo presenze, annullati esclusi dalle presenze', () => {
  const ops = [{ id: 'a', nome: 'Anna Neri', ruolo: 'TL' }, { id: 'b', nome: 'Bruno Blu', ruolo: 'OP' }];
  const ev = [
    { id: '1', tipo: 'partita', competizione: 'Serie A', round: '9', sport: 'Calcio', data: '2026-10-18', titolo: 'Roma-Lazio', orario: '20:45', operatoreId: 'b', stato: 'confermato', gettone: 'maggiorato' },
    { id: '2', tipo: 'supervisione', competizione: 'Serie A', data: '2026-10-18', titolo: 'Supervisione', convocazione: '10:00', operatoreId: 'a', stato: 'confermato' },
    { id: '3', tipo: 'partita', competizione: 'Serie A', data: '2026-10-05', titolo: 'Inter-Monza', orario: '18:00', operatoreId: 'b', stato: 'annullato' },
    { id: '4', tipo: 'partita', competizione: 'Serie A', data: '2026-10-20', titolo: 'Milan-Genoa', orario: '15:00', operatoreId: 'b', stato: 'convocato' },
    { id: '5', tipo: 'partita', competizione: 'Serie A', data: '2026-11-01', titolo: 'Fuori mese', orario: '15:00', operatoreId: 'b', stato: 'confermato' },
  ];
  const { convocazioni, presenze } = R.righeMese(ev, ops, regole, '2026-10');
  assert.deepEqual(convocazioni[0], ['Data', 'Tipo', 'Competizione', 'Round', 'Sport', 'Evento', 'Orario', 'Ritrovo', 'Fine turno', 'Operatore', 'Ruolo', 'Stato']);
  assert.equal(convocazioni.length, 5);   // intestazione + 4 eventi di ottobre, annullato compreso
  assert.deepEqual(convocazioni[1], ['05/10/2026', 'Partita', 'Serie A', '', '', 'Inter-Monza', '18:00', '14:00', '20:00', 'Bruno Blu', 'Remote OP', 'Annullato']);
  assert.deepEqual(convocazioni[2], ['18/10/2026', 'Remote TL', 'Remote TL', '', '', 'Remote TL', '', '10:00', '16:00', 'Anna Neri', 'Remote TL', 'Confermato']);
  assert.deepEqual(presenze, [
    ['Operatore', 'Partite confermate', 'Remote TL confermati', 'Remote Support confermati', 'In attesa', 'Giorni on-site'],
    ['Anna Neri', 0, 1, 0, 0, 0],
    ['Bruno Blu', 1, 0, 0, 1, 0],
  ]);
  assert.equal(JSON.stringify({ convocazioni, presenze }).match(/€|[Gg]ettone|[Mm]aggiorat/), null);
});

test('modifica di una convocazione inviata: orari salvati intatti se l\'evento non cambia', () => {
  const inviata = { tipo: 'partita', competizione: 'Serie A', data: '2026-10-18', orario: '20:45', inviata: true, convocazioneCalcolata: '16:45', fineCalcolata: '22:45' };
  const nuoveRegole = R.complete({ competizioni: [{ nome: 'Serie A', prima: 3, dopo: 2 }] });
  assert.deepEqual(R.ricalcoloInvio(inviata, { note: 'solo una nota' }, nuoveRegole), { cambiato: false, calcolati: null });
  const fineAMano = R.ricalcoloInvio(inviata, { fine: '23:30' }, regole);
  assert.equal(fineAMano.cambiato, true);
  assert.deepEqual(fineAMano.calcolati, { convocazioneCalcolata: '16:45', fineCalcolata: '23:30' });
  assert.equal(R.ricalcoloInvio(inviata, { orario: '18:00' }, regole).cambiato, true);
  assert.equal(R.ricalcoloInvio(inviata, { data: '2026-10-19' }, regole).cambiato, true);
  const nonInviata = R.ricalcoloInvio(Object.assign({}, inviata, { inviata: false }), { note: 'x' }, regole);
  assert.deepEqual(nonInviata, { cambiato: false, calcolati: { convocazioneCalcolata: '16:45', fineCalcolata: '22:45' } });
  const supImportata = { tipo: 'supervisione', data: '2026-10-18', orario: '18:00', convocazione: '', inviata: true, convocazioneCalcolata: '14:00' };
  assert.equal(R.ricalcoloInvio(supImportata, { orario: '', convocazione: '14:00' }, regole).cambiato, false);
});

test('conflitto: turni rifiutati o annullati non contano', () => {
  const g = '2026-10-17';
  const partita = { competizione: 'Serie A', orario: '20:45', data: g };
  const rifiutata = { competizione: 'Serie A', orario: '20:45', data: g, stato: 'rifiutato' };
  const annullata = { competizione: 'Serie A', orario: '20:45', data: g, stato: 'annullato' };
  assert.deepEqual(R.conflitto(partita, [rifiutata, annullata], regole), { livello: '', con: [] });
});

test('numeri dalle impostazioni: vuoto o fuori limite non valgono', () => {
  assert.equal(R.numero('', { min: 0, max: 14, intero: true }), null);
  assert.equal(R.numero('3', { min: 0, max: 14, intero: true }), 3);
  assert.equal(R.numero('15', { min: 0, max: 14, intero: true }), null);
  assert.equal(R.numero('2.5', { min: 0, max: 14, intero: true }), null);
  assert.equal(R.numero('2.5', { min: 0, max: 12 }), 2.5);
  assert.equal(R.numero('-1', { min: 0, max: 12 }), null);
});

test('stato dei promemoria nelle impostazioni', () => {
  const base = { promemoriaAttivi: true, promemoriaGiorni: 3, promemoriaProgrammato: true, ultimoPromemoria: null };
  assert.equal(R.statoPromemoria({ emailSupervisori: '', emailAttive: true }, '2026-10-10'), 'Script delle email da aggiornare: i promemoria non sono ancora disponibili.');
  assert.equal(R.statoPromemoria(Object.assign({}, base, { promemoriaProgrammato: false })), 'Invio giornaliero non attivo: esegui attivaPromemoria nello script delle email.');
  assert.equal(R.statoPromemoria(base), 'Nessun promemoria ancora inviato.');
  const con = (u) => R.statoPromemoria(Object.assign({}, base, { ultimoPromemoria: Object.assign({ giorno: '2026-10-10', quando: '2026-10-10T06:14:00Z' }, u) }), '2026-10-10');
  const inizio = 'Ultimo promemoria: sab 10 ottobre alle 8:14 · ';
  assert.equal(con({ riepilogo: true, operatori: 3 }), inizio + 'riepilogo ai supervisori + 3 operatori');
  assert.equal(con({ riepilogo: true, operatori: 1 }), inizio + 'riepilogo ai supervisori + 1 operatore');
  assert.equal(con({ riepilogo: true, operatori: 0 }), inizio + 'riepilogo ai supervisori');
  assert.equal(con({ riepilogo: false, operatori: 1 }), inizio + '1 operatore');
  assert.equal(con({ riepilogo: false, operatori: 0 }), inizio + 'niente in sospeso, nessuna email');
});

test('stato dei promemoria: email non partite ed eventi senza destinatari', () => {
  const imp = (u) => ({ promemoriaAttivi: true, promemoriaGiorni: 3, promemoriaProgrammato: true, ultimoPromemoria: Object.assign({ giorno: '2026-10-10', quando: '2026-10-10T06:14:00Z' }, u) });
  const inizio = 'Ultimo promemoria: sab 10 ottobre alle 8:14 · ';
  const stato = R.statoPromemoria;
  R.statoPromemoria = (x) => stato(x, '2026-10-10');
  assert.equal(R.statoPromemoria(imp({ riepilogo: true, operatori: 2, nonInviate: 1, inSospeso: 4 })), inizio + 'riepilogo ai supervisori + 2 operatori · 1 email non partita');
  assert.equal(R.statoPromemoria(imp({ riepilogo: false, operatori: 0, nonInviate: 0, inSospeso: 3 })), inizio + '3 eventi da sistemare, nessuna email partita');
  assert.equal(R.statoPromemoria(imp({ riepilogo: false, operatori: 0, nonInviate: 2, inSospeso: 1, fallito: true })), inizio + '1 evento da sistemare, nessuna email partita · 2 email non partite');
  assert.equal(R.statoPromemoria(imp({ riepilogo: false, operatori: 0, nonInviate: 0, inSospeso: 0 })), inizio + 'niente in sospeso, nessuna email');
  R.statoPromemoria = stato;
});

test('stato dei promemoria: avviso se l\'ultimo giro è vecchio', () => {
  const imp = (campi) => Object.assign({ promemoriaAttivi: true, promemoriaGiorni: 3, promemoriaProgrammato: true,
    ultimoPromemoria: { giorno: '2026-10-10', quando: '2026-10-10T06:14:00Z', riepilogo: false, operatori: 0, inSospeso: 0 } }, campi);
  const inizio = 'Ultimo promemoria: sab 10 ottobre alle 8:14 · niente in sospeso, nessuna email';
  assert.equal(R.statoPromemoria(imp(), '2026-10-11'), inizio);
  assert.equal(R.statoPromemoria(imp(), '2026-10-13'), inizio + ' · ⚠ nessun giro da 3 giorni: controlla lo script delle email');
  assert.equal(R.statoPromemoria(imp({ promemoriaAttivi: false }), '2026-10-13'), inizio);
});

test('esportazione mensile con on-site', () => {
  const ops = [{ id: 'a', nome: 'Anna Neri', ruolo: 'OP' }, { id: 'b', nome: 'Bruno Blu', ruolo: 'OP' }];
  const dep = {
    id: 'd1', luogo: 'Roma', sport: 'Rugby', stato: 'aperta', da: '2026-10-30', a: '2026-11-02', posti: { TL: 1, OP: 1 },
    giorni: [{ data: '2026-10-30', attivita: 'Travel Day', partita: '' }, { data: '2026-10-31', attivita: 'MD', partita: 'Italia-Galles' },
      { data: '2026-11-01', attivita: 'MD+1', partita: '' }, { data: '2026-11-02', attivita: 'Travel Day', partita: '' }],
    accettatiTL: ['a'], accettatiOP: [], rifiuti: ['b'], esclusi: [],
  };
  const ottobre = R.righeMese([], ops, regole, '2026-10', [dep]);
  assert.deepEqual(ottobre.convocazioni.slice(1), [
    ['30/10/2026', 'On-site', '', '', 'Rugby', 'Travel Day · Roma', '', '', '', 'Anna Neri', 'On-site TL', 'Confermato'],
    ['31/10/2026', 'On-site', '', '', 'Rugby', 'MD · Italia-Galles · Roma', '', '', '', 'Anna Neri', 'On-site TL', 'Confermato'],
  ]);
  assert.deepEqual(ottobre.presenze, [['Operatore', 'Partite confermate', 'Remote TL confermati', 'Remote Support confermati', 'In attesa', 'Giorni on-site'], ['Anna Neri', 0, 0, 0, 0, 2]]);
  assert.equal(JSON.stringify(ottobre).match(/€|[Cc]ompens/), null);
  const annullato = R.righeMese([], ops, regole, '2026-10', [Object.assign({}, dep, { stato: 'annullata' })]);
  assert.equal(annullato.convocazioni.length, 1);
  assert.equal(annullato.presenze.length, 1);
});

test('colore delle competizioni', () => {
  const r = R.complete({ competizioni: [{ nome: 'Serie A', colore: '#FF0000' }, { nome: 'Ligue 1', colore: 'rosso' }, { nome: 'Liga' }] });
  assert.equal(normali(r)[0].colore, '#ff0000');
  assert.equal(normali(r)[1].colore, '');
  assert.equal(normali(r)[2].colore, '');
  assert.equal(R.coloreCompetizione('Serie A', r), '#ff0000');
  const auto = R.coloreCompetizione('Ligue 1', r);
  assert.ok(R.PALETTE.includes(auto));
  assert.equal(R.coloreCompetizione('Ligue 1', r), auto);
  assert.ok(R.PALETTE.includes(R.coloreCompetizione('Coppa sconosciuta', r)));
  assert.equal(R.coloreCompetizione('', r), '#94a3b8');
  assert.equal(R.PALETTE.length, 12);
});

test('stato degli eventi nel calendario', () => {
  const s = (campi) => R.statoCalendario(Object.assign({ data: '2026-10-20', operatoreId: 'a', stato: 'confermato' }, campi), '2026-10-09', 3);
  assert.equal(s({}), 'verde');
  assert.equal(s({ daSostituire: true, data: '2026-10-10' }), 'rosso');
  assert.equal(s({ stato: 'assegnato' }), 'blu');
  assert.equal(s({ stato: 'convocato' }), 'blu');
  assert.equal(s({ stato: 'da-assegnare', operatoreId: '', data: '2026-10-12' }), 'rosso');
  assert.equal(s({ stato: 'da-assegnare', operatoreId: '', data: '2026-10-13' }), 'arancione');
  assert.equal(s({ stato: 'rifiutato' }), 'arancione');
  assert.equal(s({ stato: 'annullato' }), '');
  assert.equal(s({ stato: 'da-assegnare', operatoreId: '', data: '2026-10-01' }), 'rosso');
});

test('colori automatici distinti per le competizioni principali', () => {
  const r = R.complete(null);
  const principali = ['Serie A', 'Coppa Italia', 'Supercoppa Italiana', 'Ligue 1', 'Champions League', 'Europa League', 'Conference League', 'Nations League'];
  const colori = principali.map((n) => R.coloreCompetizione(n, r));
  assert.equal(new Set(colori).size, principali.length, JSON.stringify(colori));
});

test('compenso per tipo di competizione', () => {
  const r = R.complete({ competizioni: [
    { nome: 'Serie A', compenso: 'diurno' }, { nome: 'Champions League', compenso: 'dimezzato' },
    { nome: 'Coppa', compenso: 'notturno' }, { nome: 'Finale', compenso: 'maggiorato' },
  ] });
  const piva = { contratto: 'P.IVA' };
  const g = (competizione, orario, campi) => { const x = R.gettone(Object.assign({ competizione, orario }, campi), piva, r); return [x.tipo, x.importo]; };
  assert.deepEqual(g('Serie A', '20:45'), ['diurno', 140]);
  assert.deepEqual(g('Serie A', '02:00'), ['notturno', 210]);
  assert.deepEqual(g('Champions League', '02:00'), ['dimezzato', 70]);
  assert.deepEqual(g('Coppa', '15:00'), ['notturno', 210]);
  assert.deepEqual(g('Finale', '15:00'), ['maggiorato', 210]);
  assert.deepEqual(g('Champions League', '21:00', { gettone: 'maggiorato' }), ['maggiorato', 210]);
  assert.deepEqual(g('Coppa', '15:00', { gettone: 'maggiorato' }), ['maggiorato', 210]);
  assert.deepEqual(g('Sconosciuta', '15:00'), ['diurno', 140]);
  assert.equal(R.compensoCompetizione('Champions League', r), 'dimezzato');
  assert.equal(R.compensoCompetizione('Sconosciuta', r), 'diurno');
});

test('migrazione da UEFA ½ al tipo di compenso', () => {
  const r = R.complete({ competizioni: [{ nome: 'A', uefa: true }, { nome: 'B' }, { nome: 'C', uefa: true, compenso: 'diurno' }, { nome: 'D', compenso: 'boh' }] });
  assert.deepEqual(normali(r).map((c) => c.compenso), ['dimezzato', 'diurno', 'diurno', 'diurno']);
  assert.equal(R.TIPI.dimezzato, 'Dimezzato (½ diurno)');
  assert.equal(R.TIPI.uefa, undefined);
  assert.equal(R.uefa, undefined);
  assert.equal(R.compensoCompetizione('Champions League', R.complete(null)), 'dimezzato');
});

test('nome dei ruoli remoti', () => {
  assert.equal(R.nomeRuolo('TL'), 'Remote TL');
  assert.equal(R.nomeRuolo('OP'), 'Remote OP');
  assert.equal(R.nomeRuolo(''), 'Remote OP');
  assert.equal(R.nomeRuolo('SUP'), 'Remote Support');
  assert.equal(R.nomeRuolo('boh'), 'Remote OP');
});

test('ruoli: chi può fare cosa', () => {
  const tabella = ['OP', 'SUP', 'TL'].map((ruolo) => ['partita', 'support', 'supervisione'].map((tipo) => R.puoFare(ruolo, tipo)));
  assert.deepEqual(tabella, [[true, false, false], [true, true, false], [true, true, true]]);
  assert.equal(R.sceltaOperatore('supervisione'), '— Scegli un Remote TL —');
  assert.equal(R.sceltaOperatore('support'), '— Scegli un Remote Support o Remote TL —');
  assert.equal(R.sceltaOperatore('partita'), '— Scegli operatore —');
});

test('mansione dell\'evento: colore, compenso e ore dalla riga Remote TL / Remote Support', () => {
  const piva = { contratto: 'P.IVA' };
  const vecchio = { tipo: 'supervisione', competizione: 'Champions League', convocazione: '10:00' };
  assert.equal(R.competizioneDi(vecchio), 'Remote TL');
  assert.deepEqual([R.gettone(vecchio, piva, regole).tipo, R.gettone(vecchio, piva, regole).importo], ['diurno', 140]);
  assert.equal(R.fine(vecchio, regole), '16:00');
  assert.equal(R.coloreCompetizione(R.competizioneDi(vecchio), regole), R.coloreCompetizione('Remote TL', regole));
  const support = { tipo: 'support', competizione: 'Remote Support', convocazione: '12:00' };
  assert.equal(R.competizioneDi(support), 'Remote Support');
  assert.deepEqual(turno(support), ['12:00', '18:00']);
  assert.equal(R.competizioneDi({ tipo: 'partita', competizione: 'Serie A' }), 'Serie A');
  assert.deepEqual(['partita', 'supervisione', 'support'].map(R.nomeTipo), ['Partita', 'Remote TL', 'Remote Support']);
  // compenso e durata si cambiano dalla riga della mansione
  const r = R.complete({ competizioni: [{ nome: 'Remote Support', mansione: true, compenso: 'maggiorato', dopo: 4 }] });
  assert.equal(R.gettone(support, piva, r).tipo, 'maggiorato');
  assert.equal(R.fine(support, r), '16:00');
});

test('righe mansione nelle regole', () => {
  const r = R.complete({ competizioni: [{ nome: 'Serie A' }] });
  assert.deepEqual(r.competizioni.slice(0, 2).map((c) => [c.nome, c.mansione, c.prima, c.dopo, c.compenso, c.sport]),
    [['Remote TL', true, 0, 6, 'diurno', ''], ['Remote Support', true, 0, 6, 'diurno', '']]);
  assert.deepEqual([r.competizioni[2].nome, r.competizioni[2].prima, r.competizioni[2].dopo], ['Serie A', 4, 2]);
  const lunghi = R.complete({ durataSupervisioneOre: 8 });
  assert.deepEqual(lunghi.competizioni.slice(0, 2).map((c) => c.dopo), [8, 6]);
  const salvata = R.complete({ competizioni: [{ nome: 'Remote TL', mansione: true, prima: 3, dopo: 0, compenso: 'notturno', colore: '#123456', sport: 'Calcio' }] });
  const tl = salvata.competizioni.filter((c) => c.nome === 'Remote TL');
  assert.equal(tl.length, 1);
  assert.deepEqual([tl[0].prima, tl[0].dopo, tl[0].compenso, tl[0].colore, tl[0].sport], [0, 6, 'notturno', '#123456', '']);
  assert.equal(R.complete({ competizioni: [{ nome: 'Remote TL', mansione: true, dopo: 7.5 }] }).competizioni[0].dopo, 7.5);
  assert.equal(R.complete(R.complete(null)).competizioni.filter((c) => c.mansione).length, 2);
});

test('operatori assegnabili a un evento', () => {
  const ops = [{ id: 'a', ruolo: 'TL', attivo: true }, { id: 'b', ruolo: 'SUP', attivo: true }, { id: 'c', ruolo: 'OP', attivo: true }, { id: 'd', ruolo: 'OP', attivo: false }];
  const ids = (e) => R.assegnabili(ops, e).map((o) => o.id);
  assert.deepEqual(ids({ tipo: 'supervisione' }), ['a']);
  assert.deepEqual(ids({ tipo: 'supervisione', operatoreId: 'c' }), ['a', 'c']);   // assegnato prima del cambio di ruolo
  assert.deepEqual(ids({ tipo: 'support' }), ['a', 'b']);
  assert.deepEqual(ids({ tipo: 'partita' }), ['a', 'b', 'c']);
  assert.deepEqual(ids({ tipo: 'partita', operatoreId: 'd' }), ['a', 'b', 'c', 'd']);
});

test('il vecchio campo uefa non si scrive più, ma nei dati vecchi vale ancora Dimezzato', () => {
  const r = R.complete({ competizioni: [{ nome: 'Champions League', compenso: 'dimezzato' }, { nome: 'Coppa Vecchia', uefa: true }, { nome: 'Serie A', compenso: 'notturno' }] });
  assert.ok(r.competizioni.every((c) => !('uefa' in c)), JSON.stringify(r.competizioni.filter((c) => 'uefa' in c)));
  assert.deepEqual(normali(r).map((c) => c.compenso), ['dimezzato', 'dimezzato', 'notturno']);
});

test('riga dell\'ultimo backup', () => {
  const s = (imp) => R.statoBackup(imp);
  assert.equal(s(undefined), 'Script delle email da aggiornare: il backup non è ancora disponibile.');
  assert.equal(s({ promemoriaAttivi: true }), 'Script delle email da aggiornare: il backup non è ancora disponibile.');
  assert.equal(s({ backupAttivo: true, backupProgrammato: false }), 'Invio del venerdì non attivo: esegui attivaPromemoria nello script delle email.');
  assert.equal(s({ backupAttivo: true, backupProgrammato: true, ultimoBackup: null }), 'Nessun backup ancora inviato.');
  assert.equal(s({ backupAttivo: true, backupProgrammato: true, ultimoBackup: { quando: '2026-10-16T16:04:00.000Z', eventi: 152, deployment: 3, errore: '' } }),
    'Ultimo backup: venerdì 16 ottobre alle 18:04 · 152 eventi, 3 deployment');
  assert.equal(s({ backupAttivo: false, backupProgrammato: true, ultimoBackup: { quando: '2026-10-16T16:04:00.000Z', errore: 'Nessun indirizzo dei supervisori.' } }),
    'Ultimo backup non riuscito: Nessun indirizzo dei supervisori.');
});

test('riga dell\'ultimo backup con la copia su Drive', () => {
  const s = (drive) => R.statoBackup({ backupAttivo: true, backupProgrammato: true,
    ultimoBackup: Object.assign({ quando: '2026-10-16T16:04:00.000Z', eventi: 152, deployment: 3, errore: '' }, drive === undefined ? {} : { drive }) });
  assert.equal(s('salvato'), 'Ultimo backup: venerdì 16 ottobre alle 18:04 · 152 eventi, 3 deployment · copia su Drive');
  assert.equal(s('errore: Drive 403: Insufficient Permission'), 'Ultimo backup: venerdì 16 ottobre alle 18:04 · 152 eventi, 3 deployment · copia su Drive non riuscita: Drive 403: Insufficient Permission');
  assert.equal(s(undefined), 'Ultimo backup: venerdì 16 ottobre alle 18:04 · 152 eventi, 3 deployment');
});

test('compenso con un nome di Object.prototype vale Diurno', () => {
  const r = R.complete({ competizioni: [{ nome: 'Strana', compenso: 'toString' }, { nome: 'Remote TL', mansione: true, compenso: 'constructor' }] });
  assert.equal(r.competizioni.find((c) => c.nome === 'Strana').compenso, 'diurno');
  assert.equal(r.competizioni.find((c) => c.nome === 'Remote TL').compenso, 'diurno');
});

test('compensi: Dimezzato di giorno, Notturno di notte, Maggiorato di notte', () => {
  const r = R.complete({ competizioni: [{ nome: 'Coppa D', compenso: 'dimezzato', prima: 4, dopo: 2 }, { nome: 'Coppa N', compenso: 'notturno', prima: 4, dopo: 2 },
    { nome: 'Coppa M', compenso: 'maggiorato', prima: 4, dopo: 2 }] });
  const g = (comp, orario) => { const x = R.gettone({ competizione: comp, orario }, { contratto: 'P.IVA' }, r); return [x.tipo, x.importo]; };
  assert.deepEqual(g('Coppa D', '15:00'), ['dimezzato', 70]);
  assert.deepEqual(g('Coppa N', '02:00'), ['notturno', 210]);
  assert.deepEqual(g('Coppa M', '02:00'), ['maggiorato', 210]);
});

test('calendario: assegnato e da sostituire', () => {
  assert.equal(R.statoCalendario({ operatoreId: 'a', stato: 'assegnato', daSostituire: true, data: '2026-10-30' }, '2026-10-09', 3), 'arancione');
  assert.equal(R.statoCalendario({ operatoreId: 'a', stato: 'assegnato', daSostituire: true, data: '2026-10-10' }, '2026-10-09', 3), 'rosso');
});

// ---------------------------------------------------------------- correzioni dalla simulazione d'uso
test('tariffe: vuota o non valida → errore che nomina la voce; 0 è ammesso', () => {
  const valori = { 'P.IVA.diurno': '150', 'P.IVA.notturno': '210', 'P.IVA.maggiorato': '0', 'Coop.diurno': '175', 'Coop.notturno': '262.5', 'Coop.maggiorato': '262.5' };
  assert.deepEqual(R.tariffeDa(valori).tariffe, { 'P.IVA': { diurno: 150, notturno: 210, maggiorato: 0 }, Coop: { diurno: 175, notturno: 262.5, maggiorato: 262.5 } });
  assert.deepEqual(R.tariffeDa(Object.assign({}, valori, { 'P.IVA.diurno': '' })), { errore: 'Tariffa P.IVA diurno: scrivi un importo da 0 a 10.000 €.' });
  assert.deepEqual(R.tariffeDa(Object.assign({}, valori, { 'Coop.notturno': '-5' })), { errore: 'Tariffa Coop notturno: scrivi un importo da 0 a 10.000 €.' });
  assert.deepEqual(R.tariffeDa(Object.assign({}, valori, { 'Coop.maggiorato': 'abc' })), { errore: 'Tariffa Coop maggiorato: scrivi un importo da 0 a 10.000 €.' });
});

test('righe delle partite: formati accettati e messaggi che dicono cosa manca', () => {
  const r = R.leggiPartite('17/10 15:00 Venezia-Napoli\n17/10 15 Bologna-Inter\n18/10 ore 18 Milan-Torino\n18/10 h20.45 Roma-Genoa\n19/10 18.30 Lecce-Como 2\n'
    + '32/10 15:00 Partita\nLazio-Roma\n17/10 Atalanta-Parma\n17/10 21:00\n17/10 25:00 Notte', '2026-10-11', []);
  assert.deepEqual(r.ok, [
    { data: '2026-10-17', orario: '15:00', titolo: 'Venezia-Napoli', riga: 1 },
    { data: '2026-10-17', orario: '15:00', titolo: 'Bologna-Inter', riga: 2 },
    { data: '2026-10-18', orario: '18:00', titolo: 'Milan-Torino', riga: 3 },
    { data: '2026-10-18', orario: '20:45', titolo: 'Roma-Genoa', riga: 4 },
    { data: '2026-10-19', orario: '18:30', titolo: 'Lecce-Como 2', riga: 5 },
  ]);
  assert.deepEqual(r.errori, ['Riga 6: data non valida (32/10)', 'Riga 7: manca la data (es. 17/10)', 'Riga 8: manca l\'orario (es. 15:00)', 'Riga 9: manca la partita', 'Riga 10: orario non valido (25:00)']);
  assert.deepEqual(r.doppie, []);
  // gennaio: anno della seconda metà della stagione
  assert.equal(R.leggiPartite('10/01 20:45 Inter-Milan', '2026-10-11', []).ok[0].data, '2027-01-10');
});

test('righe delle partite: doppioni nell\'elenco e con gli eventi già presenti (annullati esclusi)', () => {
  const esistenti = [{ data: '2026-10-18', orario: '20:45', titolo: 'Juventus–Lazio', stato: 'confermato' }, { data: '2026-10-17', orario: '15:00', titolo: 'Venezia-Napoli', stato: 'annullato' }];
  const r = R.leggiPartite('17/10 15:00 Venezia-Napoli\n17/10 15:00 venezia - napoli\n18/10 20:45 Juventus-Lazio', '2026-10-11', esistenti);
  assert.deepEqual(r.ok.map((p) => p.titolo), ['Venezia-Napoli']);
  assert.deepEqual(r.doppie, ['Riga 2: uguale alla riga 1', 'Riga 3: già presente']);
  assert.deepEqual(r.errori, []);
});

test('riepilogo: contano solo i confermati, gli assegnati non confermati sono in attesa', () => {
  const stati = ['confermato', 'convocato', 'assegnato', 'rifiutato', 'annullato', 'da-assegnare'];
  assert.deepEqual(stati.map((s) => R.conta({ stato: s, operatoreId: 'a' })), [true, false, false, false, false, false]);
  assert.deepEqual(stati.map((s) => R.inAttesa({ stato: s, operatoreId: 'a' })), [false, true, true, false, false, false]);
  assert.equal(R.conta({ stato: 'confermato', operatoreId: '' }), false);
  assert.equal(R.inAttesa({ stato: 'convocato', operatoreId: '' }), false);
});

test('evento già iniziato (ritrovo passato)', () => {
  const reg = R.complete({ competizioni: [{ nome: 'Serie A', prima: 4, dopo: 2 }] });
  const ev = { tipo: 'partita', competizione: 'Serie A', data: '2026-10-11', orario: '12:30' };   // ritrovo 08:30
  assert.equal(R.giaIniziato(ev, reg, '2026-10-11', '08:29'), false);
  assert.equal(R.giaIniziato(ev, reg, '2026-10-11', '08:30'), true);
  assert.equal(R.giaIniziato(Object.assign({}, ev, { data: '2026-10-10' }), reg, '2026-10-11', '00:00'), true);
  assert.equal(R.giaIniziato(Object.assign({}, ev, { data: '2026-10-12' }), reg, '2026-10-11', '23:59'), false);
});

test('evento già iniziato: orario senza zero, ritrovo la sera prima', () => {
  const reg = R.complete({ competizioni: [{ nome: 'NBA', prima: 4, dopo: 2 }] });
  const ev = { tipo: 'partita', competizione: 'NBA', data: '2026-11-21', orario: '2:00' };   // ritrovo 22:00 del 20
  assert.equal(R.giaIniziato(ev, reg, '2026-11-20', '21:59'), false);
  assert.equal(R.giaIniziato(ev, reg, '2026-11-20', '22:00'), true);
});

test('competizione predefinita scritta giusta', () => {
  const nomi = R.complete(null).competizioni.map((c) => c.nome);
  assert.ok(nomi.includes('European Qualifiers Women'));
  assert.ok(!nomi.includes('European Qualfiers Women'));
});

test('righe delle partite: niente letture sbagliate con l\'ora senza minuti', () => {
  const r = R.leggiPartite('17/10 20 45 Roma-Lazio\n17/10 2 Bundesliga Bayern-Dortmund\n17/10 ore 1 NFL Giants-Jets\n17/10 h2 NBA Lakers-Bulls\n17/10 9 Lecce-Como', '2026-10-11', []);
  // con «ore» o «h» qualunque ora; senza, solo dalle 8 alle 23 e con il nome della partita che non inizia con una cifra
  assert.deepEqual(r.ok.map((p) => p.orario + ' ' + p.titolo), ['01:00 NFL Giants-Jets', '02:00 NBA Lakers-Bulls', '09:00 Lecce-Como']);
  assert.deepEqual(r.errori, ['Riga 1: orario non chiaro (scrivi 20:45)', 'Riga 2: orario non chiaro (scrivi 02:00, o «ore 2»)']);
});

test('evento già iniziato: partita notturna con il ritrovo la sera prima', () => {
  const reg = R.complete({ competizioni: [{ nome: 'NBA', prima: 4, dopo: 2 }] });
  const ev = { tipo: 'partita', competizione: 'NBA', data: '2026-10-12', orario: '01:00' };   // ritrovo 21:00 dell'11
  assert.equal(R.giaIniziato(ev, reg, '2026-10-11', '20:59'), false);
  assert.equal(R.giaIniziato(ev, reg, '2026-10-11', '21:00'), true);
  assert.equal(R.giaIniziato(ev, reg, '2026-10-12', '00:30'), true);
  assert.equal(R.giaIniziato(ev, reg, '2026-10-10', '23:00'), false);
});

const DATATE = {
  dal: '2026-11-01',
  tariffe: { 'P.IVA': { diurno: 150, notturno: 220, maggiorato: 220 } },
  competizioni: [
    { nome: 'UEFA Champions League', alias: ['Champions League'], compenso: 'diurno', prima: 4, dopo: 2 },
    { nome: 'Serie A', compenso: 'diurno', prima: 1, dopo: 2 },
    { nome: 'Coppa', compenso: 'notturno', prima: 4, dopo: 2 },   // aggiunta dopo: non c'è nella versione precedente
  ],
  precedenti: [{ dal: '', tariffe: { 'P.IVA': { diurno: 140, notturno: 210, maggiorato: 210 }, Coop: { diurno: 175, notturno: 262.5, maggiorato: 262.5 } },
    notteDa: '22:00', notteA: '06:00', anticipoOre: 4,
    competizioni: [{ nome: 'Champions League', alias: [], compenso: 'dimezzato', prima: 4 }, { nome: 'Serie A', alias: [], compenso: 'diurno', prima: 4 }] }],
};
const P = { contratto: 'P.IVA' };
const partita = (competizione, data, orario = '20:45') => ({ tipo: 'partita', competizione, data, orario, convocazione: '' });
const g = (e, op = P) => { const x = R.gettone(e, op, DATATE); return [x.tipo, x.importo]; };

test('regole datate: il giorno prima del cambio la versione precedente, dal giorno del cambio quella in vigore', () => {
  assert.deepEqual(g(partita('Serie A', '2026-10-31')), ['diurno', 140]);
  assert.deepEqual(g(partita('Serie A', '2026-11-01')), ['diurno', 150]);
  assert.deepEqual(g(partita('Serie A', '')), ['diurno', 150]);   // data vuota: regole in vigore
});
test('regole datate: le ore di ritrovo cambiano diurno e notturno solo dal cambio', () => {
  assert.deepEqual(g(partita('Serie A', '2026-10-31', '23:30')), ['diurno', 140]);    // ritrovo 19:30
  assert.deepEqual(g(partita('Serie A', '2026-11-01', '23:30')), ['notturno', 220]);  // ritrovo 22:30
});
test('rinomina: alias e versioni', () => {
  assert.deepEqual(g(partita('Champions League', '2026-10-20')), ['dimezzato', 70]);
  assert.deepEqual(g(partita('Champions League', '2026-11-10')), ['diurno', 150]);
  assert.deepEqual(g(partita('UEFA Champions League', '2026-10-20')), ['dimezzato', 70]);
});
test('competizione aggiunta dopo: vale dall\'inizio della versione in vigore', () => {
  assert.deepEqual(g(partita('Coppa', '2026-10-31')), ['diurno', 140]);   // ritrovo 16:45 con l'anticipo generale
  assert.deepEqual(g(partita('Coppa', '2026-11-01')), ['notturno', 220]);
});
test('contratto datato', () => {
  const op = { contratto: 'Coop', contrattoDal: '2026-11-01', contrattiPrecedenti: [{ dal: '', contratto: 'P.IVA' }] };
  assert.deepEqual([R.contrattoDel(op, '2026-10-31'), R.contrattoDel(op, '2026-11-01'), R.contrattoDel(op, ''), R.contrattoDel({ contratto: 'Coop' }, '2020-01-01'), R.contrattoDel(undefined, '2026-11-01')],
    ['P.IVA', 'Coop', 'Coop', 'Coop', '']);
  assert.deepEqual(g(partita('Serie A', '2026-10-31'), op), ['diurno', 140]);
  assert.deepEqual(g(partita('Serie A', '2026-11-05'), op), ['diurno', 175]);
});
test('complete conserva dal, precedenti e alias (scheda vecchia che salva)', () => {
  const c = R.complete(DATATE);
  assert.equal(c.dal, '2026-11-01');
  assert.equal(c.precedenti.length, 1);
  assert.deepEqual(c.competizioni.find((x) => x.nome === 'UEFA Champions League').alias, ['Champions League']);
  assert.deepEqual(c.competizioni.find((x) => x.nome === 'Serie A').alias, []);
});
test('regole senza data: tutto come prima', () => {
  assert.deepEqual(R.regoleDel(R.complete({}), '2020-01-01').tariffe, R.complete({}).tariffe);
});

// ---- salvataggi con data (funzioni pure) ----
const OGGI = '2026-11-15';
const att = R.complete(DATATE);
test('cambiaCompenso', () => {
  assert.equal(R.cambiaCompenso(att, Object.assign({}, att, { tariffaOnsite: 200 })), false);
  assert.equal(R.cambiaCompenso(att, Object.assign({}, att, { tariffe: { 'P.IVA': { diurno: 160, notturno: 220, maggiorato: 220 }, Coop: att.tariffe.Coop } })), true);
  const comp = (f) => Object.assign({}, att, { competizioni: f(att.competizioni.map((c) => Object.assign({}, c))) });
  assert.equal(R.cambiaCompenso(att, comp((l) => { l[2].colore = '#000000'; return l; })), false);
  assert.equal(R.cambiaCompenso(att, comp((l) => { l[3].prima = 2; return l; })), true);
  assert.equal(R.cambiaCompenso(att, comp((l) => l.filter((c) => c.nome !== 'Serie A'))), true);
  assert.equal(R.cambiaCompenso(att, comp((l) => l.concat([{ nome: 'Coppa Italia', compenso: 'notturno', prima: 4, dopo: 2 }]))), false);
  assert.equal(R.cambiaCompenso(att, comp((l) => { l[2] = Object.assign({}, l[2], { nome: 'Champions', alias: ['Champions League', 'UEFA Champions League'] }); return l; })), false);
});
test('limitiDal e nuoveRegole', () => {
  assert.deepEqual(R.limitiDal(att, OGGI), { min: '2026-11-01', max: OGGI });
  assert.deepEqual(R.limitiDal(R.complete({}), OGGI), { min: '', max: OGGI });
  const tariffe = { 'P.IVA': { diurno: 160, notturno: 230, maggiorato: 230 }, Coop: att.tariffe.Coop };
  const n = R.nuoveRegole(att, { tariffe }, '2026-11-10', OGGI).regole;
  assert.deepEqual([n.dal, n.precedenti.length, n.precedenti[1].dal, n.precedenti[1].tariffe['P.IVA'].diurno, n.tariffe['P.IVA'].diurno], ['2026-11-10', 2, '2026-11-01', 150, 160]);
  assert.deepEqual(Object.keys(n.precedenti[1]).sort(), ['anticipoOre', 'competizioni', 'dal', 'notteA', 'notteDa', 'tariffe']);
  assert.deepEqual(Object.keys(n.precedenti[1].competizioni[0]).sort(), ['alias', 'compenso', 'nome', 'prima']);
  const c = R.nuoveRegole(att, { tariffe }, '2026-11-01', OGGI).regole;       // correzione
  assert.deepEqual([c.dal, c.precedenti.length, c.tariffe['P.IVA'].diurno], ['2026-11-01', 1, 160]);
  const s = R.nuoveRegole(att, { tariffaOnsite: 200 }, '', OGGI).regole;      // nessun cambio di compenso
  assert.deepEqual([s.dal, s.precedenti.length, s.tariffaOnsite], ['2026-11-01', 1, 200]);
  assert.deepEqual(R.nuoveRegole(att, { tariffe }, '2026-11-16', OGGI), { errore: 'Scegli un giorno dal 01/11/2026 a oggi.' });
  assert.deepEqual(R.nuoveRegole(att, { tariffe }, '2026-10-20', OGGI), { errore: 'Scegli un giorno dal 01/11/2026 a oggi.' });
  assert.deepEqual(R.nuoveRegole(R.complete({}), { tariffe }, '2026-11-16', OGGI), { errore: 'Scegli un giorno fino a oggi.' });
  assert.deepEqual(R.nuoveRegole(att, { tariffe }, '', OGGI), { errore: 'Scegli da quando valgono le regole.' });
});
test('periodiVersioni', () => {
  assert.deepEqual(R.periodiVersioni(att).map((p) => [p.dal, p.al]), [['', '2026-10-31'], ['2026-11-01', '']]);
});
test('alias', () => {
  assert.deepEqual(R.aliasDopoRinomina('Champions League', 'UEFA Champions League', []), ['Champions League']);
  assert.deepEqual(R.aliasDopoRinomina('UEFA Champions League', 'Champions League', ['Champions League']), ['UEFA Champions League']);
  assert.deepEqual(R.aliasDopoRinomina('', 'Coppa', []), []);
  assert.equal(R.aliasInConflitto([{ nome: 'A', alias: ['B'] }, { nome: 'B', alias: [] }]), 'B è già il nome di un\'altra competizione.');
  assert.equal(R.aliasInConflitto([{ nome: 'A', alias: ['X'] }, { nome: 'B', alias: ['X'] }]), 'X è già il nome di un\'altra competizione.');
  assert.equal(R.aliasInConflitto([{ nome: 'A', alias: ['X'] }, { nome: 'B', alias: [] }]), null);
});
test('nuovoContratto', () => {
  const op = { contratto: 'P.IVA' };
  assert.deepEqual(R.nuovoContratto(op, 'P.IVA', '', OGGI), { campi: {} });
  assert.deepEqual(R.nuovoContratto({ contratto: '' }, 'Coop', '', OGGI), { campi: { contratto: 'Coop' } });   // era da indicare: vale da sempre
  assert.deepEqual(R.nuovoContratto(op, 'Coop', '', OGGI), { errore: 'Scegli da quando vale il nuovo contratto.' });
  assert.deepEqual(R.nuovoContratto(op, 'Coop', '2026-11-10', OGGI), { campi: { contratto: 'Coop', contrattoDal: '2026-11-10', contrattiPrecedenti: [{ dal: '', contratto: 'P.IVA' }] } });
  const dopo = { contratto: 'Coop', contrattoDal: '2026-11-10', contrattiPrecedenti: [{ dal: '', contratto: 'P.IVA' }] };
  assert.deepEqual(R.nuovoContratto(dopo, 'P.IVA', '2026-11-10', OGGI), { campi: { contratto: 'P.IVA' } });    // correzione
  assert.deepEqual(R.nuovoContratto(dopo, 'P.IVA', '2026-11-09', OGGI), { errore: 'Scegli un giorno dal 10/11/2026 a oggi.' });
});
test('cambiNelPeriodo e datePerContratto', () => {
  const op = { nome: 'Mario Rossi', contratto: 'Coop', contrattoDal: '2026-11-10', contrattiPrecedenti: [{ dal: '', contratto: 'P.IVA' }] };
  assert.deepEqual(R.cambiNelPeriodo(att, [op], '2026-11-01', '2026-11-30'), ['Mario Rossi: Coop dal 10/11']);
  assert.deepEqual(R.cambiNelPeriodo(att, [op], '2026-10-01', '2026-11-30'), ['Regole dei compensi cambiate dal 01/11', 'Mario Rossi: Coop dal 10/11']);
  assert.deepEqual(R.datePerContratto(['2026-11-09', '2026-11-10', '2026-11-11'], op),
    [{ contratto: 'P.IVA', date: ['2026-11-09'] }, { contratto: 'Coop', date: ['2026-11-10', '2026-11-11'] }]);
  assert.equal(R.testoNonEliminabile('Mario Rossi'), 'Mario Rossi ha eventi o deployment: eliminarlo azzererebbe i suoi compensi nel Riepilogo. Disattivalo da Modifica → Attivo.');
});

test('complete: regole senza date di validità valgono da sempre e senza precedenti', () => {
  const c = R.complete({ tariffe: { 'P.IVA': { diurno: 150 } } });
  assert.deepEqual([c.dal, c.precedenti], ['', []]);
  assert.deepEqual(R.periodiVersioni({}).map((p) => [p.dal, p.al]), [['', '']]);
});

test('periodiVersioni: una versione precedente parziale esce con tutti i campi di compenso', () => {
  const parziale = { dal: '', tariffe: { 'P.IVA': { diurno: 130 } }, competizioni: [{ nome: 'Serie A', compenso: 'maggiorato' }] };
  const p = R.periodiVersioni({ dal: '2026-11-01', precedenti: [parziale] })[0].versione;
  assert.equal(p.tariffe['P.IVA'].diurno, 130);
  assert.equal(typeof p.tariffe['P.IVA'].notturno, 'number');
  assert.equal(typeof p.tariffe.Coop.diurno, 'number');
  assert.equal(typeof p.tariffe.Coop.maggiorato, 'number');
  assert.deepEqual([p.notteDa, p.notteA, p.anticipoOre], ['22:00', '06:00', 4]);
  const c = p.competizioni.find((x) => x.nome === 'Serie A');
  assert.deepEqual([c.compenso, typeof c.prima, Array.isArray(c.alias)], ['maggiorato', 'number', true]);
});

test('storiaContrattiPulita: tiene «da sempre» (dal vuoto) e le date, scarta il resto', () => {
  assert.deepEqual(R.storiaContrattiPulita([{ dal: '', contratto: 'P.IVA' }, { dal: '2026-09-01', contratto: 'Coop', extra: 1 }]),
    [{ dal: '', contratto: 'P.IVA' }, { dal: '2026-09-01', contratto: 'Coop' }]);
  assert.deepEqual(R.storiaContrattiPulita([null, { dal: '01/09/2026', contratto: 'Coop' }, { dal: '2026-09-01', contratto: 'Boh' }, { dal: 5, contratto: 'Coop' }, { contratto: 'Coop' }]), []);
  assert.deepEqual(R.storiaContrattiPulita(undefined), []);
  assert.deepEqual([R.giornoContratto('2026-09-01'), R.giornoContratto('x'), R.giornoContratto(undefined)], ['2026-09-01', '', '']);
});

// ---- ore prima e dopo dalla piattaforma (spec 2026-12-02-ore-dalla-piattaforma) ----
test('ore della piattaforma: ritrovo e fine dalla partita, prima di quelle della competizione', () => {
  const p = { tipo: 'partita', competizione: 'Serie A', data: '2026-12-20', orario: '20:45', convocazione: '', fine: '' };
  assert.equal(R.convocazione(Object.assign({}, p, { primaPiattaforma: 3, dopoPiattaforma: 2.5 }), regole), '17:45');
  assert.equal(R.fine(Object.assign({}, p, { primaPiattaforma: 3, dopoPiattaforma: 2.5 }), regole), '23:15');
  // null o assente: ore della competizione
  assert.equal(R.convocazione(Object.assign({}, p, { primaPiattaforma: null, dopoPiattaforma: null }), regole), '16:45');
  assert.equal(R.fine(p, regole), '22:45');
  // a mano vince sempre
  assert.equal(R.convocazione(Object.assign({}, p, { primaPiattaforma: 3, convocazione: '15:00' }), regole), '15:00');
  assert.equal(R.fine(Object.assign({}, p, { dopoPiattaforma: 2.5, fine: '23:59' }), regole), '23:59');
});

test('ore della piattaforma: mezzanotte e decimali', () => {
  const p = { tipo: 'partita', competizione: 'Serie A', data: '2026-12-20', orario: '01:00', convocazione: '', fine: '', primaPiattaforma: 4, dopoPiattaforma: 2 };
  assert.equal(R.convocazione(p, regole), '21:00');
  assert.equal(R.intervallo(p, regole).inizio, 21 * 60 - 1440);
  assert.equal(R.convocazione(Object.assign({}, p, { orario: '20:45', primaPiattaforma: 2.1 }), regole), '18:39');
});

test('ore della piattaforma: i turni remoti le ignorano', () => {
  const t = { tipo: 'supervisione', data: '2026-12-20', orario: '', convocazione: '10:00', fine: '', primaPiattaforma: 1, dopoPiattaforma: 1 };
  assert.equal(R.fine(t, regole), R.fine(Object.assign({}, t, { primaPiattaforma: undefined, dopoPiattaforma: undefined }), regole));
  assert.equal(R.fine(t, regole), '16:00');
});

test('notaRitrovo e notaFine dicono se le ore vengono dalla piattaforma', () => {
  assert.equal(R.notaRitrovo('20:45', '17:45', '', true), '(automatico 17:45, ore dalla piattaforma)');
  assert.equal(R.notaRitrovo('02:00', '22:00', '', true), '(automatico 22:00 del giorno prima, ore dalla piattaforma)');
  assert.equal(R.notaRitrovo('20:45', '16:45', ''), '(automatico 16:45)');
  assert.equal(R.notaFine('23:15', true), '(automatica 23:15, ore dalla piattaforma)');
  assert.equal(R.notaFine('22:45'), '(automatica 22:45)');
  assert.equal(R.notaFine(''), '');
});

test('aggiunteDopo: solo le competizioni arrivate dopo l\'apertura della bozza, non le mansioni né quelle tolte o rinominate', () => {
  const attuali = R.complete({ competizioni: [{ nome: 'Serie A', alias: ['Serie A TIM'] }, { nome: 'Ligue 1' }, { nome: 'Supercoppa Italiana', sport: 'Calcio', prima: 4, dopo: 2 }] }).competizioni;
  assert.deepEqual(R.aggiunteDopo(['Serie A TIM', 'Ligue 1', 'Remote TL', 'Remote Support'], attuali).map((c) => c.nome), ['Supercoppa Italiana']);
  assert.deepEqual(R.aggiunteDopo(['Serie A', 'Ligue 1', 'Supercoppa Italiana'], attuali), []);
});

test('aggiunteDopo: nella forma salvata', () => {
  const attuali = R.complete({ competizioni: [{ nome: 'Copa del Rey', sport: 'Calcio', compenso: 'notturno', prima: 3, dopo: 1, colore: '#2563eb', alias: ['Copa'] }] }).competizioni;
  assert.deepEqual(R.aggiunteDopo(['Remote TL', 'Remote Support'], attuali),
    [{ nome: 'Copa del Rey', sport: 'Calcio', compenso: 'notturno', prima: 3, dopo: 1, colore: '#2563eb', alias: ['Copa'] }]);
});
