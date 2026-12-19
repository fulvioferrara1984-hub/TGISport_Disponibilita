// Prove delle partite remote dalla piattaforma (app/partite-piattaforma.js): node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../app/comune.js');
require('../app/regole.js');
require('../app/building.js');
require('../app/partite-piattaforma.js');
const R = window.DO.regole;
const P = window.DO.partitePiattaforma;

const OGGI = '2026-11-06';
const REGOLE = R.complete({ competizioni: [{ nome: 'Serie A', sport: 'Calcio', prima: 4, dopo: 2 }, { nome: 'Champions League', sport: 'Calcio' }] });
const ev = (c) => Object.assign({ id: 'p1', codice: '2627-SA-042', competizione: 'SERIE A', round: '12', data: '2026-11-20', ko: '20:45',
  squadraA: 'VENEZIA', squadraB: 'NAPOLI', stato: 'CONFIRMED', modalita: 'REMOTE', attivita: 'MD' }, c);
const pa = (c) => Object.assign({ id: 'c1', tipo: 'partita', competizione: 'Serie A', round: '12', data: '2026-11-20', orario: '20:45',
  titolo: 'Venezia-Napoli', progettoId: 'p1', stato: 'assegnato', inviata: false, operatoreId: 'o1', convocazione: '', fine: '',
  // partita «dopo il rilascio» della v47: ore della piattaforma già scritte (null = la piattaforma non le ha)
  primaPiattaforma: null, dopoPiattaforma: null }, c);

test('finestra: 60 giorni compreso oggi', () => {
  assert.deepEqual(P.finestra('2026-11-06'), { da: '2026-11-06', a: '2027-01-04' });
});

test('nomeCompetizione', () => {
  assert.equal(P.nomeCompetizione(ev(), [], REGOLE), 'Serie A');
  assert.equal(P.nomeCompetizione(ev({ competizione: 'UEFA CHAMPIONS LEAGUE' }), [{ nome: 'UEFA CHAMPIONS LEAGUE', nomeDisponibilita: 'Champions League' }], REGOLE), 'Champions League');
  assert.equal(P.nomeCompetizione(ev({ competizione: 'UEFA YOUTH LEAGUE' }), [], REGOLE), '');
  const mansione = R.complete(REGOLE).competizioni.find((c) => c.mansione).nome;
  assert.equal(P.nomeCompetizione(ev({ competizione: mansione }), [], REGOLE), '');
});

test('titoloPiattaforma', () => {
  assert.equal(P.titoloPiattaforma(ev()), 'VENEZIA – NAPOLI');
  assert.equal(P.titoloPiattaforma(ev({ squadraA: '', squadraB: '' })), 'SERIE A');
});

test('partitaDa', () => {
  const p = P.partitaDa(ev(), 'Serie A', REGOLE);
  assert.equal(p.tipo, 'partita');
  assert.equal(p.competizione, 'Serie A');
  assert.equal(p.sport, 'Calcio');
  assert.equal(p.round, '12');
  assert.equal(p.data, '2026-11-20');
  assert.equal(p.orario, '20:45');
  assert.equal(p.titolo, 'VENEZIA – NAPOLI');
  assert.equal(p.progettoId, 'p1');
  assert.equal(p.convocazione, '');
  assert.equal(p.fine, '');
  assert.equal(p.note, '');
  assert.equal(p.gettone, '');
  assert.equal(p.daSostituire, false);
  assert.equal(p.convocazioneCalcolata, R.convocazione(p, REGOLE));
  assert.equal(p.fineCalcolata, R.fine(p, REGOLE));
  assert.equal(P.partitaDa(ev({ ko: '' }), 'Serie A', REGOLE).orario, '');
});

test('allineamento: KO cambiato su partita non inviata', () => {
  const a = P.allineamento(pa(), ev({ ko: '18:00' }), REGOLE, OGGI);
  assert.equal(a.campi.orario, '18:00');
  assert.equal(a.rimanda, false);
  assert.equal(a.nota, 'Dalla piattaforma: KO 20:45 → 18:00');
  assert.equal(a.campi.convocazioneCalcolata, '14:00');
  assert.ok(a.campi.fineCalcolata);
});

test('allineamento: KO cambiato su partita inviata', () => {
  const a = P.allineamento(pa({ inviata: true, stato: 'confermato' }), ev({ ko: '18:00' }), REGOLE, OGGI);
  assert.equal(a.campi.inviata, false);
  assert.equal(a.campi.stato, 'assegnato');
  assert.equal(a.campi.risposta, '');
  assert.equal(a.rimanda, true);
  assert.ok(a.nota.endsWith(': convocazione da rimandare'));
});

test('allineamento: stesso KO in un altro formato', () => {
  assert.equal(P.allineamento(pa({ orario: '08:45' }), ev({ ko: '8:45' }), REGOLE, OGGI), null);
  assert.equal(P.allineamento(pa({ orario: '20:45' }), ev({ ko: '8:45' }), REGOLE, OGGI).campi.orario, '08:45');
});

test('allineamento: KO vuoto non cancella', () => {
  assert.equal(P.allineamento(pa(), ev({ ko: '' }), REGOLE, OGGI), null);
});

test('allineamento: nomi uguali a meno di maiuscole e trattini', () => {
  assert.equal(P.allineamento(pa(), ev(), REGOLE, OGGI), null);
  const a = P.allineamento(pa({ titolo: 'Rennais-Olympiacos', inviata: true, stato: 'confermato' }), ev({ squadraA: 'STADE RENNAIS', squadraB: 'OLYMPIACOS' }), REGOLE, OGGI);
  assert.equal(a.campi.titolo, 'STADE RENNAIS – OLYMPIACOS');
  assert.equal(a.rimanda, false);
});

test('allineamento: data e round', () => {
  const a = P.allineamento(pa({ data: '2026-11-20' }), ev({ data: '2026-11-21' }), REGOLE, OGGI);
  assert.equal(a.campi.data, '2026-11-21');
  assert.match(a.nota, /data 20\/11 → 21\/11/);
  assert.equal(P.allineamento(pa(), ev({ data: '2026-11-01' }), REGOLE, OGGI), null);
  assert.equal(P.allineamento(pa(), ev({ round: '' }), REGOLE, OGGI), null);
  assert.equal(P.allineamento(pa(), ev({ round: '13' }), REGOLE, OGGI).campi.round, '13');
});

