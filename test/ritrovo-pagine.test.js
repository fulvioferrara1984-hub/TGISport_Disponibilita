// Le pagine scrivono e ordinano il ritrovo con il suo giorno (app/comune.js): node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const leggi = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('operatori: ritrovo con il giorno, ordine e sovrapposizioni dal momento vero', () => {
  const op = leggi('app/operatore.js');
  assert.ok((op.match(/DO\.ritrovoConGiorno\(/g) || []).length >= 4, 'settimana, pannello del giorno, scheda, richieste');
  assert.ok((op.match(/DO\.momentoRitrovo\(/g) || []).length >= 2, 'convocazioni e richieste');
  assert.match(op, /DO\.giornoRitrovo\(/);
  assert.doesNotMatch(op, /c\.data \+ ritrovo\(/);
  assert.doesNotMatch(op, /r\.evento\.data \+ \(r\.evento\.ritrovo/);
});

test('supervisori: elenco, invio, finestra, calendario e griglia', () => {
  const conv = leggi('app/convocazioni.js');
  assert.ok((conv.match(/DO\.ritrovoConGiorno\(/g) || []).length >= 2, 'riga dell\'elenco, riga dell\'invio');
  assert.match(conv, /DO\.momentoRitrovo\(/);
  assert.match(conv, /R\.notaRitrovo\(/);   // «(automatico 22:00 del giorno prima)», anche per quello scritto a mano
  assert.match(leggi('app/calendario.js'), /DO\.ritrovoConGiorno\(/);
  assert.match(leggi('app/admin.js'), /DO\.ritrovoConGiorno\(/);
});

test('supervisori: gli avvisi di sovrapposizione usano i testi delle regole (provati in regole.test.js)', () => {
  const conv = leggi('app/convocazioni.js');
  assert.match(conv, /const elencoTurni = \(lista, e\) => R\.elencoTurni\(lista, e, A\.regole\)/);
  assert.match(conv, /const orariTurno = \(x\) => R\.orariTurno\(x, A\.regole\)/);
  assert.equal((conv.match(/elencoTurni\(c\.con, e\)/g) || []).length, 2, 'i due avvisi della riga');
  assert.match(conv, /R\.avvisoConflitto\(o\.nome, e, c, A\.regole\)/);   // la scelta dell'operatore
});

test('chiedi disponibilità: la spunta guarda il giorno della partita e i turni sovrapposti, non tutti i giorni vicini', () => {
  const conv = leggi('app/convocazioni.js');
  assert.match(conv, /impegnato: R\.impegnato\(e, altriImpegni\(e, o\.id\), A\.regole\)/);
  assert.doesNotMatch(conv, /altriImpegni\(e, o\.id\)\.length/);
});

test('elenco sul telefono: il ritrovo con il giorno va a capo nella colonna stretta', () => {
  assert.match(leggi('app/convocazioni.js'), /class="ritrovo-giorno"/);
  const css = leggi('app/stile.css');
  const telefono = css.slice(css.indexOf('.ev-ora small { white-space: nowrap'));
  assert.match(telefono, /\.ev-ora small\.ritrovo-giorno\s*\{[^}]*white-space:\s*normal/);
});

test('versione 56 su tutte e due le pagine', () => {
  for (const f of ['index.html', 'admin.html']) {
    assert.doesNotMatch(leggi(f), /\?v=55/);
    assert.match(leggi(f), /\?v=56/);
  }
  // il modulo degli annullamenti serve solo alla dashboard, prima dei moduli che lo usano
  const admin = leggi('admin.html');
  assert.match(admin, /app\/annullamenti\.js\?v=56/);
  assert.ok(admin.indexOf('app/annullamenti.js') < admin.indexOf('app/convocazioni.js'));
});

// i link nelle email e nei messaggi non dipendono dall'indirizzo da cui si apre la dashboard
test('dashboard: indirizzi presi da DO.indirizzi, mai ricavati dalla pagina', () => {
  const js = leggi('app/admin.js');
  assert.match(js, /const linkSito = \(\) => DO\.indirizzi\(\)\.operatori;/);
  assert.match(js, /linkDashboard: \(\) => DO\.indirizzi\(\)\.dashboard,/);
  assert.match(js, /urlAdmin: DO\.indirizzi\(\)\.admin \+ '#aggiornamenti',/);
  assert.doesNotMatch(js, /new URL\('(index|admin)\.html'/);
});

// sotto la piattaforma la CSP blocca il codice scritto nella pagina e gli script di altri siti che non conosce (firebase/firebase.json, là)
test('dashboard: niente codice scritto nella pagina, script solo dai siti ammessi', () => {
  const html = leggi('admin.html');
  assert.doesNotMatch(html, /\son[a-z]+\s*=\s*["']/i);
  assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)/i);
  const app = fs.readdirSync(path.join(__dirname, '..', 'app')).filter((f) => f.endsWith('.js'));
  const esterni = app.flatMap((f) => leggi('app/' + f).match(/https:\/\/[^'"\s]+(?:\.js|\/firebasejs\/[^'"\s]*)(?=['"])/g) || []);
  assert.ok(esterni.length >= 2);
  esterni.forEach((u) => assert.match(u, /^https:\/\/(www\.gstatic\.com\/firebasejs|cdnjs\.cloudflare\.com\/ajax\/libs\/xlsx)\//));
});

test('finestra della partita: ore dalla piattaforma nel ritrovo automatico', () => {
  const js = leggi('app/convocazioni.js');
  assert.match(js, /primaPiattaforma: inModifica\.primaPiattaforma/);
  assert.match(js, /dopoPiattaforma: inModifica\.dopoPiattaforma/);
  assert.match(js, /R\.notaFine\(/);
});

// sotto la piattaforma l'accesso è quello suo, che resta fino a «Esci»: la spunta non avrebbe effetto
test('dashboard: «Ricorda» non si mostra sotto la piattaforma, e un rientro silenzioso non mostra avvisi', () => {
  const js = leggi('app/admin.js');
  assert.match(js, /\$\('accesso-ricorda'\)\.closest\('label'\)\.hidden = DO\.sottoPiattaforma\(\);/);
  assert.match(js, /if \(messaggio\) DO\.avviso\(messaggio, 'errore'\);/);
});
