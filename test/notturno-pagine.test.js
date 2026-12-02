// Notturno sull'orario della partita: testi di Impostazioni e README (la regola è provata in regole.test.js): node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const leggi = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('Impostazioni: la fascia notturna è della partita, con la nota per novembre e i turni remoti', () => {
  const html = leggi('admin.html');
  assert.match(html, /<span>Notturno: partita dalle<\/span>/);
  assert.doesNotMatch(html, /Notturno: ritrovo dalle/);
  assert.match(html, /Conta l'orario della partita; per i turni Remote TL e Remote Support l'inizio del turno\. Fino al 30\/11\/2026 contava il ritrovo\./);
});

test('README: notturno sull\'orario della partita', () => {
  const md = leggi('README.md');
  assert.match(md, /\| Notturno \| partita dalle 22:00 alle 6:00 /);
  assert.match(md, /Diurno \(notturno se la partita è di notte\)/);
  assert.doesNotMatch(md, /se il ritrovo è di notte/);
});

test('Convocazioni: la scritta «notturno» viene dalla stessa regola del gettone', () => {
  assert.match(leggi('app/convocazioni.js'), /notte = R\.notturno\(e, A\.regole\)/);
});