test('allineamento: ritrovo e fine scritti a mano restano', () => {
  const a = P.allineamento(pa({ convocazione: '16:00' }), ev({ ko: '18:00' }), REGOLE, OGGI);
  ['convocazione', 'fine', 'operatoreId', 'gettone', 'note', 'building'].forEach((k) => assert.ok(!(k in a.campi), k));
});

test('collegamento', () => {
  const nulla = P.collegamento(pa({ progettoId: undefined }), ev(), REGOLE, OGGI);
  assert.equal(nulla.campi.progettoId, 'p1');
  assert.equal(nulla.nota, 'Collegata alla piattaforma (2627-SA-042)');
  const ko = P.collegamento(pa(), ev({ ko: '18:00' }), REGOLE, OGGI);
  assert.equal(ko.nota, 'Collegata alla piattaforma (2627-SA-042); Dalla piattaforma: KO 20:45 → 18:00');
  assert.equal(ko.campi.orario, '18:00');
});

test('NOTE', () => {
  assert.equal(P.NOTE.creata('X'), 'Creata dalla piattaforma (X)');
  assert.equal(P.NOTE.creata(''), 'Creata dalla piattaforma');
  assert.equal(P.NOTE.annullata('evento annullato'), 'Annullata dalla piattaforma: evento annullato');
});

// ---- il giro ----
const ORA = '10:00';
const COMP = [];
const giro = (c) => P.giro(Object.assign({ progetti: [], letti: {}, partite: [], competizioniPiattaforma: COMP, regole: REGOLE, oggi: OGGI, ora: ORA }, c));
const vuote = (a) => Object.keys(a).forEach((k) => assert.equal(a[k].length, 0, k));
const lib = (c) => pa(Object.assign({ progettoId: '' }, c));
const annullataDal = (testo, c) => pa(Object.assign({ stato: 'annullato', storico: [{ quando: 'x', testo: 'Creato' }, { quando: 'y', testo }] }, c));

test('giro: crea l\'evento senza partite', () => {
  const a = giro({ progetti: [ev()] });
  assert.equal(a.crea.length, 1);
  assert.equal(a.crea[0].campi.progettoId, 'p1');
  assert.equal(a.crea[0].evento.id, 'p1');
});

test('giro: bordi della finestra', () => {
  assert.equal(giro({ progetti: [ev({ data: '2027-01-04' })] }).crea.length, 1);
  assert.equal(giro({ progetti: [ev({ data: '2027-01-05' })] }).crea.length, 0);
  assert.equal(giro({ progetti: [ev({ data: '2026-11-05' })] }).crea.length, 0);
});

test('giro: esclusi', () => {
  [{ modalita: 'ON-SITE' }, { modalita: 'FLYKIT' }, { modalita: 'TBC' }, { stato: 'TBC' }, { stato: 'CANCELLED' }, { attivita: 'MD-1' }]
    .forEach((c) => vuote(giro({ progetti: [ev(c)] })));
});

test('giro: evento senza orario: niente partita, dubbio o competizione sconosciuta finché il KO non arriva', () => {
  ['', null, undefined, 'TBC'].forEach((ko) => {
    vuote(giro({ progetti: [ev({ ko })] }));
    vuote(giro({ progetti: [ev({ ko, squadraA: 'STADE RENNAIS', squadraB: 'OLYMPIACOS' })], partite: [lib({ titolo: 'Rennais-Olympiacos' })] }));
    vuote(giro({ progetti: [ev({ ko, competizione: 'UEFA YOUTH LEAGUE' })] }));
  });
  assert.equal(giro({ progetti: [ev({ ko: '18:00' })] }).crea[0].campi.orario, '18:00');
});

test('giro: evento senza orario: una partita già in Disponibilità con le stesse squadre si collega e tiene il suo orario', () => {
  const a = giro({ progetti: [ev({ ko: '' })], partite: [lib()] });
  assert.equal(a.collega.length, 1);
  assert.equal(a.collega[0].campi.progettoId, 'p1');
  assert.equal('orario' in a.collega[0].campi, false);
});

test('giro: già iniziata non si crea', () => {
  assert.equal(giro({ progetti: [ev({ data: OGGI, ko: '09:00' })] }).crea.length, 0);
});

test('giro: collega per giorno e squadre', () => {
  const a = giro({ progetti: [ev()], partite: [lib({ titolo: 'Venezia - Napoli' })] });
  assert.equal(a.collega.length, 1);
  assert.equal(a.collega[0].partita.id, 'c1');
  assert.equal(a.collega[0].campi.progettoId, 'p1');
  assert.equal(a.crea.length, 0);
});

test('giro: una partita libera già iniziata oggi non si tocca e l\'evento non fa doppioni', () => {
  const iniziata = lib({ data: OGGI, orario: '09:00', inviata: true });
  vuote(giro({ progetti: [ev({ data: OGGI, ko: '20:45' })], partite: [iniziata] }));
  // se non è ancora iniziata si collega come sempre
  assert.equal(giro({ progetti: [ev({ data: OGGI, ko: '20:45' })], partite: [lib({ data: OGGI, orario: '20:45' })] }).collega.length, 1);
});

test('giro: due partite della stessa partita si collegano entrambe', () => {
  const a = giro({ progetti: [ev()], partite: [lib(), lib({ id: 'c2' })] });
  assert.equal(a.collega.length, 2);
  assert.equal(a.dubbi.length, 0);
});

test('giro: una partita collegata a un altro evento non si ricollega', () => {
  const a = giro({ progetti: [ev()], partite: [pa({ progettoId: 'p2' })], letti: {} });
  assert.equal(a.collega.length, 0);
  assert.equal(a.crea.length, 1);
});

test('giro: dubbio con nomi diversi', () => {
  const a = giro({ progetti: [ev({ squadraA: 'STADE RENNAIS', squadraB: 'OLYMPIACOS' })], partite: [lib({ titolo: 'Rennais-Olympiacos' })] });
  assert.deepEqual(a.dubbi[0].candidate.map((x) => x.id), ['c1']);
  assert.equal(a.crea.length, 0);
  assert.equal(a.collega.length, 0);
});

