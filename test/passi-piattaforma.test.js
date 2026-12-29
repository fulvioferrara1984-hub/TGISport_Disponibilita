// Prove della coda degli avvisi alla piattaforma (app/passi-piattaforma.js): node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
global.window = global.window || {};
require('../app/passi-piattaforma.js');
const P = window.DO.passiPiattaforma;

const attendi = (ms) => new Promise((fatto) => setTimeout(fatto, ms));

test('conta: solo i campi da cui dipende il passo', () => {
  assert.equal(P.conta({ stato: 'confermato' }), true);
  assert.equal(P.conta({ progettoId: '' }), true);
  assert.equal(P.conta({ daSostituire: false, note: 'x' }), true);
  assert.equal(P.conta({ note: 'x', orario: '20:45', building: 'A' }), false);
  assert.equal(P.conta({}), false);
  assert.equal(P.conta(undefined), false);
});

test('coda: avvisi ravvicinati → un invio solo, senza doppioni né id vuoti', async () => {
  const inviati = [];
  const c = P.coda({ invia: (ids) => { inviati.push(ids); }, attesa: 20, massimo: 50 });
  c.aggiungi('m1'); c.aggiungi('m2', ''); c.aggiungi('m1', undefined, null);
  assert.deepEqual(inviati, []);
  await attendi(60);
  assert.deepEqual(inviati, [['m1', 'm2']]);
  c.aggiungi('', undefined);   // niente da dire: nessun invio
  await attendi(60);
  assert.equal(inviati.length, 1);
  c.aggiungi('m1');            // dopo l'invio lo stesso id si può riavvisare
  await attendi(60);
  assert.deepEqual(inviati[1], ['m1']);
});

test('coda: oltre il massimo più invii; svuota manda subito e una volta sola', async () => {
  const inviati = [];
  const c = P.coda({ invia: (ids) => { inviati.push(ids); }, attesa: 20, massimo: 50 });
  c.aggiungi(...Array.from({ length: 60 }, (_, i) => 'm' + i));
  c.svuota();
  assert.deepEqual(inviati.map((x) => x.length), [50, 10]);
  assert.equal(new Set(inviati.flat()).size, 60);
  await attendi(60);
  assert.equal(inviati.length, 2);
});

test('coda: attesa 0 → invio subito; un errore di invia non esce', async () => {
  const inviati = [];
  const c = P.coda({ invia: (ids) => { inviati.push(ids); return Promise.reject(new Error('script fermo')); }, attesa: 0, massimo: 1 });
  assert.doesNotThrow(() => c.aggiungi('m1'));
  assert.deepEqual(inviati, [['m1']]);
  const rotta = P.coda({ invia: () => { throw new Error('rotto'); }, attesa: 0, massimo: 1 });
  assert.doesNotThrow(() => rotta.aggiungi('m1'));
  await attendi(10);   // un rifiuto non gestito farebbe fallire la prova
});

test('le due pagine lo caricano prima di dati-firebase.js', () => {
  for (const f of ['index.html', 'admin.html']) {
    const html = readFileSync(path.join(__dirname, '..', f), 'utf8');
    assert.match(html, /app\/passi-piattaforma\.js\?v=55/);
    assert.ok(html.indexOf('app/passi-piattaforma.js') < html.indexOf('app/dati-firebase.js'));
  }
});