test('giro: due eventi sulla stessa partita libera', () => {
  const a = giro({ progetti: [ev(), ev({ id: 'p2' })], partite: [lib()] });
  assert.equal(a.dubbi.length, 2);
  assert.equal(a.collega.length, 0);
  assert.equal(a.crea.length, 0);
});

test('giro: partita con le squadre di un altro evento del giorno non è candidata', () => {
  const tbc = ev({ id: 'p2', stato: 'TBC', squadraA: 'VERONA', squadraB: 'LECCE' });
  const inter = ev({ squadraA: 'INTER', squadraB: 'MILAN' });
  const a = giro({ progetti: [tbc, inter], partite: [lib({ titolo: 'Verona-Lecce' })] });
  assert.equal(a.dubbi.length, 0);
  assert.equal(a.crea.length, 1);
  assert.equal(a.crea[0].evento.id, 'p1');
});

test('giro: competizione rinominata, il nome vecchio crea la partita sotto il nome in vigore', () => {
  const rinominate = R.complete({ competizioni: [{ nome: 'Serie A Enilive', alias: ['Serie A'], sport: 'Calcio', prima: 4, dopo: 2 }] });
  const a = giro({ progetti: [ev()], regole: rinominate, competizioniPiattaforma: [{ nome: 'SERIE A', nomeDisponibilita: 'Serie A' }] });
  assert.equal(a.sconosciute.length, 0);
  assert.equal(a.crea.length, 1);
  assert.equal(a.crea[0].campi.competizione, 'Serie A Enilive');
  assert.equal(a.crea[0].campi.progettoId, 'p1');
  assert.equal(P.nomeCompetizione(ev(), [], rinominate), 'Serie A Enilive');
  // una partita libera ancora col nome vecchio, di altre squadre, resta candidata dubbia
  const b = giro({ progetti: [ev()], regole: rinominate, partite: [lib({ competizione: 'Serie A', titolo: 'Roma-Lazio' })] });
  assert.equal(b.dubbi.length, 1);
});

test('giro: competizione sconosciuta', () => {
  const a = giro({ progetti: [ev({ competizione: 'UEFA YOUTH LEAGUE' })] });
  assert.equal(a.sconosciute[0].evento.id, 'p1');
  assert.equal(a.crea.length, 0);
});

test('giro: allinea la partita collegata', () => {
  assert.equal(giro({ progetti: [ev({ ko: '18:00' })], partite: [pa()] }).allinea.length, 1);
  const a = giro({ progetti: [ev({ ko: '18:00', stato: 'TBC' })], partite: [pa()] });
  assert.equal(a.allinea.length, 1);
  assert.equal(a.allinea[0].campi.orario, '18:00');
  vuote(giro({ progetti: [ev()], partite: [pa()] }));
});

test('giro: annulla la non inviata, rivede l\'inviata', () => {
  const nonInv = giro({ progetti: [ev({ stato: 'CANCELLED' })], partite: [pa()] });
  assert.equal(nonInv.annulla[0].nota, 'Annullata dalla piattaforma: evento annullato');
  assert.equal(nonInv.annulla[0].partita.id, 'c1');
  const inv = giro({ progetti: [ev({ stato: 'CANCELLED' })], partite: [pa({ inviata: true, stato: 'convocato' })] });
  assert.equal(inv.daRivedere[0].motivo, 'annullato nella piattaforma');
  assert.equal(inv.annulla.length, 0);
  const onsite = giro({ progetti: [ev({ modalita: 'ON-SITE' })], partite: [pa()] });
  assert.equal(onsite.annulla[0].nota, 'Annullata dalla piattaforma: evento non più remoto');
  assert.equal(giro({ progetti: [ev({ modalita: 'FLYKIT' })], partite: [pa({ inviata: true })] }).daRivedere[0].motivo, 'non più remoto nella piattaforma');
  const el = giro({ letti: { p1: null }, partite: [pa()] });
  assert.equal(el.annulla[0].nota, 'Annullata dalla piattaforma: evento eliminato');
  assert.equal(el.annulla[0].partita.id, 'c1');
  assert.equal(giro({ letti: { p1: null }, partite: [pa({ inviata: true })] }).daRivedere[0].motivo, 'eliminato nella piattaforma');
  assert.equal(giro({ letti: { p1: null }, partite: [pa({ inviata: true })] }).daRivedere[0].evento, null);
  // già annullata a mano: nulla
  vuote(giro({ progetti: [ev({ stato: 'CANCELLED' })], partite: [annullataDal('Annullato')] }));
});

test('giro: lettura non riuscita non tocca nulla', () => {
  vuote(giro({ partite: [pa({ progettoId: 'p9' })] }));
  vuote(giro({ progetti: [ev({ id: 'p8', modalita: 'ON-SITE' })], letti: {}, partite: [pa({ progettoId: 'p9' })] }));
});

test('giro: ripristino solo dopo un annullamento del giro', () => {
  const dalGiro = annullataDal('Annullata dalla piattaforma: evento annullato');
  const r = giro({ progetti: [ev()], partite: [dalGiro] });
  assert.equal(r.ripristina[0].campi.stato, 'assegnato');
  assert.equal(r.ripristina[0].nota, 'Ripristinata dalla piattaforma: evento confermato di nuovo');
  assert.equal(giro({ progetti: [ev()], partite: [Object.assign({}, dalGiro, { operatoreId: '' })] }).ripristina[0].campi.stato, 'da-assegnare');
  ['Annullato', 'Modificato'].forEach((t) => vuote(giro({ progetti: [ev()], partite: [annullataDal(t)] })));
  // evento non più confermato: resta annullata
  vuote(giro({ progetti: [ev({ stato: 'TBC' })], partite: [dalGiro] }));
});

test('giro: modalità TBC → nulla', () => {
  vuote(giro({ progetti: [ev({ modalita: 'TBC', ko: '18:00' })], partite: [pa()] }));
  vuote(giro({ progetti: [ev({ modalita: 'TBC', stato: 'CANCELLED' })], partite: [pa()] }));
});

test('giro: partita già iniziata non si tocca', () => {
  const p = pa({ data: OGGI, orario: '09:30', convocazione: '09:00' });
  vuote(giro({ progetti: [ev({ data: OGGI, ko: '12:00' })], partite: [p] }));
  vuote(giro({ progetti: [ev({ data: OGGI, stato: 'CANCELLED' })], partite: [p] }));
});

test('giro: partita passata non si tocca', () => {
  vuote(giro({ progetti: [], letti: { p1: null }, partite: [pa({ data: '2026-11-01' })] }));
});

test('giro: evento in letti fuori finestra segue la partita ma non crea', () => {
  const a = giro({ letti: { p1: ev({ data: '2026-12-26' }) }, partite: [pa()] });
  assert.equal(a.allinea.length, 1);
  assert.equal(a.allinea[0].campi.data, '2026-12-26');
  assert.equal(giro({ letti: { p1: ev({ data: '2026-11-20' }) }, partite: [] }).crea.length, 0);
});

test('daRileggere', () => {
  assert.deepEqual(P.daRileggere([pa({ progettoId: 'p2' })], [], OGGI), ['p2']);
  assert.deepEqual(P.daRileggere([pa({ progettoId: 'p2' })], [ev({ id: 'p2' })], OGGI), []);
  assert.deepEqual(P.daRileggere([pa({ progettoId: 'p2', data: '2026-11-01' })], [], OGGI), []);
  assert.deepEqual(P.daRileggere([annullataDal('Annullato', { progettoId: 'p2' })], [], OGGI), []);
  assert.deepEqual(P.daRileggere([annullataDal('Annullata dalla piattaforma: evento eliminato', { progettoId: 'p2' })], [], OGGI), ['p2']);
  assert.deepEqual(P.daRileggere([pa({ progettoId: 'p2' }), pa({ id: 'c2', progettoId: 'p2' }), pa({ id: 'c3', progettoId: '' })], [], OGGI), ['p2']);
  assert.deepEqual(P.daRileggere([pa({ progettoId: 'p2', tipo: 'turno' })], [], OGGI), []);
});

test('atteso', () => {
  assert.deepEqual(P.atteso(pa({ progettoId: undefined, inviata: undefined })),
    { progettoId: '', data: '2026-11-20', titolo: 'Venezia-Napoli', orario: '20:45', inviata: false, stato: 'assegnato', convocazione: '', fine: '',
      primaPiattaforma: null, dopoPiattaforma: null });
});

test('atteso: anche le ore della piattaforma, assente diverso da null', () => {
  const a = P.atteso(pa({ primaPiattaforma: 3, dopoPiattaforma: 2.5 }));
  assert.deepEqual([a.primaPiattaforma, a.dopoPiattaforma], [3, 2.5]);
  const v = P.atteso(vecchia());
  assert.ok('primaPiattaforma' in v && 'dopoPiattaforma' in v);
  assert.deepEqual([v.primaPiattaforma, v.dopoPiattaforma], [undefined, undefined]);
});

test('testoAvviso', () => {
  assert.equal(P.testoAvviso({ create: 3, collegate: 2, aggiornate: 1, rimandate: 1, annullate: 1 }),
    'Dalla piattaforma: 3 partite create, 2 collegate, 1 aggiornata, 1 da rimandare, 1 annullata.');
  assert.equal(P.testoAvviso({ create: 1 }), 'Dalla piattaforma: 1 partita creata.');
  assert.equal(P.testoAvviso({ collegate: 2 }), 'Dalla piattaforma: 2 partite collegate.');
  assert.equal(P.testoAvviso({ ripristinate: 1, nonRiuscite: 2 }), 'Dalla piattaforma: 1 partita ripristinata, 2 non riuscite.');
  assert.equal(P.testoAvviso({ nonRiuscite: 1 }), 'Dalla piattaforma: 1 partita non riuscita.');
  assert.equal(P.testoAvviso({ create: 0 }), '');
  assert.equal(P.testoAvviso({}), '');
});

test('puoScrivere', () => {
  assert.equal(P.puoScrivere({ solaLettura: false, sincronizzato: true }), true);
  assert.equal(P.puoScrivere({ solaLettura: true, sincronizzato: true }), false);
  assert.equal(P.puoScrivere({ solaLettura: false, sincronizzato: false }), false);
  assert.equal(P.puoScrivere({}), false);
});

test('conScritte: sovrappone i campi scritti dal giro alle partite in memoria, senza toccare le altre', () => {
  const eventi = [{ id: 'a', orario: '20:45', stato: 'assegnato' }, { id: 'b', orario: '15:00' }];
  const v = P.conScritte(eventi, { a: { orario: '21:00', convocazioneCalcolata: '17:00' }, z: { orario: '10:00' } });
  assert.deepEqual(v, [{ id: 'a', orario: '21:00', stato: 'assegnato', convocazioneCalcolata: '17:00' }, { id: 'b', orario: '15:00' }]);
  assert.equal(eventi[0].orario, '20:45');
  assert.equal(P.conScritte(eventi, {})[1], eventi[1]);
  assert.deepEqual(P.conScritte(eventi, undefined), eventi);
});

// ---------- minori della revisione ----------
test('allineamento: nota con tutte le parti, nell\'ordine KO, data, squadre, round', () => {
  const a = P.allineamento(pa({ inviata: true, stato: 'confermato' }),
    ev({ ko: '18:00', data: '2026-11-21', squadraA: 'STADE RENNAIS', squadraB: 'OLYMPIACOS', round: '13' }), REGOLE, OGGI);
  assert.equal(a.nota, 'Dalla piattaforma: KO 20:45 → 18:00, data 20/11 → 21/11, squadre Venezia-Napoli → STADE RENNAIS – OLYMPIACOS, round 12 → 13: convocazione da rimandare');
  assert.equal(a.rimanda, true);
});

test('allineamento: senza valore di prima la nota non ha la freccia né spazi doppi', () => {
  assert.equal(P.allineamento(pa({ round: '' }), ev(), REGOLE, OGGI).nota, 'Dalla piattaforma: round 12');
  assert.equal(P.allineamento(pa({ titolo: '' }), ev(), REGOLE, OGGI).nota, 'Dalla piattaforma: squadre VENEZIA – NAPOLI');
  assert.equal(P.allineamento(pa({ orario: '' }), ev(), REGOLE, OGGI).nota, 'Dalla piattaforma: KO 20:45');
  assert.equal(P.allineamento(pa({ data: '' }), ev(), REGOLE, OGGI).nota, 'Dalla piattaforma: data 20/11');
});

test('allineamento: inviata con ritrovo scritto a mano e KO cambiato resta da rimandare, il ritrovo non si tocca', () => {
  const a = P.allineamento(pa({ inviata: true, stato: 'confermato', convocazione: '16:00' }), ev({ ko: '18:00' }), REGOLE, OGGI);
  assert.equal(a.rimanda, true);
  assert.ok(!('convocazione' in a.campi));
  assert.equal(a.campi.inviata, false);
});

test('allineamento: su una partita annullata non rimanda nulla', () => {
  const a = P.allineamento(pa({ inviata: true, stato: 'annullato' }), ev({ ko: '18:00' }), REGOLE, OGGI);
  assert.equal(a.rimanda, false);
  assert.ok(!('inviata' in a.campi));
  assert.ok(!a.nota.includes('da rimandare'));
});

test('giro: il ripristino allinea anche i campi cambiati nel frattempo', () => {
  const r = giro({ progetti: [ev({ ko: '18:00' })], partite: [annullataDal('Annullata dalla piattaforma: evento annullato')] });
  assert.equal(r.ripristina[0].campi.stato, 'assegnato');
  assert.equal(r.ripristina[0].campi.orario, '18:00');
  assert.equal(r.ripristina[0].nota, 'Ripristinata dalla piattaforma: evento confermato di nuovo; Dalla piattaforma: KO 20:45 → 18:00');
});

test('giro: una vigilia confermata non ripristina una partita annullata dal giro', () => {
  vuote(giro({ progetti: [ev({ attivita: 'MD-1' })], partite: [annullataDal('Annullata dalla piattaforma: evento annullato')] }));
});

// Eventi senza operatore (spec della piattaforma 2026-11-27-fase5-senza-operatore): con la spunta No operator needed
// l'evento remoto si comporta come «non più remoto»
test('giro: evento senza operatore non crea né collega', () => {
  vuote(giro({ progetti: [ev({ senzaOperatore: true })] }));
  vuote(giro({ progetti: [ev({ senzaOperatore: true })], partite: [lib()] }));
});

test('giro: la partita libera di un evento senza operatore non è candidata di un altro', () => {
  const a = giro({ progetti: [ev({ senzaOperatore: true }), ev({ id: 'p2', squadraA: 'ROMA', squadraB: 'LAZIO' })], partite: [lib()] });
  assert.equal(a.dubbi.length, 0);
  assert.equal(a.collega.length, 0);
});

test('giro: senza operatore annulla la non inviata, rivede l\'inviata', () => {
  const nonInv = giro({ progetti: [ev({ senzaOperatore: true })], partite: [pa()] });
  assert.equal(nonInv.annulla[0].nota, 'Annullata dalla piattaforma: operatore non richiesto');
  assert.equal(nonInv.allinea.length, 0);
  const inv = giro({ progetti: [ev({ senzaOperatore: true, ko: '18:00' })], partite: [pa({ inviata: true, stato: 'convocato' })] });
  assert.equal(inv.daRivedere[0].motivo, 'operatore non richiesto nella piattaforma');
  assert.equal(inv.annulla.length, 0);
  assert.equal(inv.allinea.length, 0);
});

test('giro: annullato e senza operatore dice annullato', () => {
  const a = giro({ progetti: [ev({ stato: 'CANCELLED', senzaOperatore: true })], partite: [pa({ inviata: true, stato: 'convocato' })] });
  assert.equal(a.daRivedere[0].motivo, 'annullato nella piattaforma');
});

test('giro: tolta la spunta, la partita annullata dal giro torna', () => {
  const dalGiro = annullataDal('Annullata dalla piattaforma: operatore non richiesto');
  // l'evento non ha mai smesso di essere confermato: la nota dice che l'operatore serve di nuovo
  assert.equal(giro({ progetti: [ev()], partite: [dalGiro] }).ripristina[0].nota, 'Ripristinata dalla piattaforma: operatore di nuovo richiesto');
  vuote(giro({ progetti: [ev({ senzaOperatore: true })], partite: [dalGiro] }));
});

test('giro: senza operatore, annullata a mano mai toccata', () => {
  vuote(giro({ progetti: [ev({ senzaOperatore: true })], partite: [annullataDal('Annullato')] }));
});

test('giro: una partita annullata dal supervisore non torna con l\'evento confermato di nuovo', () => {
  const dalSupervisore = annullataDal('Annullato dal supervisore: annullato nella piattaforma');
  const g = giro({ progetti: [ev()], partite: [dalSupervisore] });
  assert.deepEqual(g.ripristina, []);
  vuote(g);
});

test('giro: senzaOperatore assente o non vero come oggi', () => {
  assert.equal(giro({ progetti: [ev({ senzaOperatore: 'si' })] }).crea.length, 1);
  assert.equal(giro({ progetti: [ev({ senzaOperatore: false })] }).crea.length, 1);
});

// ---- ore prima e dopo dalla piattaforma (spec 2026-12-02-ore-dalla-piattaforma) ----
const COMP_ORE = [{ nome: 'SERIE A', nomeDisponibilita: '', orePrima: 3, oreDopo: 2.5 }];
// partita collegata prima del rilascio della v47: senza i due campi
const vecchia = (c) => { const p = pa(c); delete p.primaPiattaforma; delete p.dopoPiattaforma; return p; };

test('orePiattaforma: evento, poi competizione, poi null; tetto 12', () => {
  assert.deepEqual(P.orePiattaforma(ev({ orePrima: 5, oreDopo: null }), COMP_ORE), { prima: 5, dopo: 2.5 });
  assert.deepEqual(P.orePiattaforma(ev(), COMP_ORE), { prima: 3, dopo: 2.5 });
  // competizione della piattaforma senza ore: null (valgono quelle di Disponibilità)
  assert.deepEqual(P.orePiattaforma(ev(), [{ nome: 'SERIE A', nomeDisponibilita: '', orePrima: null, oreDopo: null }]), { prima: null, dopo: null });
  // competizione non trovata (es. rinominata nella piattaforma: gli eventi tengono il nome vecchio): sconosciute, undefined
  assert.deepEqual(P.orePiattaforma(ev(), []), { prima: undefined, dopo: undefined });
  assert.deepEqual(P.orePiattaforma(ev({ orePrima: 20, oreDopo: '4' }), []), { prima: 12, dopo: undefined });
  assert.deepEqual(P.orePiattaforma(ev({ orePrima: -1 }), null), { prima: undefined, dopo: undefined });
});

test('partitaDa: ore della piattaforma sulla partita e nel ritrovo calcolato', () => {
  const p = P.partitaDa(ev(), 'Serie A', REGOLE, { prima: 3, dopo: 2.5 });
  assert.deepEqual([p.primaPiattaforma, p.dopoPiattaforma, p.convocazioneCalcolata, p.fineCalcolata], [3, 2.5, '17:45', '23:15']);
  const n = P.partitaDa(ev(), 'Serie A', REGOLE);
  assert.deepEqual([n.primaPiattaforma, n.dopoPiattaforma, n.convocazioneCalcolata], [null, null, '16:45']);
});

test('allineamento: ore cambiate su partita inviata → da rimandare con la nota', () => {
  const a = P.allineamento(pa({ inviata: true, stato: 'confermato', primaPiattaforma: 4, dopoPiattaforma: 2 }), ev(), REGOLE, OGGI, { ore: { prima: 3, dopo: 2 } });
  assert.equal(a.campi.primaPiattaforma, 3);
  assert.equal(a.campi.convocazioneCalcolata, '17:45');
  assert.equal(a.rimanda, true);
  assert.match(a.nota, /ore prima 4 → 3: convocazione da rimandare$/);
  assert.doesNotMatch(a.nota, /ore dopo/);
});

test('allineamento: nota delle ore con la virgola, Disponibilità per null, vecchio assente senza freccia', () => {
  const a = P.allineamento(pa({ primaPiattaforma: 4, dopoPiattaforma: 2 }), ev(), REGOLE, OGGI, { ore: { prima: null, dopo: 2.5 } });
  assert.equal(a.nota, 'Dalla piattaforma: ore prima 4 → Disponibilità, ore dopo 2 → 2,5');
  // da assente a null non cambia nulla (ore di Disponibilità prima e dopo): il campo si scrive, la nota non lo dice
  const b = P.allineamento(vecchia(), ev({ ko: '18:00' }), REGOLE, OGGI, { ore: { prima: 3, dopo: null } });
  assert.equal(b.nota, 'Dalla piattaforma: KO 20:45 → 18:00, ore prima 3');
  assert.equal(b.campi.dopoPiattaforma, null);
});

test('nota delle ore: decimali arrotondati a due cifre', () => {
  const a = P.allineamento(pa({ primaPiattaforma: 0 }), ev(), REGOLE, OGGI, { ore: { prima: 1.3333333333, dopo: null } });
  assert.equal(a.nota, 'Dalla piattaforma: ore prima 0 → 1,33');
  assert.equal(a.campi.primaPiattaforma, 1.3333333333);
});

test('collegamento senza ore nella piattaforma: i campi si scrivono, la nota dice solo il collegamento', () => {
  const c = P.collegamento(vecchia({ progettoId: '' }), ev(), REGOLE, OGGI, { prima: null, dopo: null });
  assert.equal(c.nota, 'Collegata alla piattaforma (2627-SA-042)');
  assert.deepEqual([c.campi.primaPiattaforma, c.campi.dopoPiattaforma, c.rimanda], [null, null, false]);
  // allineamento con le sole ore da assenti a null: si scrivono con una nota chiara
  const a = P.allineamento(vecchia(), ev(), REGOLE, OGGI, { ore: { prima: null, dopo: null } });
  assert.equal(a.nota, 'Dalla piattaforma: nessuna ora, restano quelle di Disponibilità');
  // se l'operatore aveva altri orari (ripristino da backup) la convocazione torna da inviare e la nota dice perché
  const r = P.collegamento(vecchia({ progettoId: '', inviata: true, stato: 'confermato', convocazioneCalcolata: '17:45', fineCalcolata: '23:15' }),
    ev(), REGOLE, OGGI, { prima: null, dopo: null });
  assert.equal(r.rimanda, true);
  assert.equal(r.nota, 'Collegata alla piattaforma (2627-SA-042); Dalla piattaforma: ore prima Disponibilità, ore dopo Disponibilità: convocazione da rimandare');
});

test('allineamento: ore cambiate con ritrovo e fine a mano → campi aggiornati, niente da rimandare', () => {
  const a = P.allineamento(pa({ inviata: true, stato: 'confermato', convocazione: '15:00', fine: '23:00', primaPiattaforma: 4, dopoPiattaforma: 2 }), ev(), REGOLE, OGGI, { ore: { prima: 3, dopo: 1 } });
  assert.deepEqual([a.campi.primaPiattaforma, a.campi.dopoPiattaforma, a.rimanda], [3, 1, false]);
});

test('allineamento: senza ore (opz assente) come prima della v47', () => {
  assert.equal(P.allineamento(pa({ primaPiattaforma: 4 }), ev(), REGOLE, OGGI), null);
  assert.equal(P.allineamento(pa({ primaPiattaforma: 3, dopoPiattaforma: 2.5 }), ev(), REGOLE, OGGI, { ore: { prima: 3, dopo: 2.5 } }), null);
});

test('passaggio: inviata senza campi resta com\'è; non inviata li riceve', () => {
  assert.equal(P.allineamento(vecchia({ inviata: true, stato: 'confermato' }), ev(), REGOLE, OGGI, { ore: { prima: 3, dopo: 2.5 } }), null);
  const a = P.allineamento(vecchia(), ev(), REGOLE, OGGI, { ore: { prima: null, dopo: null } });
  assert.deepEqual([a.campi.primaPiattaforma, a.campi.dopoPiattaforma, a.rimanda], [null, null, false]);
  assert.equal(a.campi.convocazioneCalcolata, '16:45');
});

test('passaggio: le tre competizioni rimandate prendono le ore anche se inviate', () => {
  for (const nome of ['BEACH ELITE', 'Women Club World Champ', 'MEN CLUB WORLD CHAMP']) {
    const a = P.allineamento(vecchia({ inviata: true, stato: 'confermato' }), ev({ competizione: nome }), REGOLE, OGGI, { ore: { prima: 3, dopo: 2.5 } });
    assert.equal(a.rimanda, true, nome);
    assert.equal(a.campi.primaPiattaforma, 3, nome);
  }
  // con le stesse ore di Disponibilità non c'è nulla da rimandare
  const uguale = P.allineamento(vecchia({ inviata: true, stato: 'confermato' }), ev({ competizione: 'BEACH ELITE' }), REGOLE, OGGI, { ore: { prima: 4, dopo: 2 } });
  assert.deepEqual([uguale.campi.primaPiattaforma, uguale.rimanda], [4, false]);
});

test('passaggio: bloccata con KO cambiato prende le ore nello stesso giro', () => {
  const a = P.allineamento(vecchia({ inviata: true, stato: 'confermato' }), ev({ ko: '21:00' }), REGOLE, OGGI, { ore: { prima: 3, dopo: 2.5 } });
  assert.equal(a.rimanda, true);
  assert.deepEqual([a.campi.orario, a.campi.primaPiattaforma, a.campi.convocazioneCalcolata], ['21:00', 3, '18:00']);
});

test('collegamento dopo il rilascio: partita inviata senza campi prende le ore', () => {
  const c = P.collegamento(vecchia({ progettoId: '', inviata: true, stato: 'confermato' }), ev(), REGOLE, OGGI, { prima: 3, dopo: 2.5 });
  assert.equal(c.campi.primaPiattaforma, 3);
  assert.equal(c.rimanda, true);
});

test('collegamento dopo un ripristino da backup: l\'operatore ha già gli orari della piattaforma, niente da rimandare', () => {
  // il backup non ha progettoId né ore: la partita torna libera, con ritrovo e fine dati all'operatore (colonne G e I)
  const ripristinata = vecchia({ progettoId: '', inviata: true, stato: 'confermato', convocazioneCalcolata: '17:45', fineCalcolata: '23:15' });
  const c = P.collegamento(ripristinata, ev(), REGOLE, OGGI, { prima: 3, dopo: 2.5 });
  assert.deepEqual([c.campi.primaPiattaforma, c.campi.dopoPiattaforma, c.rimanda], [3, 2.5, false]);
  assert.ok(!('inviata' in c.campi) && !('stato' in c.campi));
  // ore cambiate nella piattaforma dopo il backup: l'operatore ha 17:45, ora il ritrovo è 18:45 → da rimandare
  const cambiate = P.collegamento(ripristinata, ev(), REGOLE, OGGI, { prima: 2, dopo: 2.5 });
  assert.deepEqual([cambiate.rimanda, cambiate.campi.convocazioneCalcolata], [true, '18:45']);
  // la piattaforma ha le ore di Disponibilità, ma l'operatore aveva quelle della piattaforma di allora → da rimandare
  const uguali = P.collegamento(ripristinata, ev(), REGOLE, OGGI, { prima: 4, dopo: 2 });
  assert.deepEqual([uguali.rimanda, uguali.campi.convocazioneCalcolata, uguali.campi.fineCalcolata], [true, '16:45', '22:45']);
});

test('giro: passa le ore della piattaforma a crea, collega e allinea', () => {
  const a = giro({ competizioniPiattaforma: COMP_ORE,
    progetti: [ev(), ev({ id: 'p2', squadraA: 'ROMA', squadraB: 'LAZIO' }), ev({ id: 'p3', squadraA: 'GENOA', squadraB: 'TORINO' })],
    partite: [pa({ primaPiattaforma: 4, dopoPiattaforma: 2 }), lib({ id: 'c2', titolo: 'Roma-Lazio' })] });
  assert.equal(a.crea[0].campi.primaPiattaforma, 3);
  assert.equal(a.crea[0].campi.convocazioneCalcolata, '17:45');
  assert.equal(a.collega[0].campi.primaPiattaforma, 3);
  assert.equal(a.allinea[0].campi.primaPiattaforma, 3);
  assert.equal(a.allinea[0].campi.dopoPiattaforma, 2.5);
});

test('giro: il ripristino prende le ore della piattaforma', () => {
  const a = giro({ competizioniPiattaforma: COMP_ORE, progetti: [ev()], partite: [annullataDal('Annullata dalla piattaforma: evento annullato')] });
  assert.equal(a.ripristina[0].campi.primaPiattaforma, 3);
});

test('atteso: anche ritrovo e fine scritti a mano', () => {
  assert.deepEqual([P.atteso(pa({ convocazione: '15:00' })).convocazione, P.atteso(pa({ fine: undefined })).fine], ['15:00', '']);
});

test('competizione rinominata nella piattaforma: le ore salvate restano, niente da rimandare', () => {
  const rinominata = [{ nome: 'SERIE A TIM', nomeDisponibilita: '', orePrima: 3, oreDopo: 2.5 }];
  const inviata = pa({ inviata: true, stato: 'confermato', primaPiattaforma: 3, dopoPiattaforma: 2.5 });
  assert.equal(P.allineamento(inviata, ev(), REGOLE, OGGI, { ore: P.orePiattaforma(ev(), rinominata) }), null);
  vuote(giro({ competizioniPiattaforma: rinominata, progetti: [ev()], partite: [inviata] }));
  // campo per campo: l'ora propria dell'evento vale, quella sconosciuta resta com'è
  const a = P.allineamento(inviata, ev({ orePrima: 5 }), REGOLE, OGGI, { ore: P.orePiattaforma(ev({ orePrima: 5 }), rinominata) });
  assert.deepEqual([a.campi.primaPiattaforma, a.campi.dopoPiattaforma], [5, 2.5]);
  assert.equal(a.nota, 'Dalla piattaforma: ore prima 3 → 5: convocazione da rimandare');
  // una partita nuova di una competizione sconosciuta nasce con null
  const n = P.partitaDa(ev(), 'Serie A', REGOLE, P.orePiattaforma(ev(), rinominata));
  assert.deepEqual([n.primaPiattaforma, n.dopoPiattaforma], [null, null]);
});

// ---------- competizioni richieste dalla piattaforma (spec 2026-12-16, v49) ----------
const rich = (nome, chiesta = '2026-12-16T12:00:00.000Z', c = {}) => Object.assign({ nome, sport: 'Calcio', compenso: 'diurno', prima: 4, dopo: 2, chiesta }, c);
const GREZZE = { sport: ['Calcio', 'Tennis'], competizioni: [{ nome: 'Serie A', alias: ['Serie A TIM'], sport: 'Calcio', prima: 4, dopo: 2 }] };

test('competizioniDaCreare: crea la nuova con lo sport dell\'elenco e registra la richiesta', () => {
  const r = P.competizioniDaCreare([{ nome: 'SUPERCOPPA ITALIANA', creaInDisponibilita: rich('Supercoppa Italiana') }], GREZZE);
  assert.deepEqual(r.nuove, [{ nome: 'Supercoppa Italiana', sport: 'Calcio', compenso: 'diurno', prima: 4, dopo: 2, colore: '', alias: [] }]);
  assert.deepEqual(r.registro, ['2026-12-16T12:00:00.000Z|supercoppaitaliana']);
});

test('competizioniDaCreare: sport fuori elenco → vuoto', () => {
  assert.equal(P.competizioniDaCreare([{ nome: 'X', creaInDisponibilita: rich('X', undefined, { sport: 'Curling' }) }], GREZZE).nuove[0].sport, '');
});

test('competizioniDaCreare: niente se già registrata o se non c\'è richiesta', () => {
  const registrata = Object.assign({}, GREZZE, { richiestePiattaforma: ['2026-12-16T12:00:00.000Z|bjkc'] });
  assert.equal(P.competizioniDaCreare([{ nome: 'BJKC', creaInDisponibilita: rich('Bjkc') }], registrata), null);
  assert.equal(P.competizioniDaCreare([{ nome: 'A', creaInDisponibilita: null }], GREZZE), null);
});

test('competizioniDaCreare: se esiste per nome o alias o è una mansione non crea, ma registra la richiesta una volta sola', () => {
  for (const [nome, chiave] of [['SERIE A TIM', 'serieatim'], ['remote tl', 'remotetl']]) {
    const r = P.competizioniDaCreare([{ nome: 'X', creaInDisponibilita: rich(nome) }], GREZZE);
    assert.deepEqual(r, { nuove: [], registro: ['2026-12-16T12:00:00.000Z|' + chiave] });
    // registrata: se poi un supervisore toglie la competizione, il giro non la ricrea
    const dopo = Object.assign({}, GREZZE, { competizioni: [], richiestePiattaforma: r.registro });
    assert.equal(P.competizioniDaCreare([{ nome: 'X', creaInDisponibilita: rich(nome) }], dopo), null);
  }
});

test('competizioniDaCreare: due richieste con lo stesso nome nello stesso giro → una competizione, due voci nel registro', () => {
  const r = P.competizioniDaCreare([{ nome: 'SUPERCOPPA', creaInDisponibilita: rich('Supercoppa Italiana', 'a') },
    { nome: 'SUPERCOPPA ITALIANA', creaInDisponibilita: rich('SUPERCOPPA ITALIANA', 'b') }], GREZZE);
  assert.equal(r.nuove.length, 1);
  assert.deepEqual(r.registro, ['a|supercoppaitaliana', 'b|supercoppaitaliana']);
});

test('competizioniDaCreare: una richiesta già esistente si registra insieme a una creazione', () => {
  const r = P.competizioniDaCreare([{ nome: 'SERIE A', creaInDisponibilita: rich('Serie A', 's') }, { nome: 'X', creaInDisponibilita: rich('X', 'x') }], GREZZE);
  assert.deepEqual(r.nuove.map((c) => c.nome), ['X']);
  assert.deepEqual(r.registro, ['s|seriea', 'x|x']);
});

test('competizioniDaCreare: registro al massimo 500 voci, si tolgono le più vecchie', () => {
  const pieno = Object.assign({}, GREZZE, { richiestePiattaforma: Array.from({ length: 500 }, (_, i) => 'v' + i) });
  const r = P.competizioniDaCreare([{ nome: 'X', creaInDisponibilita: rich('X', 'n') }], pieno);
  assert.equal(r.registro.length, 500);
  assert.deepEqual([r.registro[0], r.registro[499]], ['v1', 'n|x']);
});

test('competizioniDaCreare: regole senza competizioni salvate → confronta con le predefinite', () => {
  assert.deepEqual(P.competizioniDaCreare([{ nome: 'COPPA ITALIA', creaInDisponibilita: rich('Coppa Italia') }], {}).nuove, []);
});

test('richiestaDa: come competizioniGiro della piattaforma', () => {
  assert.deepEqual(P.richiestaDa({ nome: ' Supercoppa Italiana ', sport: 'Calcio', compenso: 'boh', prima: 13, dopo: -1, chiesta: 'c', da: 'x@y.it' }),
    { nome: 'Supercoppa Italiana', sport: 'Calcio', compenso: 'diurno', prima: 4, dopo: 2, chiesta: 'c' });
  assert.equal(P.richiestaDa({ nome: 'A' }), null);
  for (const r of [{ nome: '', chiesta: 'x' }, { nome: 'X'.repeat(81), chiesta: 'x' }, 'no', null]) assert.equal(P.richiestaDa(r), null);
});

test('chiaveRichiesta', () => assert.equal(P.chiaveRichiesta({ chiesta: '2026-12-16T12:00:00.000Z', nome: 'Supercoppa Italiana' }), '2026-12-16T12:00:00.000Z|supercoppaitaliana'));

test('testoAvviso con le competizioni aggiunte dalla piattaforma', () => {
  assert.equal(P.testoAvviso({ create: 1 }, ['Ligue 1']), 'Dalla piattaforma: competizione Ligue 1 aggiunta; 1 partita creata.');
  assert.equal(P.testoAvviso({}, ['A', 'B']), 'Dalla piattaforma: competizioni A e B aggiunte.');
  assert.equal(P.testoAvviso({}, ['A', 'B', 'C']), 'Dalla piattaforma: competizioni A, B e C aggiunte.');
  assert.equal(P.testoAvviso({ create: 2 }), 'Dalla piattaforma: 2 partite create.');
  assert.equal(P.testoAvviso({}, []), '');
});

test('competizioniDaCreare: nessuna competizione nuova se quella della piattaforma è già abbinata (nome in Disponibilità o nome), anche con una richiesta vecchia', () => {
  // richiesta salvata con il nome della piattaforma, poi l'admin ha scritto il nome che ha già qui
  assert.deepEqual(P.competizioniDaCreare([{ nome: 'SERIE A ENILIVE', nomeDisponibilita: 'Serie A', creaInDisponibilita: rich('SERIE A ENILIVE') }], GREZZE).nuove, []);
  assert.deepEqual(P.competizioniDaCreare([{ nome: 'SERIE A TIM', nomeDisponibilita: '', creaInDisponibilita: rich('Altro nome') }], GREZZE).nuove, []);
});
